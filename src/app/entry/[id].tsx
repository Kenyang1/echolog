import { Ionicons } from '@expo/vector-icons';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import {
  ActivityIndicator,
  Alert,
  KeyboardAvoidingView,
  Platform,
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
import { colors, controls, fonts, moodRamp, radii, spacing, type } from '@/theme/tokens';
import type { Log } from '@/types/db';

// Day 5: full journal (editable), logs, mood, delete. Log-row editing after
// save is Phase 2 polish — the Review screen is where logs get shaped.

function detailEyebrow(localDate: string, createdAt: string): string {
  const d = new Date(`${localDate}T12:00:00`);
  const date = d
    .toLocaleDateString('en-US', { weekday: 'long', month: 'long', day: 'numeric' })
    .toUpperCase()
    .replace(',', ' ·');
  const time = new Date(createdAt)
    .toLocaleTimeString('en-US', { hour: 'numeric', minute: '2-digit' })
    .toUpperCase();
  return `${date} · ${time}`;
}

function logSummary(log: Log): string {
  const parts: string[] = [];
  const activity = log.details?.activity;
  if (typeof activity === 'string') parts.push(activity);
  if (log.value !== null) parts.push(log.unit ? `${log.value} ${log.unit}` : String(log.value));
  if (log.duration_min !== null) parts.push(`${log.duration_min} min`);
  return parts.length > 0 ? parts.join(' · ') : 'logged';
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

  if (!entry) {
    return (
      <Screen>
        {isPending ? (
          <View style={styles.centerFill}>
            <ActivityIndicator color={colors.violet} />
          </View>
        ) : (
          <EmptyState title="entry not found" hint="it may have been deleted." />
        )}
      </Screen>
    );
  }

  const confirmDelete = () => {
    Alert.alert('delete this entry?', 'its logs go with it. this cannot be undone.', [
      { text: 'keep it', style: 'cancel' },
      {
        text: 'delete',
        style: 'destructive',
        onPress: () =>
          deleteEntry.mutate(entry.id, {
            onSuccess: () => router.back(),
            onError: (e) => Alert.alert("couldn't delete", e.message),
          }),
      },
    ]);
  };

  const saveJournal = () => {
    updateJournal.mutate(
      { id: entry.id, polishedText: journalText.trim() },
      {
        onSuccess: () => setJournal(null),
        onError: (e) => Alert.alert("couldn't save", e.message),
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
              <Text style={styles.deleteLabel}>delete</Text>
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

          <TextInput
            style={styles.journal}
            value={journalText}
            onChangeText={setJournal}
            multiline
            scrollEnabled={false}
            placeholder="write something…"
            placeholderTextColor={colors.inkSoft}
          />

          {dirty ? (
            <Pressable
              style={({ pressed }) => [styles.saveButton, pressed && styles.saveButtonPressed]}
              onPress={saveJournal}
              disabled={updateJournal.isPending}
            >
              <Text style={styles.saveLabel}>
                {updateJournal.isPending ? 'saving…' : 'save changes'}
              </Text>
            </Pressable>
          ) : null}

          {entry.logs.length > 0 ? (
            <>
              <Text style={styles.sectionLabel}>logged</Text>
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
