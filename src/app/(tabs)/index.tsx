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
import { enqueueText, enqueueTranscript, enqueueVoice } from '@/features/outbox/outboxStore';
import { useOutbox } from '@/features/outbox/useOutbox';
import {
  isNetworkFailure,
  parseTranscript,
  PipelineError,
  transcribeAudio,
} from '@/features/parsing/api';
import { setPendingEntry } from '@/features/parsing/pendingEntry';
import { consumeRetryDraft } from '@/features/parsing/retryDraft';
import { journalOnlyEntry } from '@/features/parsing/schema';
import { RecordingOverlay } from '@/features/recording/RecordingOverlay';
import { useRecorder, type RecordingResult } from '@/features/recording/useRecorder';
import { TypeOverlay } from '@/features/typing/TypeOverlay';
import { eyebrowDate } from '@/lib/dates';
import { tick } from '@/lib/haptics';
import { t } from '@/locales/i18n';
import { colors, controls, fonts, radii, shadows, spacing, type } from '@/theme/tokens';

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
            { text: t('talk.accountNudge.notNow'), style: 'cancel' },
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
   *  recovery — the transcript itself is never lost (SPEC §7). */
  const parseAndReview = useCallback(
    async (transcript: string, source: 'voice' | 'text', durationMs: number) => {
      const { parsed, model, latencyMs } = await parseTranscript(transcript);
      setPendingEntry({
        transcript,
        parsed,
        model,
        latencyMs,
        durationMs,
        capturedAt: Date.now(),
        source,
      });
      if (source === 'text') setTypeClearSignal((n) => n + 1);
      router.push('/review');
    },
    []
  );

  const offerParseRecovery = useCallback(
    (transcript: string, source: 'voice' | 'text', durationMs: number, message: string) => {
      Alert.alert(t('talk.parseRecovery.title'), message, [
        {
          text: t('common.tryAgain'),
          onPress: async () => {
            if (busyRef.current) return;
            setBusy(true);
            try {
              await parseAndReview(transcript, source, durationMs);
            } catch (e) {
              offerParseRecovery(
                transcript,
                source,
                durationMs,
                e instanceof Error ? e.message : t('common.stillNotWorking')
              );
            } finally {
              setBusy(false);
            }
          },
        },
        {
          text: t('talk.parseRecovery.saveAsJournal'),
          onPress: () => {
            setPendingEntry({
              transcript,
              parsed: journalOnlyEntry(transcript),
              model: 'fallback',
              latencyMs: 0,
              durationMs,
              capturedAt: Date.now(),
              source,
            });
            if (source === 'text') setTypeClearSignal((n) => n + 1);
            router.push('/review');
          },
        },
        { text: t('common.discard'), style: 'cancel' },
      ]);
    },
    [parseAndReview, setBusy]
  );

  const runVoicePipeline = useCallback(
    async (result: RecordingResult) => {
      if (busyRef.current) return;
      setBusy(true);
      try {
        const transcript = await transcribeAudio(result.uri);
        if (!transcript) {
          Alert.alert(
            t('talk.emptyRecording.title'),
            t('talk.emptyRecording.message')
          );
          return;
        }
        try {
          await parseAndReview(transcript, 'voice', result.durationMs);
        } catch (e) {
          if (isNetworkFailure(e)) {
            await enqueueTranscript(transcript, result.durationMs);
            Alert.alert(t('outbox.savedOffline.title'), t('outbox.savedOffline.message'));
            return;
          }
          offerParseRecovery(
            transcript,
            'voice',
            result.durationMs,
            e instanceof Error ? e.message : t('common.somethingWentWrong')
          );
        }
      } catch (e) {
        if (isNetworkFailure(e)) {
          // Offline: the capture waits in the outbox and processes itself
          // when the network returns (SPEC edge case 10).
          await enqueueVoice(result.uri, result.durationMs);
          Alert.alert(t('outbox.savedOffline.title'), t('outbox.savedOffline.message'));
          return;
        }
        // Transcription failed — the audio file still exists, so retry works.
        Alert.alert(
          t('talk.transcriptionError.title'),
          e instanceof PipelineError ? e.message : t('common.somethingWentWrongTryAgain'),
          [
            { text: t('common.tryAgain'), onPress: () => runVoicePipeline(result) },
            { text: t('common.discard'), style: 'cancel' },
          ]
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
        Alert.alert(t('talk.emptyRecording.title'), t('talk.emptyRecording.tooShort'));
        return;
      }
      runVoicePipeline(result);
    },
    [runVoicePipeline]
  );

  const recorder = useRecorder(handleFinish);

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
    const item = outbox.ready[0];
    if (!item?.parsed) return;
    setPendingEntry({
      transcript: item.transcript ?? item.text ?? '',
      parsed: item.parsed,
      model: item.model ?? 'outbox',
      latencyMs: item.latencyMs ?? 0,
      durationMs: item.durationMs,
      capturedAt: item.capturedAt,
      source: item.kind,
      outboxId: item.id,
    });
    router.push('/review');
  }, [outbox.ready]);

  const handleTypeSubmit = useCallback(
    async (text: string) => {
      if (busyRef.current) return;
      setTypeOpen(false);
      setBusy(true);
      try {
        await parseAndReview(text, 'text', 0);
      } catch (e) {
        if (isNetworkFailure(e)) {
          await enqueueText(text);
          setTypeClearSignal((n) => n + 1); // the words are safe in the outbox
          Alert.alert(t('outbox.savedOffline.title'), t('outbox.savedOffline.message'));
          return;
        }
        offerParseRecovery(
          text,
          'text',
          0,
          e instanceof Error ? e.message : t('common.somethingWentWrong')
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
        <Pressable style={styles.echoButton} onPress={() => router.push('/settings')}>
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
