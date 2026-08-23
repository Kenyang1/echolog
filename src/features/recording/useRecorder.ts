import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingStatus,
} from 'expo-audio';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { discardRecording } from '@/features/recording/audioFiles';

/** Soft cap from SPEC.md edge case 3 — protects STT cost, shown as a countdown later. */
export const MAX_RECORDING_MS = 120_000;
/** Below this we treat it as "didn't catch that" (edge case 2) and skip the pipeline. */
export const MIN_RECORDING_MS = 1_000;

export type RecordingResult = {
  uri: string;
  durationMs: number;
  tooShort: boolean;
  /** Epoch ms when recording actually started (audit W23 / edge case 13):
   *  a 23:58 take that finishes at 00:01 files under the right day. */
  startedAt: number;
  /** The OS cut this take short — call, media-services reset, backgrounding
   *  (edge case 11). The partial audio is intact; the caller offers it. */
  interrupted?: boolean;
};

export type RecorderPhase = 'idle' | 'starting' | 'recording' | 'stopping';

export type StartOutcome = 'ok' | 'permission-denied' | 'failed';

/**
 * Wraps expo-audio recording for the Talk screen: permission flow, duration,
 * metering normalized to 0..1 for Echo, auto-stop at the cap, and — per the
 * reliability milestone (audit B8/W20/W23/W27) — interruption handling and a
 * failure path that never strands the overlay or silently loses a take.
 */
export function useRecorder(
  onFinish: (result: RecordingResult) => void,
  /** Fired when a take ends with no recoverable audio (B8): the caller
   *  closes the overlay and tells the user the truth. */
  onError?: (message: string | null) => void
) {
  const [phase, setPhaseState] = useState<RecorderPhase>('idle');
  const phaseRef = useRef<RecorderPhase>('idle');
  const setPhase = useCallback((next: RecorderPhase) => {
    phaseRef.current = next;
    setPhaseState(next);
  }, []);

  const finishingRef = useRef(false);
  const startedAtRef = useRef(0);

  // Callbacks live in refs so the status listener (registered once with the
  // recorder) never closes over stale props. Synced in effects, not during
  // render — the React Compiler skips components that write refs in render.
  const onFinishRef = useRef(onFinish);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onFinishRef.current = onFinish;
    onErrorRef.current = onError;
  });
  const endTakeRef = useRef<(interrupted: boolean) => void>(() => {});

  // Unexpected end of recording (edge case 11): the OS finished or errored
  // the session without us calling stop() — phone call, route change, reset.
  const statusListener = useCallback((status: RecordingStatus) => {
    if (phaseRef.current !== 'recording' || finishingRef.current) return;
    if (status.hasError || status.isFinished) {
      endTakeRef.current(true);
    }
  }, []);

  const recorder = useAudioRecorder(
    { ...RecordingPresets.HIGH_QUALITY, isMeteringEnabled: true },
    statusListener
  );
  const state = useAudioRecorderState(recorder, 100);

  const [permissionDenied, setPermissionDenied] = useState(false);
  const [startError, setStartError] = useState<string | null>(null);

  const start = useCallback(async (): Promise<StartOutcome> => {
    if (phaseRef.current !== 'idle') return 'failed';
    setPhase('starting');
    setStartError(null);
    try {
      const { granted } = await requestRecordingPermissionsAsync();
      if (!granted) {
        setPermissionDenied(true);
        setPhase('idle');
        return 'permission-denied';
      }
      // iOS refuses to record without this audio mode (expo-audio v54 docs);
      // doNotMix so another app's audio pauses instead of bleeding in.
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      });
      await recorder.prepareToRecordAsync();
      recorder.record();
      finishingRef.current = false;
      startedAtRef.current = Date.now(); // W23: capture time = record start
      setPhase('recording');
      return 'ok';
    } catch (e) {
      setStartError(e instanceof Error ? e.message : String(e));
      setPhase('idle');
      return 'failed';
    }
  }, [recorder, setPhase]);

  /** The one way every take ends (B8): always try/catch around stop, always
   *  release the audio mode, always either deliver a result or report the
   *  loss — never a hung overlay, never a silent drop. */
  const endTake = useCallback(
    async (interrupted: boolean) => {
      if (finishingRef.current) return;
      finishingRef.current = true;
      setPhase('stopping');
      const startedAt = startedAtRef.current;
      try {
        await recorder.stop();
      } catch {
        // The session may already be torn down (call, media-services reset).
        // The file on disk is still the source of truth below.
      }
      await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(
        () => {}
      );
      // W27: wall-clock at stop-resolution, not the 100ms-stale poll — a
      // genuine 1.04s take must not read as 0.95s and get discarded. For an
      // interrupted take the poll (frozen at the cut) is the honest number.
      const polled = state.durationMillis ?? 0;
      const wall = Math.max(0, Date.now() - startedAt);
      const durationMs = interrupted && polled > 0 ? polled : wall;
      const uri = recorder.uri;
      setPhase('idle');
      if (uri) {
        onFinishRef.current({
          uri,
          durationMs,
          tooShort: durationMs < MIN_RECORDING_MS,
          startedAt,
          interrupted: interrupted || undefined,
        });
      } else {
        onErrorRef.current?.(null);
      }
    },
    [recorder, setPhase, state.durationMillis]
  );
  useEffect(() => {
    endTakeRef.current = endTake;
  }, [endTake]);

  const finish = useCallback(() => {
    void endTake(false);
  }, [endTake]);

  const cancel = useCallback(async () => {
    if (finishingRef.current) return;
    finishingRef.current = true;
    setPhase('stopping');
    try {
      await recorder.stop();
    } catch {
      // already down — the deletion below is what matters
    }
    await setAudioModeAsync({ allowsRecording: false, playsInSilentMode: true }).catch(() => {});
    // B1: a cancelled take leaves no audio behind.
    const uri = recorder.uri;
    if (uri) discardRecording(uri);
    setPhase('idle');
  }, [recorder, setPhase]);

  // Auto-stop at the cap.
  useEffect(() => {
    if (phase === 'recording' && (state.durationMillis ?? 0) >= MAX_RECORDING_MS) {
      void endTake(false);
    }
  }, [phase, state.durationMillis, endTake]);

  // Media services reset (edge case 11) — surfaces through polled state on
  // platforms where no status event fires.
  useEffect(() => {
    if (phase === 'recording' && state.mediaServicesDidReset) {
      void endTake(true);
    }
  }, [phase, state.mediaServicesDidReset, endTake]);

  // Backgrounding mid-take (edge case 11): without a background-audio
  // entitlement the OS suspends recording anyway — end the take cleanly and
  // keep the partial instead of letting it die with the suspension.
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next !== 'active' && phaseRef.current === 'recording') {
        void endTake(true);
      }
    });
    return () => sub.remove();
  }, [endTake]);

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
