import { Ionicons } from '@expo/vector-icons';
import { setAudioModeAsync, useAudioPlayer, useAudioPlayerStatus } from 'expo-audio';
import { router, useLocalSearchParams } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Text,
  TextInput,
  View,
} from 'react-native';

import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';
import { CATEGORY_META } from '@/features/entries/categoryMeta';
import {
  useDeleteEntry,
  useEntries,
  useEntry,
  useUpdateJournal,
} from '@/features/entries/queries';
import { supabase } from '@/lib/supabase';
import { languageTag, t } from '@/locales/i18n';
import { colors, fonts, moodRamp, radii, spacing, type } from '@/theme/tokens';
import type { Log } from '@/types/db';

// Day 5: full journal (editable), logs, mood, delete. Log-row editing after
// save is Phase 2 polish — the Review screen is where logs get shaped.

function detailEyebrow(localDate: string, createdAt: string): string {
  const d = new Date(`${localDate}T12:00:00`);
  const weekday = d.toLocaleDateString(languageTag, { weekday: 'long' });
  const month = d.toLocaleDateString(languageTag, { month: 'long' });
  const date = t('formats.sectionDate', {
    weekday,
    month,
    day: d.getDate(),
  }).toUpperCase();
  const time = new Date(createdAt)
    .toLocaleTimeString(languageTag, { hour: 'numeric', minute: '2-digit' })
    .toUpperCase();
  return t('formats.dateTime', { date, time });
}

function logSummary(log: Log): string {
  const parts: string[] = [];
  const activity = log.details?.activity;
  if (typeof activity === 'string') parts.push(activity);
  if (log.value !== null) {
    parts.push(
      log.unit
        ? t('formats.valueWithUnit', { value: log.value, unit: log.unit })
        : String(log.value)
    );
  }
  if (log.duration_min !== null) {
    parts.push(t('formats.minutes', { minutes: log.duration_min }));
  }
  return parts.length > 0 ? parts.join(t('formats.listSeparator')) : t('common.logged');
}

export default function EntryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { isPending } = useEntries();
  const entry = useEntry(id);
  const updateJournal = useUpdateJournal();
  const deleteEntry = useDeleteEntry();

  const [journal, setJournal] = useState<string | null>(null);
  const journalText = journal ?? entry?.polished_text ?? '';
  const dirty = entry !== undefined && journal !== null && journal !== (entry.polished_text ?? '');

  // Kept voice note (audit B2): the private bucket needs a short-lived
  // signed URL, fetched on first tap — never eagerly for every entry.
  const [audioUrl, setAudioUrl] = useState<string | null>(null);
  const [audioLoading, setAudioLoading] = useState(false);
  const [audioError, setAudioError] = useState(false);
  // keepAudioSessionActive closes expo-audio's 100ms deactivate-on-pause
  // race against the recorder (SDK 54 gate) — the two surfaces share one
  // global audio session.
  const player = useAudioPlayer(audioUrl ?? undefined, { keepAudioSessionActive: true });
  const playerStatus = useAudioPlayerStatus(player);
  const autoPlayedRef = useRef(false);
  useEffect(() => {
    // Autoplay once the NEW player (recreated when its source arrives) has
    // actually buffered: iOS maps play() to playImmediately(atRate:), which
    // silently drops the rate request on an unbuffered remote URL (SDK 54
    // gate BLOCK). And set the audio mode first — without playsInSilentMode
    // a muted iPhone plays silence while the UI shows "pause" (gate BLOCK).
    // NOTE: setAudioModeAsync REPLACES the whole native session config;
    // useRecorder re-sets its own mode on every start(), which is what keeps
    // these two surfaces from fighting (documented both ends).
    if (!audioUrl || !playerStatus.isLoaded || autoPlayedRef.current) return;
    autoPlayedRef.current = true;
    void (async () => {
      try {
        await setAudioModeAsync({ playsInSilentMode: true });
      } catch {
        // mode is best-effort; play regardless
      }
      player.play();
    })();
  }, [audioUrl, playerStatus.isLoaded, player]);

  // A failed or expired signed URL emits NO status event on iOS (the
  // publisher only fires on ready) — without a timeout the row would show
  // "play" and no-op forever (SDK 54 gate). 12s covers slow links.
  useEffect(() => {
    if (!audioUrl || playerStatus.isLoaded) return;
    const timer = setTimeout(() => {
      setAudioError(true);
      setAudioUrl(null);
      autoPlayedRef.current = false;
    }, 12_000);
    return () => clearTimeout(timer);
  }, [audioUrl, playerStatus.isLoaded]);

  const audioFetchedAtRef = useRef(0);
  const toggleRecording = async () => {
    if (!entry?.audio_path || audioLoading) return;
    // A signed URL lives 300s — resuming after a long pause must re-sign,
    // not replay a dead URL with no error surface (re-verify gate).
    const urlFresh = Date.now() - audioFetchedAtRef.current < 240_000;
    if (audioUrl && urlFresh) {
      if (playerStatus.playing) {
        player.pause();
      } else {
        try {
          await setAudioModeAsync({ playsInSilentMode: true });
        } catch {
          // best-effort
        }
        // A finished item parks at the end and play() is a no-op there
        // (SDK 54 gate BLOCK): rewind first or the button dies after one
        // listen.
        if (playerStatus.didJustFinish || playerStatus.currentTime >= playerStatus.duration) {
          try {
            await player.seekTo(0);
          } catch {
            // seek is best-effort; play below still covers the common case
          }
        }
        player.play();
      }
      return;
    }
    setAudioLoading(true);
    setAudioError(false);
    try {
      // Short-lived by design (privacy gate): a tap-to-play interaction
      // needs minutes, not the hour a bearer URL to raw voice would live.
      const { data, error } = await supabase.storage
        .from('audio')
        .createSignedUrl(entry.audio_path, 300);
      if (error || !data?.signedUrl) throw new Error(error?.message);
      audioFetchedAtRef.current = Date.now();
      autoPlayedRef.current = false; // a refreshed source autoplays again
      setAudioUrl(data.signedUrl);
    } catch {
      setAudioError(true);
    } finally {
      setAudioLoading(false);
    }
  };

  if (!entry) {
    return (
      <Screen>
        {isPending ? (
          <View style={styles.centerFill}>
            <ActivityIndicator color={colors.violet} />
          </View>
        ) : (
          <EmptyState title={t('entry.notFound.title')} hint={t('entry.notFound.hint')} />
        )}
      </Screen>
    );
  }

  const confirmDelete = () => {
    Alert.alert(t('entry.delete.title'), t('entry.delete.message'), [
      { text: t('entry.delete.keep'), style: 'cancel' },
      {
        text: t('entry.delete.confirm'),
        style: 'destructive',
        onPress: () =>
          deleteEntry.mutate(
            { id: entry.id, audioPath: entry.audio_path },
            {
              onSuccess: () => router.back(),
              onError: (e) => Alert.alert(t('entry.delete.errorTitle'), e.message),
            }
          ),
      },
    ]);
  };

  const saveJournal = () => {
    updateJournal.mutate(
      { id: entry.id, polishedText: journalText.trim() },
      {
        onSuccess: () => setJournal(null),
        onError: (e) => Alert.alert(t('entry.saveErrorTitle'), e.message),
      }
    );
  };

  return (
    <Screen>
      <KeyboardAvoidingView style={styles.flex} behavior="padding">
        <ScrollView showsVerticalScrollIndicator={false} contentContainerStyle={styles.content}>
          <View style={styles.topBar}>
            <Pressable onPress={() => router.back()} hitSlop={12} style={styles.backButton}>
              <Ionicons name="chevron-back" size={22} color={colors.ink} />
            </Pressable>
            <Pressable onPress={confirmDelete} hitSlop={12}>
              <Text style={styles.deleteLabel}>{t('common.delete')}</Text>
            </Pressable>
          </View>

          <Text style={type.eyebrow}>{detailEyebrow(entry.local_date, entry.created_at)}</Text>

          {entry.mood_score !== null || entry.mood_labels.length > 0 ? (
            <View style={styles.moodRow}>
              {entry.mood_score !== null ? (
                <View
                  style={[styles.moodDot, { backgroundColor: moodRamp[entry.mood_score - 1] }]}
                />
              ) : null}
              {entry.mood_labels.map((label) => (
                <View key={label} style={styles.moodChip}>
                  <Text style={styles.moodChipLabel}>{label}</Text>
                </View>
              ))}
            </View>
          ) : null}

          {entry.sensitive ? (
            // The quiet crisis banner is the entry's PERMANENT treatment
            // (SPEC §9.8, §10 row 16; audit B20) — it must exist wherever
            // the entry is read, and doubly so now that this screen can
            // replay the recording of a heavy moment (privacy gate BLOCK).
            <View style={styles.sensitiveBanner}>
              <Text style={styles.sensitiveText}>{t('review.sensitiveMessage')}</Text>
            </View>
          ) : null}

          {entry.audio_path ? (
            <Pressable
              style={[styles.logRow, styles.audioRow]}
              onPress={() => void toggleRecording()}
              disabled={audioLoading}
            >
              <View style={styles.logIcon}>
                {audioLoading ? (
                  <ActivityIndicator size="small" color={colors.violet} />
                ) : (
                  <Ionicons
                    name={playerStatus.playing ? 'pause' : 'play'}
                    size={18}
                    color={colors.violet}
                  />
                )}
              </View>
              <View>
                <Text style={styles.logCategory}>{t('entry.recording.label')}</Text>
                <Text style={styles.logSummary}>
                  {t(
                    audioError
                      ? 'entry.recording.error'
                      : playerStatus.playing
                        ? 'entry.recording.pause'
                        : 'entry.recording.play'
                  )}
                </Text>
              </View>
            </Pressable>
          ) : null}

          <TextInput
            style={styles.journal}
            value={journalText}
            onChangeText={setJournal}
            multiline
            scrollEnabled={false}
            placeholder={t('entry.journalPlaceholder')}
            placeholderTextColor={colors.inkSoft}
          />

          {dirty ? (
            <Pressable
              style={({ pressed }) => [styles.saveButton, pressed && styles.saveButtonPressed]}
              onPress={saveJournal}
              disabled={updateJournal.isPending}
            >
              <Text style={styles.saveLabel}>
                {t(updateJournal.isPending ? 'entry.saving' : 'entry.saveChanges')}
              </Text>
            </Pressable>
          ) : null}

          {entry.logs.length > 0 ? (
            <>
              <Text style={styles.sectionLabel}>{t('entry.logged')}</Text>
              {entry.logs.map((log) => (
                <View key={log.id} style={styles.logRow}>
                  <View style={styles.logIcon}>
                    <Ionicons
                      name={CATEGORY_META[log.category].icon}
                      size={18}
                      color={colors.violet}
                    />
                  </View>
                  <View>
                    <Text style={styles.logCategory}>{CATEGORY_META[log.category].label}</Text>
                    <Text style={styles.logSummary}>{logSummary(log)}</Text>
                  </View>
                </View>
              ))}
            </>
          ) : null}
        </ScrollView>
      </KeyboardAvoidingView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  flex: {
    flex: 1,
  },
  centerFill: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  content: {
    paddingBottom: spacing.xxl,
  },
  topBar: {
    marginTop: spacing.sm,
    marginBottom: spacing.lg,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  backButton: {
    marginLeft: -6,
  },
  deleteLabel: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.danger,
  },
  moodRow: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  moodDot: {
    width: 12,
    height: 12,
    borderRadius: 6,
  },
  moodChip: {
    height: 28,
    paddingHorizontal: 12,
    borderRadius: radii.pill,
    backgroundColor: colors.wash,
    justifyContent: 'center',
  },
  moodChipLabel: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.inkSoft,
  },
  journal: {
    marginTop: spacing.md,
    fontFamily: fonts.regular,
    fontSize: 17,
    lineHeight: 27,
    color: colors.ink,
    padding: 0,
  },
  saveButton: {
    marginTop: spacing.md,
    alignSelf: 'flex-start',
    height: 40,
    paddingHorizontal: spacing.lg,
    borderRadius: radii.pill,
    backgroundColor: colors.violetTint,
    justifyContent: 'center',
  },
  saveButtonPressed: {
    backgroundColor: colors.violetTintPress,
  },
  saveLabel: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.violet,
  },
  sectionLabel: {
    marginTop: spacing.stackLoose,
    marginBottom: spacing.sm,
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.inkSoft,
  },
  logRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    backgroundColor: colors.card,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radii.field,
    padding: spacing.md,
    marginBottom: spacing.sm,
  },
  audioRow: {
    marginTop: spacing.md,
    marginBottom: 0,
  },
  sensitiveBanner: {
    marginTop: spacing.md,
    backgroundColor: colors.wash,
    borderRadius: radii.field,
    padding: spacing.md,
  },
  sensitiveText: {
    fontFamily: fonts.regular,
    fontSize: 13,
    lineHeight: 20,
    color: colors.inkSoft,
  },
  logIcon: {
    width: 36,
    height: 36,
    borderRadius: 18,
    backgroundColor: colors.violetTint,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logCategory: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.ink,
  },
  logSummary: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.inkSoft,
  },
});
