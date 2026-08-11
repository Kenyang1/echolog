import { Ionicons } from '@expo/vector-icons';
import { router } from 'expo-router';
import { useMemo } from 'react';
import {
  ActivityIndicator,
  Pressable,
  RefreshControl,
  SectionList,
  StyleSheet,
  Text,
  View,
} from 'react-native';

import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/features/auth/AuthProvider';
import { CATEGORY_META } from '@/features/entries/categoryMeta';
import { useEntries, type EntryWithLogs } from '@/features/entries/queries';
import { localDateString } from '@/lib/dates';
import { languageTag, t } from '@/locales/i18n';
import { colors, controls, fonts, moodRamp, radii, shadows, spacing, type } from '@/theme/tokens';
import type { Log } from '@/types/db';

function sectionTitle(localDate: string): string {
  const today = localDateString();
  const yesterday = localDateString(new Date(Date.now() - 86_400_000));
  if (localDate === today) return t('dates.today');
  if (localDate === yesterday) return t('dates.yesterday');
  const d = new Date(`${localDate}T12:00:00`);
  const weekday = d.toLocaleDateString(languageTag, { weekday: 'long' });
  const month = d.toLocaleDateString(languageTag, { month: 'long' });
  return t('formats.sectionDate', { weekday, month, day: d.getDate() }).toUpperCase();
}

function entryTime(createdAt: string): string {
  return new Date(createdAt).toLocaleTimeString(languageTag, {
    hour: 'numeric',
    minute: '2-digit',
  });
}

function logChip(log: Log): string {
  const activity = log.details?.activity;
  const name = typeof activity === 'string' ? activity : CATEGORY_META[log.category].label;
  if (log.value !== null) {
    return log.unit
      ? t('formats.namedValueWithUnit', { name, value: log.value, unit: log.unit })
      : t('formats.namedValue', { name, value: log.value });
  }
  if (log.duration_min !== null) {
    return t('formats.namedMinutes', { name, minutes: log.duration_min });
  }
  return name;
}

function EntryCard({ entry }: { entry: EntryWithLogs }) {
  return (
    <Pressable
      style={({ pressed }) => [styles.card, pressed && styles.cardPressed]}
      onPress={() => router.push(`/entry/${entry.id}`)}
    >
      <View style={styles.cardTop}>
        <Text style={styles.time}>{entryTime(entry.created_at)}</Text>
        {entry.mood_score !== null ? (
          <View
            style={[styles.moodDot, { backgroundColor: moodRamp[entry.mood_score - 1] }]}
          />
        ) : null}
      </View>
      {entry.polished_text ? (
        <Text style={styles.journal} numberOfLines={3}>
          {entry.polished_text}
        </Text>
      ) : null}
      {entry.logs.length > 0 ? (
        <View style={styles.chipRow}>
          {entry.logs.map((log) => (
            <View key={log.id} style={styles.chip}>
              <Ionicons
                name={CATEGORY_META[log.category].icon}
                size={12}
                color={colors.inkSoft}
              />
              <Text style={styles.chipLabel}>{logChip(log)}</Text>
            </View>
          ))}
        </View>
      ) : null}
    </Pressable>
  );
}

export default function TimelineScreen() {
  const auth = useAuth();
  const { data, isPending, isError, refetch, isRefetching } = useEntries();
  const waitingOnConfig = auth.status === 'unconfigured' || auth.status === 'error';

  const sections = useMemo(() => {
    const byDate = new Map<string, EntryWithLogs[]>();
    for (const entry of data ?? []) {
      const list = byDate.get(entry.local_date) ?? [];
      list.push(entry);
      byDate.set(entry.local_date, list);
    }
    return Array.from(byDate.entries()).map(([localDate, entries]) => ({
      title: sectionTitle(localDate),
      data: entries,
    }));
  }, [data]);

  return (
    <Screen style={styles.root}>
      <View style={styles.header}>
        <Text style={type.display2}>{t('timeline.title')}</Text>
      </View>

      {waitingOnConfig ? (
        <EmptyState
          title={t('timeline.notConnected.title')}
          hint={t('timeline.notConnected.hint')}
        />
      ) : isPending ? (
        <View style={styles.center}>
          <ActivityIndicator color={colors.violet} />
        </View>
      ) : isError ? (
        <EmptyState
          title={t('timeline.loadError.title')}
          hint={t('timeline.loadError.hint')}
        />
      ) : sections.length === 0 ? (
        <EmptyState
          title={t('timeline.empty.title')}
          hint={t('timeline.empty.hint')}
        />
      ) : (
        <SectionList
          sections={sections}
          keyExtractor={(item) => item.id}
          renderItem={({ item }) => <EntryCard entry={item} />}
          renderSectionHeader={({ section }) => (
            <Text style={styles.sectionHeader}>{section.title}</Text>
          )}
          showsVerticalScrollIndicator={false}
          contentContainerStyle={styles.listContent}
          stickySectionHeadersEnabled={false}
          refreshControl={
            <RefreshControl
              refreshing={isRefetching}
              onRefresh={refetch}
              tintColor={colors.violet}
            />
          }
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingBottom: 0,
  },
  header: {
    marginTop: spacing.md,
    marginBottom: spacing.sm,
  },
  center: {
    flex: 1,
    alignItems: 'center',
    justifyContent: 'center',
  },
  listContent: {
    paddingBottom: controls.tabBarClearance,
  },
  sectionHeader: {
    ...type.eyebrow,
    marginTop: spacing.lg,
    marginBottom: spacing.sm,
  },
  card: {
    backgroundColor: colors.card,
    borderColor: colors.line,
    borderWidth: 1,
    borderRadius: radii.card,
    padding: spacing.md,
    marginBottom: spacing.stack - 4,
    gap: spacing.sm,
    ...shadows.card,
  },
  cardPressed: {
    opacity: 0.85,
  },
  cardTop: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
  },
  time: {
    fontFamily: fonts.semibold,
    fontSize: 12,
    color: colors.inkSoft,
  },
  moodDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
  },
  journal: {
    fontFamily: fonts.regular,
    fontSize: 15,
    lineHeight: 22,
    color: colors.ink,
  },
  chipRow: {
    flexDirection: 'row',
    flexWrap: 'wrap',
    gap: spacing.sm,
  },
  chip: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 5,
    height: 28,
    paddingHorizontal: 10,
    borderRadius: radii.pill,
    backgroundColor: colors.wash,
  },
  chipLabel: {
    fontFamily: fonts.medium,
    fontSize: 12,
    color: colors.inkSoft,
  },
});
