import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
} from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';

/** Soft cap from SPEC.md edge case 3 — protects STT cost, shown as a countdown later. */
export const MAX_RECORDING_MS = 120_000;
/** Below this we treat it as "didn't catch that" (edge case 2) and skip the pipeline. */
export const MIN_RECORDING_MS = 1_000;

export type RecordingResult = { uri: string; durationMs: number; tooShort: boolean };

export type RecorderPhase = 'idle' | 'starting' | 'recording' | 'stopping';

export type StartOutcome = 'ok' | 'permission-denied' | 'failed';

/**
 * Wraps expo-audio recording for the Talk screen: permission flow, duration,
 * metering normalized to 0..1 for Echo, auto-stop at the cap.
 */
export function useRecorder(onFinish: (result: RecordingResult) => void) {
  const recorder = useAudioRecorder({
    ...RecordingPresets.HIGH_QUALITY,
    isMeteringEnabled: true,
  });
  const state = useAudioRecorderState(recorder, 100);

  const [phase, setPhase] = useState<RecorderPhase>('idle');
  const [permissionDenied, setPermissionDenied] = useState(false);
  const finishingRef = useRef(false);

  const [startError, setStartError] = useState<string | null>(null);

  const start = useCallback(async (): Promise<StartOutcome> => {
    if (phase !== 'idle') return 'failed';
    setPhase('starting');
    setStartError(null);
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) {
        setPermissionDenied(true);
        setPhase('idle');
        return 'permission-denied';
      }
      // iOS refuses to record without this audio mode (expo-audio v54 docs).
      await setAudioModeAsync({ allowsRecording: true, playsInSilentMode: true });
      await recorder.prepareToRecordAsync();
      recorder.record();
      finishingRef.current = false;
      setPhase('recording');
      return 'ok';
    } catch (e) {
      setStartError(e instanceof Error ? e.message : String(e));
      setPhase('idle');
      return 'failed';
    }
  }, [phase, recorder]);

  const finish = useCallback(async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setPhase('stopping');
    const durationMs = state.durationMillis ?? 0;
    try {
      await recorder.stop();
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
      const uri = recorder.uri;
      if (uri) {
        onFinish({ uri, durationMs, tooShort: durationMs < MIN_RECORDING_MS });
      }
    } finally {
      setPhase('idle');
    }
  }, [onFinish, recorder, state.durationMillis]);

  const cancel = useCallback(async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setPhase('stopping');
    try {
      await recorder.stop();
    } finally {
      setPhase('idle');
    }
  }, [recorder]);

  // Auto-stop at the cap.
  useEffect(() => {
    if (phase === 'recording' && (state.durationMillis ?? 0) >= MAX_RECORDING_MS) {
      finish();
    }
  }, [phase, state.durationMillis, finish]);

  // expo-audio metering is in dBFS (≈ -160 silence … 0 max). Conversational
  // phone speech sits around -35..-15; map generously so normal talking
  // visibly moves Echo, not just shouting.
  const db = state.metering ?? -160;
  const level = phase === 'recording' ? Math.min(1, Math.max(0, (db + 50) / 35)) : 0;

  return {
    phase,
    permissionDenied,
    startError,
    durationMillis: phase === 'recording' ? (state.durationMillis ?? 0) : 0,
    level,
    start,
    finish,
    cancel,
  };
}
