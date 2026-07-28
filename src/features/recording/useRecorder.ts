import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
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

  const start = useCallback(async (): Promise<boolean> => {
    if (phase !== 'idle') return false;
    setPhase('starting');
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) {
        setPermissionDenied(true);
        setPhase('idle');
        return false;
      }
      await recorder.prepareToRecordAsync();
      recorder.record();
      finishingRef.current = false;
      setPhase('recording');
      return true;
    } catch {
      setPhase('idle');
      return false;
    }
  }, [phase, recorder]);

  const finish = useCallback(async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setPhase('stopping');
    const durationMs = state.durationMillis ?? 0;
    try {
      await recorder.stop();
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

  // expo-audio metering is in dBFS (≈ -160 silence … 0 max). Speech sits
  // around -40..-5; map that band to 0..1 for Echo's ripples.
  const db = state.metering ?? -160;
  const level = phase === 'recording' ? Math.min(1, Math.max(0, (db + 45) / 40)) : 0;

  return {
    phase,
    permissionDenied,
    durationMillis: phase === 'recording' ? (state.durationMillis ?? 0) : 0,
    level,
    start,
    finish,
    cancel,
  };
}
