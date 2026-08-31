import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useRef, useState } from 'react';
import { Alert, Pressable, ScrollView, StyleSheet, Text, View } from 'react-native';

import { EchoOrb } from '@/components/echo/EchoOrb';
import { MiniEchoMark } from '@/components/echo/MiniEchoMark';
import { Chip } from '@/components/ui/Chip';
import { Screen } from '@/components/ui/Screen';
import AsyncStorage from '@react-native-async-storage/async-storage';

import { useAuth, useIsAnonymous } from '@/features/auth/AuthProvider';
import { consumeSaveCelebration } from '@/features/entries/celebrate';
import { todayEntryCount, todaySummaryChips, useEntries } from '@/features/entries/queries';
import {
  enqueueText,
  enqueueTranscript,
  enqueueVoice,
  removeItem as removeOutboxItem,
  type OutboxItem,
} from '@/features/outbox/outboxStore';
import { useOutbox } from '@/features/outbox/useOutbox';
import {
  isNetworkFailure,
  parseTranscript,
  PipelineError,
  transcribeAudio,
} from '@/features/parsing/api';
import {
  getPendingEntry,
  setPendingEntry,
  type PendingEntry,
} from '@/features/parsing/pendingEntry';
import { consumeRetryDraft } from '@/features/parsing/retryDraft';
import { journalOnlyEntry } from '@/features/parsing/schema';
import { discardRecording, stashKeptTake } from '@/features/recording/audioFiles';
import { getKeepAudioCache } from '@/features/settings/keepAudio';
import { RecordingOverlay } from '@/features/recording/RecordingOverlay';
import { useRecorder, type RecordingResult } from '@/features/recording/useRecorder';
import { TypeOverlay } from '@/features/typing/TypeOverlay';
import { eyebrowDate, getDeviceTimezone } from '@/lib/dates';
import { newClientId } from '@/lib/ids';
import { supabase } from '@/lib/supabase';
import { tick } from '@/lib/haptics';
import { t } from '@/locales/i18n';
import { colors, controls, fonts, radii, shadows, spacing, type } from '@/theme/tokens';

/** Rehydrate a stuck 'confirmed' outbox item back into the review gate so
 *  the user can see their words before deciding its fate (reliability gate:
 *  blind-discarding a fully reviewed entry is not an informed choice). */
function pendingFromSavePayload(item: OutboxItem): PendingEntry | null {
  const p = item.savePayload;
  if (!p) return null;
  return {
    clientId: p.clientId,
    userId: p.expectedUserId,
    transcript: p.transcript,
    parsed: {
      is_loggable: true,
      sensitive: p.sensitive,
      logs: p.logs,
      mood_score: p.moodScore,
      mood_labels: p.moodLabels,
      polished_text: p.polishedText,
      reflection: typeof p.modelMeta.reflection === 'string' ? p.modelMeta.reflection : '',
    },
    model: typeof p.modelMeta.model === 'string' ? p.modelMeta.model : 'outbox',
    latencyMs: typeof p.modelMeta.latency_ms === 'number' ? p.modelMeta.latency_ms : 0,
    durationMs: typeof p.modelMeta.recording_ms === 'number' ? p.modelMeta.recording_ms : 0,
    capturedAt: p.capturedAt,
    timezone: p.timezone,
    // An explicit "log this for yesterday" choice survives rehydration
    // (re-verify gate: silently resetting it reverses a user decision).
    logForYesterday: p.logForYesterday,
    source: p.source,
    outboxId: item.id,
  };
}

/** Enqueue failures usually mean storage trouble, but a full queue carries
 *  its own accurate guidance — the specific message must not be swallowed
 *  by the generic one (copy gate). */
function enqueueFailureMessage(e: unknown): string {
  return e instanceof Error && e.message === t('errors.outboxFull')
    ? e.message
    : t('outbox.saveFailed.message');
}

export default function TalkScreen() {
  const auth = useAuth();
  const { data: entries } = useEntries();
  const outbox = useOutbox();
  const todayChips = todaySummaryChips(entries);
  const todayNotes = todayEntryCount(entries);
  const [overlayOpen, setOverlayOpen] = useState(false);
  const [typeOpen, setTypeOpen] = useState(false);
  const [typeClearSignal, setTypeClearSignal] = useState(0);
  const [typeDraft, setTypeDraft] = useState<{ text: string; signal: number } | null>(null);
  const [processing, setProcessing] = useState(false);
  const [bloomCount, setBloomCount] = useState(0);
  const [justSaved, setJustSaved] = useState(false);
  // Mirrors `processing` for callbacks with stale closures — the pipeline is
  // deliberately a 1-deep queue (SPEC edge case 17).
  const busyRef = useRef(false);

  const setBusy = useCallback((value: boolean) => {
    busyRef.current = value;
    setProcessing(value);
  }, []);

  // After the 3rd entry on an anonymous account, nudge once toward creating
  // one ("keep your streak safe" — SPEC §3.2). Never nags again after that.
  const isAnonymous = useIsAnonymous();
  const nudgeCheckedRef = useRef(false);
  useFocusEffect(
    useCallback(() => {
      if (nudgeCheckedRef.current) return;
      if (!isAnonymous || (entries?.length ?? 0) < 3) return;
      nudgeCheckedRef.current = true;
      (async () => {
        const NUDGE_KEY = 'echolog.accountNudgeShown';
        const shown = await AsyncStorage.getItem(NUDGE_KEY).catch(() => null);
        if (shown) return;
        await AsyncStorage.setItem(NUDGE_KEY, '1').catch(() => {});
        Alert.alert(
          t('talk.accountNudge.title'),
          t('talk.accountNudge.message'),
          [
            { text: t('common.notNow'), style: 'cancel' },
            {
              text: t('talk.accountNudge.createAccount'),
              onPress: () => router.push('/auth?mode=signup'),
            },
          ]
        );
      })();
    }, [isAnonymous, entries])
  );

  // "start over" from the Review screen: reopen capture with the words
  // pre-filled — the user re-shapes or re-records, never re-remembers.
  useFocusEffect(
    useCallback(() => {
      const draft = consumeRetryDraft();
      if (draft === null) return;
      setTypeDraft((prev) => ({ text: draft, signal: (prev?.signal ?? 0) + 1 }));
      setTypeOpen(true);
    }, [])
  );

  // Returning from a confirmed save: one bloom (skipped for mood ≤ 2 —
  // Echo never celebrates a sad entry) and a quiet caption.
  useFocusEffect(
    useCallback(() => {
      const celebration = consumeSaveCelebration();
      if (!celebration) return;
      setJustSaved(true);
      if ((celebration.moodScore ?? 5) > 2) {
        setBloomCount((n) => n + 1);
      }
      const timer = setTimeout(() => setJustSaved(false), 2600);
      return () => clearTimeout(timer);
    }, [])
  );

  /** Parse + hand off to Review. Throws on failure so callers can offer
   *  recovery — the transcript itself is never lost (SPEC §7).
   *  `capturedAt` is when the words were spoken (record start for voice —
   *  audit W23), never "now": a 23:58 take finishing at 00:01 must file
   *  under the right day. */
  const parseAndReview = useCallback(
    async (
      transcript: string,
      source: 'voice' | 'text',
      durationMs: number,
      capturedAt: number,
      /** A kept take (audit B2) riding along to upload after the save. */
      audioUri?: string
    ) => {
      const timezone = getDeviceTimezone();
      const { parsed, model, latencyMs } = await parseTranscript(transcript, capturedAt, timezone);
      // Capture identity for the save's expected_user_id assertion
      // (re-verify gate): a sign-out while Review sits open must not write
      // these words into the next account.
      const {
        data: { session },
      } = await supabase.auth.getSession();
      if (getPendingEntry()) {
        // 1-deep rule (SPEC edge case 17): never overwrite an in-flight
        // capture. Throwing routes these words into the caller's recovery
        // alert instead of silently destroying either capture.
        throw new Error(t('errors.reviewBusy'));
      }
      setPendingEntry({
        clientId: newClientId(), // idempotency key for the eventual save (B6)
        userId: session?.user.id,
        transcript,
        parsed,
        model,
        latencyMs,
        durationMs,
        capturedAt,
        timezone,
        audioUri,
        source,
      });
      if (source === 'text') setTypeClearSignal((n) => n + 1);
      router.push('/review');
    },
    []
  );

  const offerParseRecovery = useCallback(
    (
      transcript: string,
      source: 'voice' | 'text',
      durationMs: number,
      capturedAt: number,
      message: string,
      /** A busy review slot or a storage failure is not a parse failure —
       *  callers pass an honest title for those (copy gate). */
      title?: string,
      /** A kept take (audit B2) that must be settled on every exit. */
      audioUri?: string
    ) => {
      Alert.alert(title ?? t('talk.parseRecovery.title'), message, [
        {
          text: t('common.tryAgain'),
          onPress: async () => {
            if (busyRef.current) return;
            setBusy(true);
            try {
              await parseAndReview(transcript, source, durationMs, capturedAt, audioUri);
            } catch (e) {
              offerParseRecovery(
                transcript,
                source,
                durationMs,
                capturedAt,
                e instanceof Error ? e.message : t('common.stillNotWorking'),
                undefined,
                audioUri
              );
            } finally {
              setBusy(false);
            }
          },
        },
        {
          text: t('talk.parseRecovery.saveAsJournal'),
          onPress: () => {
            if (busyRef.current || getPendingEntry()) {
              // The 1-deep slot is occupied (SPEC edge case 17) — never
              // clobber it; keep the words alive by re-offering.
              offerParseRecovery(
                transcript,
                source,
                durationMs,
                capturedAt,
                message,
                title,
                audioUri
              );
              return;
            }
            setPendingEntry({
              clientId: newClientId(),
              transcript,
              parsed: journalOnlyEntry(transcript),
              model: 'fallback',
              latencyMs: 0,
              durationMs,
              capturedAt,
              timezone: getDeviceTimezone(),
              audioUri,
              source,
            });
            if (source === 'text') setTypeClearSignal((n) => n + 1);
            router.push('/review');
          },
        },
        {
          text: t('common.discard'),
          style: 'cancel',
          // Discarding the words discards the kept take with them (B1).
          onPress: () => {
            if (audioUri) discardRecording(audioUri);
          },
        },
        // Not dismissable: the words exist only in this alert's closure —
        // an Android back-tap must not silently destroy them (privacy gate).
      ], { cancelable: false });
    },
    [parseAndReview, setBusy]
  );

  const runVoicePipeline = useCallback(
    async (result: RecordingResult) => {
      if (busyRef.current) return;
      setBusy(true);
      try {
        let transcript: string;
        try {
          transcript = await transcribeAudio(result.uri);
        } catch (e) {
          if (isNetworkFailure(e)) {
            // Offline: the capture waits in the outbox and processes itself
            // when the network returns (SPEC edge case 10). The enqueue gets
            // its own try/catch (B7/B10): if storage refuses, the user hears
            // the truth instead of a success toast over silent loss.
            try {
              await enqueueVoice(
                result.uri,
                result.durationMs,
                result.startedAt,
                getKeepAudioCache()
              );
              Alert.alert(t('outbox.savedOffline.title'), t('outbox.savedOffline.message'));
            } catch (enqueueError) {
              // enqueueVoice rolled the move back, so result.uri is still
              // valid — offer the retry instead of stranding the take
              // (re-verify gate).
              Alert.alert(
                t('outbox.saveFailed.title'),
                enqueueFailureMessage(enqueueError),
                [
                  { text: t('common.tryAgain'), onPress: () => void runVoicePipeline(result) },
                  {
                    text: t('common.discard'),
                    style: 'cancel',
                    onPress: () => discardRecording(result.uri),
                  },
                ],
                { cancelable: false }
              );
            }
            return;
          }
          // Transcription failed — the audio file still exists, so retry
          // works; discarding deletes it (B1). Not dismissable: the file's
          // fate must be decided, not abandoned (privacy gate).
          Alert.alert(
            t('talk.transcriptionError.title'),
            e instanceof PipelineError ? e.message : t('common.somethingWentWrongTryAgain'),
            [
              { text: t('common.tryAgain'), onPress: () => void runVoicePipeline(result) },
              {
                text: t('common.discard'),
                style: 'cancel',
                onPress: () => discardRecording(result.uri),
              },
            ],
            { cancelable: false }
          );
          return;
        }
        if (!transcript.trim()) {
          // Empty STT output is retryable (audit B9, foreground half): the
          // audio is the only copy of the words — it stays until the user
          // decides. Deleting first was the reliability gate's top find.
          Alert.alert(
            t('talk.emptyRecording.title'),
            t('talk.emptyRecording.message'),
            [
              { text: t('common.tryAgain'), onPress: () => void runVoicePipeline(result) },
              {
                text: t('common.discard'),
                style: 'cancel',
                onPress: () => discardRecording(result.uri),
              },
            ],
            { cancelable: false }
          );
          return;
        }
        // Custody decision (audit B1/B2): the default path deletes now
        // (SPEC §9.1 "transcribe, then delete"); an opted-in take is STASHED
        // under document custody (sweep-reclaimable if the app dies on
        // Review — privacy gate) and rides to Review to upload after save.
        const keptAudioUri = getKeepAudioCache() ? stashKeptTake(result.uri) : undefined;
        if (!keptAudioUri) discardRecording(result.uri);
        try {
          await parseAndReview(
            transcript,
            'voice',
            result.durationMs,
            result.startedAt,
            keptAudioUri
          );
        } catch (e) {
          if (isNetworkFailure(e)) {
            try {
              await enqueueTranscript(
                transcript,
                result.durationMs,
                result.startedAt,
                keptAudioUri
              );
              Alert.alert(t('outbox.savedOffline.title'), t('outbox.savedOffline.message'));
            } catch (enqueueError) {
              // Storage refused too — keep the words alive in the recovery
              // loop instead of pretending they were saved. (A kept take was
              // moved back by the rollback, so its uri is still valid.)
              offerParseRecovery(
                transcript,
                'voice',
                result.durationMs,
                result.startedAt,
                enqueueFailureMessage(enqueueError),
                t('outbox.saveFailed.title'),
                keptAudioUri
              );
            }
            return;
          }
          offerParseRecovery(
            transcript,
            'voice',
            result.durationMs,
            result.startedAt,
            e instanceof Error ? e.message : t('common.somethingWentWrong'),
            e instanceof Error && e.message === t('errors.reviewBusy')
              ? t('common.somethingWentWrong')
              : undefined,
            keptAudioUri
          );
        }
      } catch (e) {
        // Last-ditch (B7): nothing in the pipeline may die silently.
        Alert.alert(
          t('common.somethingWentWrong'),
          e instanceof Error ? e.message : undefined
        );
      } finally {
        setBusy(false);
      }
    },
    [offerParseRecovery, parseAndReview, setBusy]
  );

  const handleFinish = useCallback(
    (result: RecordingResult) => {
      setOverlayOpen(false);
      if (result.tooShort) {
        discardRecording(result.uri); // B1: dead takes leave no audio behind
        Alert.alert(t('talk.emptyRecording.title'), t('talk.emptyRecording.tooShort'));
        return;
      }
      if (result.interrupted) {
        // Edge case 11: the OS cut the take short (call, backgrounding). The
        // partial's custody moves to DISK immediately — held only in an Alert
        // callback it would die with a suspended app (privacy + reliability
        // gates). The outbox transcribes it and offers it for review.
        void (async () => {
          try {
            await enqueueVoice(
              result.uri,
              result.durationMs,
              result.startedAt,
              getKeepAudioCache()
            );
            Alert.alert(
              t('talk.recordingInterrupted.title'),
              t('talk.recordingInterrupted.savedMessage')
            );
            void outbox.drain();
          } catch (enqueueError) {
            // enqueueVoice rolled back, so the cache file is intact — the
            // direct pipeline is a real recovery, not a dead end
            // (re-verify gate: this branch must not strand the words).
            Alert.alert(
              t('outbox.saveFailed.title'),
              enqueueFailureMessage(enqueueError),
              [
                { text: t('common.tryAgain'), onPress: () => void runVoicePipeline(result) },
                {
                  text: t('common.discard'),
                  style: 'cancel',
                  onPress: () => discardRecording(result.uri),
                },
              ],
              { cancelable: false }
            );
          }
        })();
        return;
      }
      void runVoicePipeline(result);
    },
    [runVoicePipeline, outbox]
  );

  // B8: a take that ends with no recoverable audio unsticks the overlay and
  // says so — never a frozen timer over a silent loss.
  const handleRecorderError = useCallback((message: string | null) => {
    setOverlayOpen(false);
    Alert.alert(
      t('talk.recordingStopError.title'),
      message ?? t('talk.recordingStopError.message')
    );
  }, []);

  const recorder = useRecorder(handleFinish, handleRecorderError);

  const startRecording = useCallback(async () => {
    if (busyRef.current) return;
    const outcome = await recorder.start();
    if (outcome === 'ok') {
      tick();
      setOverlayOpen(true);
    } else if (outcome === 'permission-denied') {
      Alert.alert(t('talk.microphoneOff.title'), t('talk.microphoneOff.message'));
      setTypeOpen(true);
    } else {
      Alert.alert(
        t('talk.recordingStartError.title'),
        recorder.startError ?? t('talk.recordingStartError.fallback')
      );
    }
  }, [recorder]);

  const stopRecording = useCallback(() => {
    tick();
    recorder.finish();
  }, [recorder]);

  const cancelRecording = useCallback(() => {
    setOverlayOpen(false);
    recorder.cancel();
  }, [recorder]);

  const openTypeMode = useCallback(() => {
    if (busyRef.current) return;
    setTypeOpen(true);
  }, []);

  const reviewNextOutbox = useCallback(() => {
    // W26: the fourth entry point into the 1-deep review slot gets the same
    // guards as the other three — never clobber an in-flight capture.
    if (busyRef.current || getPendingEntry()) return;
    const item = outbox.ready[0];
    if (!item?.parsed || item.kind === 'confirmed') return;
    setPendingEntry({
      // The outbox id doubles as the idempotency key (B6): it survives an
      // app kill, so a resurrected item's re-save dedupes server-side.
      clientId: item.id,
      userId: item.userId,
      transcript: item.transcript ?? item.text ?? '',
      parsed: item.parsed,
      model: item.model ?? 'outbox',
      latencyMs: item.latencyMs ?? 0,
      durationMs: item.durationMs,
      capturedAt: item.capturedAt,
      timezone: item.timezone,
      audioUri: item.keepAudio ? item.audioPath : undefined,
      source: item.kind,
      outboxId: item.id,
    });
    router.push('/review');
  }, [outbox.ready]);

  // B23: a stuck item is the user's call — keep trying or let it go, with
  // the audio (if any) deleted only on their explicit choice. A stuck
  // CONFIRMED item holds a fully reviewed entry, so it reopens in the review
  // gate instead of offering a blind discard (reliability gate).
  const handleStuck = useCallback(() => {
    const item = outbox.stuck[0];
    if (!item) return;
    if (item.kind === 'confirmed' && item.savePayload) {
      Alert.alert(t('outbox.stuck.title'), t('outbox.stuck.confirmedMessage'), [
        {
          text: t('outbox.stuck.openIt'),
          onPress: () => {
            if (busyRef.current || getPendingEntry()) return;
            const pending = pendingFromSavePayload(item);
            if (!pending) return;
            setPendingEntry(pending);
            router.push('/review');
          },
        },
        {
          text: t('outbox.stuck.keepTrying'),
          onPress: () => void outbox.retryStuck(item.id),
        },
        { text: t('common.notNow'), style: 'cancel' },
      ]);
      return;
    }
    Alert.alert(t('outbox.stuck.title'), t('outbox.stuck.message'), [
      {
        text: t('outbox.stuck.keepTrying'),
        onPress: () => void outbox.retryStuck(item.id),
      },
      {
        text: t('common.discard'),
        style: 'destructive',
        onPress: () => void removeOutboxItem(item.id).catch(() => {}),
      },
      { text: t('common.notNow'), style: 'cancel' },
    ]);
  }, [outbox]);

  const handleTypeSubmit = useCallback(
    async (text: string) => {
      if (busyRef.current) return;
      const capturedAt = Date.now();
      setTypeOpen(false);
      setBusy(true);
      try {
        await parseAndReview(text, 'text', 0, capturedAt);
      } catch (e) {
        if (isNetworkFailure(e)) {
          try {
            await enqueueText(text, capturedAt);
            setTypeClearSignal((n) => n + 1); // the words are safe in the outbox
            Alert.alert(t('outbox.savedOffline.title'), t('outbox.savedOffline.message'));
          } catch (enqueueError) {
            // Storage refused (B10): put the words back where the user can
            // see them instead of toasting a success that didn't happen.
            setTypeDraft((prev) => ({ text, signal: (prev?.signal ?? 0) + 1 }));
            setTypeOpen(true);
            Alert.alert(t('outbox.saveFailed.title'), enqueueFailureMessage(enqueueError));
          }
          return;
        }
        offerParseRecovery(
          text,
          'text',
          0,
          capturedAt,
          e instanceof Error ? e.message : t('common.somethingWentWrong'),
          e instanceof Error && e.message === t('errors.reviewBusy')
            ? t('common.somethingWentWrong')
            : undefined
        );
      } finally {
        setBusy(false);
      }
    },
    [offerParseRecovery, parseAndReview, setBusy]
  );

  const stageHint = processing
    ? t('talk.stage.thinking')
    : justSaved
      ? t('talk.stage.saved')
      : t('talk.stage.ready');

  return (
    <Screen>
      <View style={styles.header}>
        <View>
          <Text style={type.eyebrow}>{eyebrowDate()}</Text>
          <Text style={[type.display1, styles.headline]}>{t('talk.title')}</Text>
        </View>
        <Pressable style={styles.echoButton} onPress={() => router.push('/profile')}>
          <MiniEchoMark size={26} />
        </Pressable>
      </View>

      <Text style={styles.loggedLabel}>{t('talk.loggedToday')}</Text>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        style={styles.chipScroll}
        contentContainerStyle={styles.chipRow}
      >
        {outbox.ready.length > 0 ? (
          <Pressable onPress={reviewNextOutbox}>
            <Chip
              tone="tonal"
              label={t(
                outbox.ready.length === 1 ? 'outbox.chipReadyOne' : 'outbox.chipReadyMany',
                { count: outbox.ready.length }
              )}
            />
          </Pressable>
        ) : null}
        {outbox.pending.length > 0 ? (
          <Pressable onPress={outbox.drain}>
            <Chip
              label={t(
                outbox.pending.length === 1
                  ? 'outbox.chipPendingOne'
                  : 'outbox.chipPendingMany',
                { count: outbox.pending.length }
              )}
            />
          </Pressable>
        ) : null}
        {outbox.stuck.length > 0 ? (
          <Pressable onPress={handleStuck}>
            <Chip
              label={t(
                outbox.stuck.length === 1 ? 'outbox.chipStuckOne' : 'outbox.chipStuckMany',
                { count: outbox.stuck.length }
              )}
            />
          </Pressable>
        ) : null}
        {auth.status === 'unconfigured' ? (
          <Chip label={t('talk.summary.supabaseNotConfigured')} />
        ) : auth.status === 'error' ? (
          <Pressable onPress={() => Alert.alert(t('talk.summary.connectionErrorTitle'), auth.message)}>
            <Chip label={t('talk.summary.connectionErrorChip')} />
          </Pressable>
        ) : todayChips.length > 0 ? (
          todayChips.map((chip) => <Chip key={chip} label={chip} />)
        ) : todayNotes > 0 ? (
          <Chip
            label={t(todayNotes === 1 ? 'talk.summary.oneNote' : 'talk.summary.manyNotes', {
              count: todayNotes,
            })}
          />
        ) : (
          <Chip label={t('talk.summary.empty')} />
        )}
      </ScrollView>

      <View style={styles.stage}>
        <LinearGradient
          colors={['rgba(94,234,212,0.11)', 'rgba(94,234,212,0)']}
          style={styles.stageGlow}
        />
        <View style={styles.orbArea}>
          <EchoOrb size={128} thinking={processing} bloom={bloomCount} />
        </View>
        <Text style={styles.stageHint}>{stageHint}</Text>
        <Pressable
          style={({ pressed }) => [
            styles.talkButton,
            pressed && styles.pressed,
            processing && styles.dimmed,
          ]}
          onPress={startRecording}
          disabled={recorder.phase !== 'idle' || processing}
        >
          <Ionicons name="mic" size={30} color={colors.stageInk} />
        </Pressable>
        <Pressable
          style={[styles.typeInstead, processing && styles.dimmed]}
          onPress={openTypeMode}
          disabled={processing}
          hitSlop={8}
        >
          <Ionicons name="create-outline" size={16} color={colors.stageTonalInk} />
          <Text style={styles.typeInsteadLabel}>{t('talk.typeInstead')}</Text>
        </Pressable>
      </View>

      <RecordingOverlay
        visible={overlayOpen}
        durationMillis={recorder.durationMillis}
        level={recorder.level}
        onStop={stopRecording}
        onCancel={cancelRecording}
        onTypeInstead={() => {
          cancelRecording();
          setTypeOpen(true);
        }}
      />

      <TypeOverlay
        visible={typeOpen}
        draft={typeDraft}
        clearSignal={typeClearSignal}
        onCancel={() => setTypeOpen(false)}
        onSubmit={handleTypeSubmit}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  header: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'flex-start',
    justifyContent: 'space-between',
  },
  headline: {
    marginTop: 6,
  },
  echoButton: {
    width: 44,
    height: 44,
    borderRadius: 22,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.card,
  },
  loggedLabel: {
    marginTop: spacing.lg,
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.inkSoft,
  },
  chipScroll: {
    marginTop: 10,
    flexGrow: 0,
  },
  chipRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  stage: {
    marginTop: 22,
    marginBottom: controls.tabBarClearance,
    flex: 1,
    borderRadius: radii.stage,
    backgroundColor: colors.stage,
    overflow: 'hidden',
    alignItems: 'center',
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.lg,
  },
  stageGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 180,
  },
  orbArea: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  stageHint: {
    fontFamily: fonts.regular,
    fontSize: 15,
    color: 'rgba(244,241,255,0.66)',
  },
  talkButton: {
    marginTop: 22,
    width: 84,
    height: 84,
    borderRadius: 42,
    backgroundColor: colors.violet,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.pill,
  },
  pressed: {
    transform: [{ scale: 0.97 }],
  },
  dimmed: {
    opacity: 0.5,
  },
  typeInstead: {
    marginTop: spacing.sm,
    height: 44,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  typeInsteadLabel: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.stageTonalInk,
  },
});
