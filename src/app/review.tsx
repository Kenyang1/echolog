import { Ionicons } from '@expo/vector-icons';
import { LinearGradient } from 'expo-linear-gradient';
import { router, useLocalSearchParams, useNavigation } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Pressable,
  ScrollView,
  StyleSheet,
  Switch,
  Text,
  TextInput,
  View,
} from 'react-native';

import { useQueryClient } from '@tanstack/react-query';

import { EchoOrb } from '@/components/echo/EchoOrb';
import { EmptyState } from '@/components/ui/EmptyState';
import { ALL_CATEGORIES, CATEGORY_META } from '@/features/entries/categoryMeta';
import { setSaveCelebration } from '@/features/entries/celebrate';
import { retainAudio } from '@/features/entries/audioRetention';
import { entriesKey } from '@/features/entries/queries';
import { saveEntry, type SaveEntryInput } from '@/features/entries/saveEntry';
import { discardRecording } from '@/features/recording/audioFiles';
import { isLateNight, localDateString } from '@/lib/dates';
import { success } from '@/lib/haptics';
import { newClientId } from '@/lib/ids';
import {
  clearPendingEntry,
  getPendingEntry,
  setPendingEntry,
  type PendingEntry,
} from '@/features/parsing/pendingEntry';
import {
  enqueueConfirmed,
  removeItem as removeOutboxItem,
} from '@/features/outbox/outboxStore';
import { isNetworkFailure } from '@/features/parsing/api';
import { setRetryDraft } from '@/features/parsing/retryDraft';
import type { ParsedLog } from '@/features/parsing/schema';
import { languageTag, t } from '@/locales/i18n';
import { colors, controls, fonts, moodRamp, radii, shadows, spacing } from '@/theme/tokens';

// Review & Confirm — artboard 04: Echo peeking over a paper sheet on the
// dimmed stage; editable log cards, mood row, journal; save or discard.
// The mandatory gate before anything is written (SPEC.md §3.3).

const SAMPLE: PendingEntry = {
  clientId: 'dev-sample', // replaced with a fresh id at seed time — see below
  transcript:
    'uh so I did like a 30 minute run this morning, drank maybe 4 glasses of water, actually 5, and honestly feeling kind of drained but proud of myself',
  parsed: {
    is_loggable: true,
    sensitive: false,
    logs: [
      {
        category: 'workout',
        value: null,
        unit: null,
        duration_min: 30,
        details: { activity: 'run' },
        // Device-local date, never UTC (audit W32 / edge case 13's bug class).
        occurred_on: localDateString(),
        confidence: 0.95,
      },
      {
        category: 'water',
        value: 5,
        unit: 'glasses',
        duration_min: null,
        details: {},
        occurred_on: localDateString(),
        confidence: 0.9,
      },
    ],
    mood_score: 3,
    mood_labels: ['drained', 'proud'],
    polished_text:
      'Got a 30-minute run in this morning and kept up with water — five glasses. Feeling kind of drained, but honestly proud of myself.',
    reflection: 'tired and still showed up — that counts.',
  },
  model: 'sample',
  latencyMs: 0,
  durationMs: 14000,
  capturedAt: Date.now(),
  source: 'voice',
};

function logSummary(log: ParsedLog): string {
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

function eyebrowTime(capturedAt: number): string {
  const time = new Date(capturedAt)
    .toLocaleTimeString(languageTag, { hour: 'numeric', minute: '2-digit' })
    .toUpperCase();
  return t('formats.todayTime', { time });
}

type CardProps = {
  log: ParsedLog;
  editing: boolean;
  onToggleEdit: () => void;
  onChange: (log: ParsedLog) => void;
  onRemove: () => void;
};

function LogCard({ log, editing, onToggleEdit, onChange, onRemove }: CardProps) {
  const meta = CATEGORY_META[log.category];

  const numeric = (text: string): number | null => {
    const trimmed = text.trim();
    if (trimmed === '') return null;
    const n = Number(trimmed);
    return Number.isFinite(n) ? n : null;
  };

  return (
    <View style={styles.logCard}>
      <View style={styles.logCardRow}>
        <View style={styles.logIcon}>
          <Ionicons name={meta.icon} size={18} color={colors.violet} />
        </View>
        <View style={styles.logCardBody}>
          <Text style={styles.logCategory}>{meta.label}</Text>
          <Text style={styles.logSummary}>{logSummary(log)}</Text>
        </View>
        <Pressable onPress={onToggleEdit} hitSlop={8} style={styles.editButton}>
          <Text style={styles.editLabel}>
            {t(editing ? 'review.done' : 'review.edit')}
          </Text>
        </Pressable>
      </View>

      {editing ? (
        <View style={styles.editArea}>
          <ScrollView horizontal showsHorizontalScrollIndicator={false}>
            <View style={styles.categoryRow}>
              {ALL_CATEGORIES.map((category) => (
                <Pressable
                  key={category}
                  onPress={() => onChange({ ...log, category })}
                  style={[
                    styles.categoryChip,
                    category === log.category && styles.categoryChipActive,
                  ]}
                >
                  <Text
                    style={[
                      styles.categoryChipLabel,
                      category === log.category && styles.categoryChipLabelActive,
                    ]}
                  >
                    {CATEGORY_META[category].label}
                  </Text>
                </Pressable>
              ))}
            </View>
          </ScrollView>
          <View style={styles.fieldRow}>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>{t('review.fields.amount')}</Text>
              <TextInput
                style={styles.fieldInput}
                defaultValue={log.value === null ? '' : String(log.value)}
                keyboardType="numeric"
                placeholder={t('common.dashPlaceholder')}
                placeholderTextColor={colors.inkSoft}
                onChangeText={(t) => onChange({ ...log, value: numeric(t) })}
              />
            </View>
            <View style={[styles.field, styles.fieldWide]}>
              <Text style={styles.fieldLabel}>{t('review.fields.unit')}</Text>
              <TextInput
                style={styles.fieldInput}
                defaultValue={log.unit ?? ''}
                placeholder={t('common.dashPlaceholder')}
                placeholderTextColor={colors.inkSoft}
                autoCapitalize="none"
                onChangeText={(t) => onChange({ ...log, unit: t.trim() === '' ? null : t.trim() })}
              />
            </View>
            <View style={styles.field}>
              <Text style={styles.fieldLabel}>{t('review.fields.minutes')}</Text>
              <TextInput
                style={styles.fieldInput}
                defaultValue={log.duration_min === null ? '' : String(log.duration_min)}
                keyboardType="numeric"
                placeholder={t('common.dashPlaceholder')}
                placeholderTextColor={colors.inkSoft}
                onChangeText={(t) => {
                  const n = numeric(t);
                  onChange({ ...log, duration_min: n === null ? null : Math.round(n) });
                }}
              />
            </View>
          </View>
          <Pressable onPress={onRemove} hitSlop={8} style={styles.removeButton}>
            <Text style={styles.removeLabel}>{t('review.removeLog')}</Text>
          </Pressable>
        </View>
      ) : null}
    </View>
  );
}

export default function ReviewScreen() {
  const { seed } = useLocalSearchParams<{ seed?: string }>();
  if (__DEV__ && seed === '1' && !getPendingEntry()) {
    // Fresh id + timestamp per seed: a fixed clientId would make every dev
    // save after the first an idempotent no-op (B6).
    setPendingEntry({ ...SAMPLE, clientId: newClientId(), capturedAt: Date.now() });
  }
  const pending = getPendingEntry();

  const [logs, setLogs] = useState<ParsedLog[]>(pending?.parsed.logs ?? []);
  const [moodScore, setMoodScore] = useState<number | null>(pending?.parsed.mood_score ?? null);
  const [moodLabels, setMoodLabels] = useState<string[]>(pending?.parsed.mood_labels ?? []);
  const [journal, setJournal] = useState(pending?.parsed.polished_text ?? '');
  const [newLabel, setNewLabel] = useState('');
  const [editingIndex, setEditingIndex] = useState<number | null>(null);
  const [logForYesterday, setLogForYesterday] = useState(pending?.logForYesterday ?? false);
  const [saving, setSaving] = useState(false);
  // Ref, not state (audit B6): two taps in one native event batch both read
  // stale `saving === false`; the ref flips synchronously on the first.
  const savingRef = useRef(false);
  const queryClient = useQueryClient();
  const navigation = useNavigation();

  // Hardware back / programmatic back must not silently discard the capture
  // (SPEC §3.3 mandatory review gate). The swipe gesture is disabled at the
  // navigator level — iOS commits native modal dismissal before JS can veto,
  // which desynced native/JS state. "start over" hands the transcript back to
  // the Talk screen as a pre-filled draft so the words are never lost.
  useEffect(() => {
    const unsubscribe = navigation.addListener('beforeRemove', (e) => {
      const current = getPendingEntry();
      if (!current) return;
      e.preventDefault();
      Alert.alert(t('review.leave.title'), t('review.leave.message'), [
        { text: t('review.leave.keepEditing'), style: 'cancel' },
        {
          text: t('review.leave.startOver'),
          onPress: async () => {
            setRetryDraft(current.transcript);
            // The words continue as a draft — the outbox copy is done.
            // Awaited (B6): leaving before the removal persists would
            // resurrect the item next launch. A kept take goes with the
            // capture it belonged to (B1: every exit settles the file).
            if (current.outboxId) await removeOutboxItem(current.outboxId).catch(() => {});
            if (current.audioUri) discardRecording(current.audioUri);
            clearPendingEntry();
            navigation.dispatch(e.data.action);
          },
        },
        {
          text: t('review.leave.discard'),
          style: 'destructive',
          onPress: async () => {
            if (current.outboxId) await removeOutboxItem(current.outboxId).catch(() => {});
            if (current.audioUri) discardRecording(current.audioUri);
            clearPendingEntry();
            navigation.dispatch(e.data.action);
          },
        },
      ]);
    });
    return unsubscribe;
  }, [navigation]);

  // Edge case 13, centralized in lib/dates (audit W28) and resolved in the
  // capture zone (audit W22 residual).
  const lateNight = pending ? isLateNight(pending.capturedAt, pending.timezone) : false;

  if (!pending) {
    return (
      <View style={styles.emptyRoot}>
        <EmptyState title={t('review.empty.title')} hint={t('review.empty.hint')} />
      </View>
    );
  }

  // Routes through the beforeRemove guard, which offers keep / start over /
  // discard — a deliberate tap still gets one confirmation, same as back.
  const discard = () => {
    router.back();
  };

  const addLabel = () => {
    const label = newLabel.trim().toLowerCase();
    if (label && moodLabels.length < 3 && !moodLabels.includes(label)) {
      setMoodLabels([...moodLabels, label]);
    }
    setNewLabel('');
  };

  const save = async () => {
    if (savingRef.current) return;
    savingRef.current = true;
    setSaving(true);
    const input: SaveEntryInput = {
      clientId: pending.clientId,
      transcript: pending.transcript,
      polishedText: journal.trim() || pending.transcript,
      moodScore,
      moodLabels,
      logs,
      source: pending.source,
      sensitive: pending.parsed.sensitive,
      modelMeta: {
        model: pending.model,
        latency_ms: pending.latencyMs,
        recording_ms: pending.durationMs,
        // Never persist AI commentary on a crisis entry (SPEC §9.8, audit
        // W30) — belt to the prompt's suspenders.
        reflection: pending.parsed.sensitive ? '' : pending.parsed.reflection,
      },
      capturedAt: pending.capturedAt,
      timezone: pending.timezone,
      audioUri: pending.audioUri,
      // Words half of the identity assertion (re-verify gate) — the RPC
      // refuses if the arriving session isn't who captured these words.
      expectedUserId: pending.userId,
      logForYesterday,
    };
    try {
      const saved = await saveEntry(input);
      queryClient.invalidateQueries({ queryKey: entriesKey });
      // Awaited (B6): navigating before the removal persists would resurrect
      // the outbox item next launch and offer the same words for a second
      // save. (Even then, the shared clientId makes that save a no-op.)
      // preserveAudio: a kept take is being handed to the background upload
      // below — its ob-* name keeps it in the sweep's domain if we die first
      // (reliability gate custody handoff).
      if (pending.outboxId) {
        await removeOutboxItem(pending.outboxId, {
          preserveAudio: Boolean(pending.audioUri),
        }).catch(() => {});
      }
      clearPendingEntry();
      if (pending.audioUri) {
        // Fire-and-forget AFTER the save committed (reliability gate): the
        // upload must not hold the spinner hostage on a slow link. Runs on
        // the dedupe branch too — the upload is an idempotent upsert to a
        // deterministic path, so this is what recovers a kill-mid-upload
        // instead of silently discarding an opted-in take.
        void retainAudio(saved.id, pending.audioUri, saved.userId);
      }
      if (!saved.inserted) {
        // The idempotency key matched an existing row (a resurrected or
        // duplicate capture): nothing new was written — including any edits
        // made just now. Say so instead of celebrating (reliability gate).
        Alert.alert(t('review.alreadySaved.title'), t('review.alreadySaved.message'));
        router.back();
        return;
      }
      success();
      setSaveCelebration(moodScore);
      router.back();
    } catch (e) {
      if (isNetworkFailure(e)) {
        // Offline at the moment of truth (audit W25): the confirmed payload
        // waits in the outbox and saves itself verbatim — the mandatory
        // review gate has already been passed. Audio retention DEGRADES on
        // this path (documented): the words will save; a take can't sit
        // untracked waiting for a network that may never return.
        try {
          const { audioUri: keptAudio, ...confirmedInput } = input;
          await enqueueConfirmed(confirmedInput);
          if (pending.outboxId) await removeOutboxItem(pending.outboxId).catch(() => {});
          if (keptAudio) discardRecording(keptAudio);
          clearPendingEntry();
          Alert.alert(t('outbox.savedOffline.title'), t('outbox.savedOffline.message'));
          router.back();
          return;
        } catch {
          // Storage refused too — fall through: the words stay on screen.
        }
      }
      Alert.alert(
        t('review.saveErrorTitle'),
        e instanceof Error ? e.message : t('common.tryAgainQuestion')
      );
    } finally {
      savingRef.current = false;
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <LinearGradient
        colors={['rgba(142,123,255,0.12)', 'rgba(142,123,255,0)']}
        style={styles.stageGlow}
      />
      <View style={styles.orbSlot}>
        <EchoOrb size={156} />
      </View>

      <View style={styles.sheet}>
        <View style={styles.grabber} />
        <KeyboardAvoidingView style={styles.sheetFill} behavior="padding">
          <ScrollView
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            showsVerticalScrollIndicator={false}
          >
            <Text style={styles.eyebrow}>{eyebrowTime(pending.capturedAt)}</Text>
            <Text style={styles.headline}>{t('review.headline')}</Text>

            {pending.parsed.sensitive ? (
              <View style={styles.sensitiveBanner}>
                <Text style={styles.sensitiveText}>{t('review.sensitiveMessage')}</Text>
              </View>
            ) : null}

            {!pending.parsed.is_loggable && logs.length === 0 ? (
              <Text style={styles.journalOnlyNote}>{t('review.journalOnlyMessage')}</Text>
            ) : null}

            <View style={styles.cards}>
              {logs.map((log, i) => (
                <LogCard
                  key={i}
                  log={log}
                  editing={editingIndex === i}
                  onToggleEdit={() => setEditingIndex(editingIndex === i ? null : i)}
                  onChange={(next) => setLogs(logs.map((l, j) => (j === i ? next : l)))}
                  onRemove={() => {
                    setEditingIndex(null);
                    setLogs(logs.filter((_, j) => j !== i));
                  }}
                />
              ))}
            </View>

            <Text style={styles.sectionLabel}>{t('review.mood')}</Text>
            <View style={styles.moodRow}>
              {moodRamp.map((color, i) => {
                const score = i + 1;
                const active = moodScore === score;
                return (
                  <Pressable
                    key={score}
                    onPress={() => setMoodScore(active ? null : score)}
                    hitSlop={6}
                    style={[
                      styles.moodDot,
                      { backgroundColor: color },
                      active ? styles.moodDotActive : styles.moodDotInactive,
                    ]}
                  />
                );
              })}
              <View style={styles.moodLabels}>
                {moodLabels.map((label) => (
                  <Pressable
                    key={label}
                    onPress={() => setMoodLabels(moodLabels.filter((l) => l !== label))}
                    hitSlop={6}
                  >
                    <Text style={styles.moodLabel}>
                      {t('formats.removableLabel', { label })}
                    </Text>
                  </Pressable>
                ))}
                {moodLabels.length < 3 ? (
                  <TextInput
                    style={styles.moodInput}
                    value={newLabel}
                    onChangeText={setNewLabel}
                    onSubmitEditing={addLabel}
                    placeholder={t('review.moodWordPlaceholder')}
                    placeholderTextColor={colors.inkSoft}
                    autoCapitalize="none"
                    returnKeyType="done"
                  />
                ) : null}
              </View>
            </View>

            <TextInput
              style={styles.journal}
              value={journal}
              onChangeText={setJournal}
              multiline
              scrollEnabled={false}
              placeholder={t('review.journalPlaceholder')}
              placeholderTextColor={colors.inkSoft}
            />

            {lateNight ? (
              <View style={styles.yesterdayRow}>
                <Text style={styles.yesterdayLabel}>{t('review.logYesterday')}</Text>
                <Switch
                  value={logForYesterday}
                  onValueChange={setLogForYesterday}
                  trackColor={{ false: colors.line, true: colors.violet }}
                  thumbColor={colors.card}
                />
              </View>
            ) : null}
          </ScrollView>

          <View style={styles.footer}>
            <Pressable
              style={({ pressed }) => [
                styles.saveButton,
                pressed && styles.saveButtonPressed,
                saving && styles.saveButtonBusy,
              ]}
              onPress={save}
              disabled={saving}
            >
              {saving ? (
                <ActivityIndicator color={colors.stageInk} />
              ) : (
                <Text style={styles.saveLabel}>{t('review.saveToday')}</Text>
              )}
            </Pressable>
            <Pressable onPress={discard} hitSlop={8} style={styles.discardButton} disabled={saving}>
              <Text style={styles.discardLabel}>{t('review.discard')}</Text>
            </Pressable>
          </View>
        </KeyboardAvoidingView>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  emptyRoot: {
    flex: 1,
    backgroundColor: colors.paper,
  },
  root: {
    flex: 1,
    backgroundColor: colors.stage,
  },
  stageGlow: {
    position: 'absolute',
    top: 0,
    left: 0,
    right: 0,
    height: 260,
  },
  orbSlot: {
    position: 'absolute',
    top: 24,
    left: 0,
    right: 0,
    alignItems: 'center',
  },
  sheet: {
    flex: 1,
    marginTop: 104,
    backgroundColor: colors.paper,
    borderTopLeftRadius: radii.sheet,
    borderTopRightRadius: radii.sheet,
    paddingTop: 10,
    overflow: 'hidden',
  },
  sheetFill: {
    flex: 1,
  },
  grabber: {
    width: 40,
    height: 5,
    borderRadius: 3,
    backgroundColor: 'rgba(28,22,51,0.16)',
    alignSelf: 'center',
  },
  content: {
    paddingHorizontal: spacing.gutter,
    paddingTop: spacing.md + 4,
    paddingBottom: spacing.md,
  },
  eyebrow: {
    fontFamily: fonts.bold,
    fontSize: 11,
    letterSpacing: 1.32,
    color: colors.inkSoft,
  },
  headline: {
    marginTop: 6,
    fontFamily: fonts.display,
    fontSize: 26,
    letterSpacing: -0.5,
    color: colors.ink,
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
  journalOnlyNote: {
    marginTop: spacing.md,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.inkSoft,
  },
  cards: {
    marginTop: spacing.md,
    gap: 10,
  },
  logCard: {
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.field,
    paddingHorizontal: 14,
    paddingVertical: 12,
    ...shadows.card,
  },
  logCardRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 12,
  },
  logIcon: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.wash,
    alignItems: 'center',
    justifyContent: 'center',
  },
  logCardBody: {
    flex: 1,
    minWidth: 0,
  },
  logCategory: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.inkSoft,
  },
  logSummary: {
    marginTop: 1,
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.ink,
  },
  editButton: {
    height: 44,
    justifyContent: 'center',
    paddingHorizontal: 4,
  },
  editLabel: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.violet,
  },
  editArea: {
    marginTop: spacing.sm,
    gap: spacing.sm,
  },
  categoryRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  categoryChip: {
    height: 32,
    paddingHorizontal: spacing.md,
    borderRadius: radii.pill,
    backgroundColor: colors.wash,
    justifyContent: 'center',
  },
  categoryChipActive: {
    backgroundColor: colors.violet,
  },
  categoryChipLabel: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.inkSoft,
  },
  categoryChipLabelActive: {
    color: colors.card,
  },
  fieldRow: {
    flexDirection: 'row',
    gap: spacing.sm,
  },
  field: {
    flex: 1,
  },
  fieldWide: {
    flex: 1.4,
  },
  fieldLabel: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.inkSoft,
    marginBottom: 4,
  },
  fieldInput: {
    height: 40,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.sm,
    paddingHorizontal: spacing.sm,
    fontFamily: fonts.regular,
    fontSize: 15,
    color: colors.ink,
    backgroundColor: colors.paper,
  },
  removeButton: {
    alignSelf: 'flex-start',
    height: 32,
    justifyContent: 'center',
  },
  removeLabel: {
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.danger,
  },
  sectionLabel: {
    marginTop: 18,
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.inkSoft,
  },
  moodRow: {
    marginTop: 10,
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
  },
  moodDot: {
    borderRadius: radii.pill,
  },
  moodDotActive: {
    width: 30,
    height: 30,
  },
  moodDotInactive: {
    width: 26,
    height: 26,
    opacity: 0.25,
  },
  moodLabels: {
    marginLeft: 'auto',
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
  },
  moodLabel: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.inkSoft,
  },
  moodInput: {
    minWidth: 64,
    height: 32,
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.ink,
    padding: 0,
  },
  journal: {
    marginTop: 18,
    backgroundColor: colors.card,
    borderWidth: 1,
    borderColor: colors.line,
    borderRadius: radii.field,
    padding: spacing.md,
    fontFamily: fonts.regular,
    fontSize: 17,
    lineHeight: 26,
    color: colors.ink,
    minHeight: 96,
    textAlignVertical: 'top',
  },
  yesterdayRow: {
    marginTop: spacing.md,
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  yesterdayLabel: {
    fontFamily: fonts.semibold,
    fontSize: 14,
    color: colors.ink,
  },
  footer: {
    paddingHorizontal: spacing.gutter,
    paddingBottom: spacing.sm,
  },
  saveButton: {
    height: controls.primaryHeight,
    borderRadius: radii.pill,
    backgroundColor: colors.violet,
    alignItems: 'center',
    justifyContent: 'center',
    ...shadows.pill,
  },
  saveButtonPressed: {
    backgroundColor: colors.violetPress,
  },
  saveButtonBusy: {
    opacity: 0.7,
  },
  saveLabel: {
    fontFamily: fonts.displayBold,
    fontSize: 16,
    color: colors.stageInk,
  },
  discardButton: {
    height: 44,
    alignItems: 'center',
    justifyContent: 'center',
    marginTop: 4,
  },
  discardLabel: {
    fontFamily: fonts.semibold,
    fontSize: 15,
    color: colors.danger,
  },
});
