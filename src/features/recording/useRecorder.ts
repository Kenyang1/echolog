import {
  RecordingPresets,
  requestRecordingPermissionsAsync,
  setAudioModeAsync,
  useAudioRecorder,
  useAudioRecorderState,
  type RecordingStatus,
} from 'expo-audio';
import { File } from 'expo-file-system';
import { useCallback, useEffect, useRef, useState } from 'react';
import { AppState } from 'react-native';

import { discardRecording } from '@/features/recording/audioFiles';

/** Soft cap from SPEC.md edge case 3 — protects STT cost, shown as a countdown later. */
export const MAX_RECORDING_MS = 120_000;
/** Below this we treat it as "didn't catch that" (edge case 2) and skip the pipeline. */
export const MIN_RECORDING_MS = 1_000;

const RECORDING_OPTIONS = {
  ...RecordingPresets.HIGH_QUALITY,
  isMeteringEnabled: true,
};

export type RecordingResult = {
  uri: string;
  durationMs: number;
  tooShort: boolean;
  /** Epoch ms when recording actually started (audit W23 / edge case 13):
   *  a 23:58 take that finishes at 00:01 files under the right day. */
  startedAt: number;
  /** The OS cut this take short — call, media-services reset, backgrounding
   *  (edge case 11). The partial audio is intact; the caller banks it. */
  interrupted?: boolean;
};

export type RecorderPhase = 'idle' | 'starting' | 'recording' | 'stopping';

export type StartOutcome = 'ok' | 'permission-denied' | 'failed';

/**
 * Wraps expo-audio recording for the Talk screen: permission flow, duration,
 * metering normalized to 0..1 for Echo, auto-stop at the cap, and — per the
 * reliability milestone (audit B8/W20/W23/W27 + the SDK 54 gate) — real
 * interruption handling and a failure path that never strands the overlay,
 * never hands a phantom file to the pipeline, and never silently loses a take.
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
  // Polled duration mirrored into a ref so endTake stays referentially stable
  // (SDK 54 gate: a state dep changed its identity ~10×/sec, re-registering
  // the AppState listener on every tick of a live take).
  const durationRef = useRef(0);

  // Callbacks live in refs so the status listener (registered ONCE per
  // recorder — verified against the expo-audio 1.1.1 implementation, which
  // subscribes on recorder.id and would go stale, not leak, on identity
  // change) never closes over stale props. Synced in effects, not during
  // render — the React Compiler skips components that write refs in render.
  const onFinishRef = useRef(onFinish);
  const onErrorRef = useRef(onError);
  useEffect(() => {
    onFinishRef.current = onFinish;
    onErrorRef.current = onError;
  });
  const endTakeRef = useRef<(interrupted: boolean) => void>(() => {});

  // Unexpected end of recording (edge case 11): the recorder finished or
  // errored without us calling stop(). On iOS this is the delegate's
  // didFinish/encodeErrorDidOccur (an incoming call pauses and auto-resumes
  // without an event — that take simply continues, words intact); Android
  // additionally reports MediaRecorder errors here.
  // iOS may no-op a stop() on an errored session, so the status event's own
  // url (populated by the delegate) is the most direct pointer to whatever
  // audio survived — kept as a fallback for endTake's uri read.
  const statusUrlRef = useRef<string | null>(null);
  const statusListener = useCallback((status: RecordingStatus) => {
    if (status.url) statusUrlRef.current = status.url;
    if (phaseRef.current !== 'recording' || finishingRef.current) return;
    if (status.hasError || status.isFinished) {
      endTakeRef.current(true);
    }
  }, []);

  const recorder = useAudioRecorder(RECORDING_OPTIONS, statusListener);
  const state = useAudioRecorderState(recorder, 100);

  useEffect(() => {
    if (phase === 'recording') durationRef.current = state.durationMillis ?? 0;
  }, [phase, state.durationMillis]);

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
      // NOTE: setAudioModeAsync REPLACES the whole native session config —
      // re-setting it on EVERY start() is load-bearing, because the entry
      // detail's playback surface sets its own (non-recording) mode
      // (documented both ends; SDK 54 gate).
      await setAudioModeAsync({
        allowsRecording: true,
        playsInSilentMode: true,
        interruptionMode: 'doNotMix',
      });
      // Explicit options on every prepare: with no arguments iOS reuses ONE
      // output path for every take (SDK 54 gate), which would let a retained
      // RecordingResult.uri silently point at a newer take's audio.
      await recorder.prepareToRecordAsync(RECORDING_OPTIONS);
      recorder.record();
      finishingRef.current = false;
      startedAtRef.current = Date.now(); // W23: capture time = record start
      durationRef.current = 0;
      setPhase('recording');
      return 'ok';
    } catch (e) {
      // A failed record() can leave the native recorder prepared; without a
      // reset the next start() throws AlreadyPrepared forever on Android,
      // whose stop() always runs reset() in a finally. (iOS stop() guards on
      // recording state and may no-op — harmless there, since iOS re-prepare
      // builds a fresh recorder.)
      try {
        await recorder.stop();
      } catch {
        // nothing to reset
      }
      setStartError(e instanceof Error ? e.message : String(e));
      setPhase('idle');
      return 'failed';
    }
  }, [recorder, setPhase]);

  /** The one way every take ends (B8): always try/catch around stop, always
   *  release the audio mode, always either deliver a verified-on-disk result
   *  or report the loss — never a hung overlay, never a silent drop, never a
   *  phantom file handed to the pipeline. */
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
      const polled = durationRef.current;
      const wall = Math.max(0, Date.now() - startedAt);
      const durationMs = interrupted && polled > 0 ? polled : wall;
      setPhase('idle');
      // recorder.uri is a native SharedObject property: it can throw if the
      // recorder was released mid-take, and on iOS it is NEVER null — even
      // when nothing was written (SDK 54 gate). Only a real file on disk
      // counts as a take.
      let uri: string | null = null;
      try {
        uri = recorder.uri || statusUrlRef.current;
        if (uri) {
          const file = new File(uri);
          if (!file.exists || (file.size ?? 0) === 0) uri = null;
        }
      } catch {
        uri = null;
      }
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
    [recorder, setPhase]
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
    setPhase('idle');
    // B1: a cancelled take leaves no audio behind.
    try {
      const uri = recorder.uri;
      if (uri) discardRecording(uri);
    } catch {
      // recorder released — nothing on disk to reclaim here
    }
  }, [recorder, setPhase]);

  // Auto-stop at the cap.
  useEffect(() => {
    if (phase === 'recording' && (state.durationMillis ?? 0) >= MAX_RECORDING_MS) {
      void endTake(false);
    }
  }, [phase, state.durationMillis, endTake]);

  // Note: RecorderState.mediaServicesDidReset is declared by expo-audio 1.1.1
  // but never populated on either platform (verified against the native
  // sources by the SDK 54 gate), so no effect watches it. Real interruptions
  // surface through the status listener above and the backgrounding path
  // below.

  // Backgrounding mid-take (edge case 11): without a background-audio
  // entitlement the OS suspends recording anyway — end the take cleanly and
  // keep the partial instead of letting it die with the suspension. Gated to
  // 'background' only: iOS fires 'inactive' for Control Center and the app
  // switcher, where the audio session keeps recording fine (SDK 54 gate).
  useEffect(() => {
    const sub = AppState.addEventListener('change', (next) => {
      if (next === 'background' && phaseRef.current === 'recording') {
        endTakeRef.current(true);
      }
    });
    return () => sub.remove();
  }, []);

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
