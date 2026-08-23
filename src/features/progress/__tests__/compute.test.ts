import type { EntryWithLogs } from '@/features/entries/queries';
import { categoryDates, entryDates, lastWeek, streakDays } from '@/features/progress/compute';
import { localDateString } from '@/lib/dates';

// Streaks are the single number the Progress tab exists to deliver (audit
// B17 named this the #2 highest-risk untested unit). "A day counts if it has
// ≥1 confirmed entry"; an empty today doesn't break the streak until
// tomorrow (SPEC §4's welcome-back rule).

function mkEntry(local_date: string, logs: { category: string; occurred_on: string }[] = []) {
  return { local_date, logs } as unknown as EntryWithLogs;
}

function daysAgo(n: number): string {
  const d = new Date();
  d.setDate(d.getDate() - n);
  return localDateString(d);
}

describe('streakDays', () => {
  it('is 0 with no entries', () => {
    expect(streakDays(undefined)).toBe(0);
    expect(streakDays([])).toBe(0);
  });

  it('counts consecutive days ending today', () => {
    expect(streakDays([mkEntry(daysAgo(0))])).toBe(1);
    expect(streakDays([mkEntry(daysAgo(0)), mkEntry(daysAgo(1)), mkEntry(daysAgo(2))])).toBe(3);
  });

  it("an empty today doesn't break the streak (welcome-back rule)", () => {
    expect(streakDays([mkEntry(daysAgo(1)), mkEntry(daysAgo(2))])).toBe(2);
  });

  it('a gap before yesterday ends the streak', () => {
    expect(streakDays([mkEntry(daysAgo(2)), mkEntry(daysAgo(3))])).toBe(0);
    expect(streakDays([mkEntry(daysAgo(0)), mkEntry(daysAgo(2))])).toBe(1);
  });

  it('several entries on one day count once', () => {
    expect(streakDays([mkEntry(daysAgo(0)), mkEntry(daysAgo(0)), mkEntry(daysAgo(1))])).toBe(2);
  });
});

describe('entryDates', () => {
  it('collects unique local dates', () => {
    const set = entryDates([mkEntry('2026-08-20'), mkEntry('2026-08-20'), mkEntry('2026-08-21')]);
    expect(set).toEqual(new Set(['2026-08-20', '2026-08-21']));
  });
});

describe('lastWeek', () => {
  it('returns 7 ascending days ending today', () => {
    const week = lastWeek();
    expect(week).toHaveLength(7);
    expect(week[6].date).toBe(localDateString());
    expect(week[6].isToday).toBe(true);
    expect(week.slice(0, 6).every((d) => !d.isToday)).toBe(true);
    const sorted = [...week.map((d) => d.date)].sort();
    expect(week.map((d) => d.date)).toEqual(sorted);
  });
});

describe('categoryDates', () => {
  it('collects occurred_on dates for one category only', () => {
    const entries = [
      mkEntry('2026-08-22', [
        { category: 'workout', occurred_on: '2026-08-22' },
        { category: 'water', occurred_on: '2026-08-22' },
      ]),
      mkEntry('2026-08-21', [{ category: 'workout', occurred_on: '2026-08-20' }]),
    ];
    expect(categoryDates(entries, 'workout')).toEqual(new Set(['2026-08-22', '2026-08-20']));
    expect(categoryDates(entries, 'sleep')).toEqual(new Set());
  });
});
