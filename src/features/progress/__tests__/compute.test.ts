import type { EntryWithLogs } from '@/features/entries/queries';
import { categoryDates, entryDates, lastWeek, streakDays } from '@/features/progress/compute';

// Streaks are the single number the Progress tab exists to deliver (audit
// B17 named this the #2 highest-risk untested unit). "A day counts if it has
// ≥1 confirmed entry"; an empty today doesn't break the streak until
// tomorrow (SPEC §4's welcome-back rule).
//
// The clock is pinned (fake timers) to 2026-09-08 in America/Santiago —
// two days after Chile's midnight spring-forward (2026-09-06 has no 00:00),
// so every literal below exercises real DST terrain instead of deriving
// expectations from the same arithmetic under test (qa gate).

function mkEntry(local_date: string, logs: { category: string; occurred_on: string }[] = []) {
  return { local_date, logs } as unknown as EntryWithLogs;
}

beforeAll(() => {
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 8, 8, 12, 0)); // Sep 8 2026, noon local
});

afterAll(() => {
  jest.useRealTimers();
});

describe('streakDays', () => {
  it('EC-: is 0 with no entries', () => {
    expect(streakDays(undefined)).toBe(0);
    expect(streakDays([])).toBe(0);
  });

  it('EC-: counts consecutive days ending today (literals, not derived)', () => {
    expect(streakDays([mkEntry('2026-09-08')])).toBe(1);
    expect(
      streakDays([mkEntry('2026-09-08'), mkEntry('2026-09-07'), mkEntry('2026-09-06')])
    ).toBe(3);
  });

  it('EC14: walks across the DST spring-forward day without skipping or repeating', () => {
    expect(
      streakDays([
        mkEntry('2026-09-08'),
        mkEntry('2026-09-07'),
        mkEntry('2026-09-06'), // the 23-hour day with no local midnight
        mkEntry('2026-09-05'),
      ])
    ).toBe(4);
  });

  it("EC-: an empty today doesn't break the streak (welcome-back rule)", () => {
    expect(streakDays([mkEntry('2026-09-07'), mkEntry('2026-09-06')])).toBe(2);
  });

  it('EC-: a gap before yesterday ends the streak', () => {
    expect(streakDays([mkEntry('2026-09-06'), mkEntry('2026-09-05')])).toBe(0);
    expect(streakDays([mkEntry('2026-09-08'), mkEntry('2026-09-06')])).toBe(1);
  });

  it('EC-: several entries on one day count once', () => {
    expect(
      streakDays([mkEntry('2026-09-08'), mkEntry('2026-09-08'), mkEntry('2026-09-07')])
    ).toBe(2);
  });
});

describe('entryDates', () => {
  it('EC-: collects unique local dates', () => {
    const set = entryDates([mkEntry('2026-08-20'), mkEntry('2026-08-20'), mkEntry('2026-08-21')]);
    expect(set).toEqual(new Set(['2026-08-20', '2026-08-21']));
  });
});

describe('lastWeek', () => {
  it('EC-: returns 7 DISTINCT ascending days ending today, across the DST day', () => {
    const week = lastWeek();
    // Literal expectation: a DST duplicate/skip would break this exactly.
    expect(week.map((d) => d.date)).toEqual([
      '2026-09-02',
      '2026-09-03',
      '2026-09-04',
      '2026-09-05',
      '2026-09-06',
      '2026-09-07',
      '2026-09-08',
    ]);
    expect(new Set(week.map((d) => d.date)).size).toBe(7);
    expect(week[6].isToday).toBe(true);
    expect(week.slice(0, 6).every((d) => !d.isToday)).toBe(true);
  });
});

describe('categoryDates', () => {
  it('EC-: collects occurred_on dates for one category only', () => {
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
