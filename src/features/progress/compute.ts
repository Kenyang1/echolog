import type { EntryWithLogs } from '@/features/entries/queries';
import { localDateString } from '@/lib/dates';
import { languageTag } from '@/locales/i18n';
import type { Category } from '@/types/db';

// Streak framing per SPEC §4: "days of showing up". A day counts if it has
// ≥1 confirmed entry. No guilt: an empty today doesn't break the streak
// until tomorrow (streak may end on yesterday).

function shiftDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function entryDates(entries: EntryWithLogs[] | undefined): Set<string> {
  return new Set((entries ?? []).map((e) => e.local_date));
}

export function streakDays(entries: EntryWithLogs[] | undefined): number {
  const dates = entryDates(entries);
  if (dates.size === 0) return 0;
  const today = new Date();
  // Start from today if logged, else from yesterday (welcome-back rule).
  let cursor = dates.has(localDateString(today)) ? today : shiftDays(today, -1);
  let streak = 0;
  while (dates.has(localDateString(cursor))) {
    streak += 1;
    cursor = shiftDays(cursor, -1);
  }
  return streak;
}

export type WeekDay = { date: string; letter: string; isToday: boolean };

/** The last 7 days, oldest first, ending today. */
export function lastWeek(): WeekDay[] {
  const days: WeekDay[] = [];
  const today = new Date();
  for (let i = 6; i >= 0; i--) {
    const d = shiftDays(today, -i);
    days.push({
      date: localDateString(d),
      letter: d.toLocaleDateString(languageTag, { weekday: 'narrow' }).toLowerCase(),
      isToday: i === 0,
    });
  }
  return days;
}

/** Dates (YYYY-MM-DD) that have at least one log of the category. */
export function categoryDates(
  entries: EntryWithLogs[] | undefined,
  category: Category
): Set<string> {
  const dates = new Set<string>();
  for (const entry of entries ?? []) {
    for (const log of entry.logs) {
      if (log.category === category) dates.add(log.occurred_on);
    }
  }
  return dates;
}
