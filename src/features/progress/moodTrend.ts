import type { EntryWithLogs } from '@/features/entries/queries';
import { localDateString } from '@/lib/dates';

// Mood trend for the Progress tab. A day's mood is the mean of that day's
// scored entries; days without a mood are gaps, never zeros (SPEC: no
// guilt — an unlogged day is not a bad day).

export type MoodPoint = {
  date: string;
  /** 1–5 average, or null when nothing was scored that day. */
  score: number | null;
  isToday: boolean;
};

function shiftDays(date: Date, days: number): Date {
  const d = new Date(date);
  d.setDate(d.getDate() + days);
  return d;
}

export function moodTrend(entries: EntryWithLogs[] | undefined, days = 14): MoodPoint[] {
  const byDate = new Map<string, number[]>();
  for (const entry of entries ?? []) {
    if (entry.mood_score === null) continue;
    const list = byDate.get(entry.local_date) ?? [];
    list.push(entry.mood_score);
    byDate.set(entry.local_date, list);
  }

  const today = new Date();
  const points: MoodPoint[] = [];
  for (let i = days - 1; i >= 0; i--) {
    const date = localDateString(shiftDays(today, -i));
    const scores = byDate.get(date);
    points.push({
      date,
      score: scores ? scores.reduce((sum, n) => sum + n, 0) / scores.length : null,
      isToday: i === 0,
    });
  }
  return points;
}

/** Enough scored days to draw a line worth showing. */
export function hasTrend(points: MoodPoint[]): boolean {
  return points.filter((p) => p.score !== null).length >= 2;
}

/** Monday of the ISO week containing `date`, as YYYY-MM-DD. */
export function weekStartOf(date: Date = new Date()): string {
  const day = date.getDay(); // 0 = Sunday
  const daysSinceMonday = (day + 6) % 7;
  return localDateString(shiftDays(date, -daysSinceMonday));
}

/** Monday of last week — the most recent *complete* week. */
export function lastCompleteWeekStart(date: Date = new Date()): string {
  return weekStartOf(shiftDays(date, -7));
}
