import { Ionicons } from '@expo/vector-icons';
import { ScrollView, StyleSheet, Text, useWindowDimensions, View } from 'react-native';

import { Card } from '@/components/ui/Card';
import { EmptyState } from '@/components/ui/EmptyState';
import { Screen } from '@/components/ui/Screen';
import { useAuth } from '@/features/auth/AuthProvider';
import { CATEGORY_META } from '@/features/entries/categoryMeta';
import { useEntries } from '@/features/entries/queries';
import {
  categoryDates,
  entryDates,
  lastWeek,
  streakDays,
} from '@/features/progress/compute';
import { MoodTrendChart } from '@/features/progress/MoodTrendChart';
import { hasTrend, moodTrend } from '@/features/progress/moodTrend';
import { ReflectionCard } from '@/features/progress/ReflectionCard';
import { t } from '@/locales/i18n';
import { colors, controls, fonts, spacing, type } from '@/theme/tokens';
import type { Category } from '@/types/db';

// Artboard 06 — streak card with the one hand-written caption, "this week"
// dot row, and a per-category 7-day dot grid. Mood trend line is Phase 2.

const GRID_CATEGORIES: Category[] = ['workout', 'water', 'sleep', 'meditation', 'mood'];

export default function ProgressScreen() {
  const auth = useAuth();
  const { data: entries } = useEntries();
  const { width } = useWindowDimensions();

  const week = lastWeek();
  const streak = streakDays(entries);
  const daysWithEntries = entryDates(entries);
  const trend = moodTrend(entries);
  // Screen gutters (20 each) + card padding (16 each).
  const chartWidth = Math.max(0, width - spacing.gutter * 2 - spacing.md * 2);

  if (auth.status === 'unconfigured' || auth.status === 'error') {
    return (
      <Screen style={styles.root}>
        <View style={styles.header}>
          <Text style={type.display2}>{t('progress.title')}</Text>
        </View>
        <EmptyState
          title={t('progress.notConnected.title')}
          hint={t('progress.notConnected.hint')}
        />
      </Screen>
    );
  }

  return (
    <Screen style={styles.root}>
      <View style={styles.header}>
        <Text style={type.display2}>{t('progress.title')}</Text>
      </View>

      <ScrollView
        showsVerticalScrollIndicator={false}
        contentContainerStyle={styles.scrollContent}
      >
      <Card style={styles.streakCard}>
        <Text style={styles.streakNumber}>{streak}</Text>
        <Text style={type.hand}>
          {t(streak === 1 ? 'progress.oneDay' : 'progress.manyDays')}
        </Text>
        <Text style={styles.hint}>
          {t(streak === 0 ? 'progress.startHint' : 'progress.buildingHint')}
        </Text>
      </Card>

      <Text style={styles.sectionLabel}>{t('progress.thisWeek')}</Text>
      <Card style={styles.weekCard}>
        <View style={styles.dotRow}>
          {week.map((day) => (
            <View key={day.date} style={styles.dotColumn}>
              <View
                style={[
                  styles.dayDot,
                  daysWithEntries.has(day.date) && styles.dayDotFilled,
                  day.isToday && styles.dotToday,
                ]}
              />
              <Text style={styles.dayLetter}>{day.letter}</Text>
            </View>
          ))}
        </View>
      </Card>

      <Text style={styles.sectionLabel}>{t('progress.byHabit')}</Text>
      <Card style={styles.gridCard}>
        {GRID_CATEGORIES.map((category, index) => {
          const dates = categoryDates(entries, category);
          return (
            <View
              key={category}
              style={[styles.gridRow, index > 0 && styles.gridRowBorder]}
            >
              <View style={styles.gridLabel}>
                <Ionicons
                  name={CATEGORY_META[category].icon}
                  size={14}
                  color={colors.inkSoft}
                />
                <Text style={styles.gridLabelText}>{CATEGORY_META[category].label}</Text>
              </View>
              <View style={styles.gridDots}>
                {week.map((day) => (
                  <View
                    key={day.date}
                    style={[styles.habitDot, dates.has(day.date) && styles.habitDotFilled]}
                  />
                ))}
              </View>
            </View>
          );
        })}
      </Card>

      {hasTrend(trend) ? (
        <>
          <Text style={styles.sectionLabel}>{t('progress.moodTrend.title')}</Text>
          <Card>
            <MoodTrendChart points={trend} width={chartWidth} />
          </Card>
        </>
      ) : null}

      <Text style={styles.sectionLabel}>{t('progress.reflection.section')}</Text>
      <ReflectionCard />
      </ScrollView>
    </Screen>
  );
}

const styles = StyleSheet.create({
  root: {
    paddingBottom: 0,
  },
  scrollContent: {
    paddingBottom: controls.tabBarClearance,
  },
  header: {
    marginTop: spacing.md,
    marginBottom: spacing.md,
  },
  streakCard: {
    alignItems: 'center',
    gap: spacing.xs,
    paddingVertical: spacing.xl,
  },
  streakNumber: {
    fontFamily: fonts.display,
    fontSize: 56,
    lineHeight: 62,
    color: colors.ink,
  },
  hint: {
    fontFamily: fonts.regular,
    fontSize: 13,
    color: colors.inkSoft,
  },
  sectionLabel: {
    marginTop: spacing.stackLoose,
    marginBottom: spacing.sm,
    fontFamily: fonts.semibold,
    fontSize: 13,
    color: colors.inkSoft,
  },
  weekCard: {
    paddingVertical: spacing.md,
  },
  dotRow: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.sm,
  },
  dotColumn: {
    alignItems: 'center',
    gap: 6,
  },
  dayDot: {
    width: 14,
    height: 14,
    borderRadius: 7,
    backgroundColor: colors.wash,
  },
  dayDotFilled: {
    backgroundColor: colors.violet,
  },
  dotToday: {
    borderWidth: 1.5,
    borderColor: colors.violet,
  },
  dayLetter: {
    fontFamily: fonts.medium,
    fontSize: 11,
    color: colors.inkSoft,
  },
  gridCard: {
    paddingVertical: spacing.xs,
  },
  gridRow: {
    flexDirection: 'row',
    alignItems: 'center',
    justifyContent: 'space-between',
    paddingVertical: spacing.md - 2,
  },
  gridRowBorder: {
    borderTopWidth: 1,
    borderTopColor: colors.line,
  },
  gridLabel: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    width: 110,
  },
  gridLabelText: {
    fontFamily: fonts.medium,
    fontSize: 13,
    color: colors.inkSoft,
  },
  gridDots: {
    flex: 1,
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingLeft: spacing.md,
  },
  habitDot: {
    width: 10,
    height: 10,
    borderRadius: 5,
    backgroundColor: colors.wash,
  },
  habitDotFilled: {
    backgroundColor: colors.violet,
  },
});
