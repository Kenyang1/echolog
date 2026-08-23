import {
  isLateNight,
  localDateString,
  localDateStringInZone,
  shiftBackOneDay,
} from '@/lib/dates';

// SPEC.md §10 edge cases 13/14 — the two most subtle date rules in the app
// (audit W28 moved them here so they could be tested once, centrally).

describe('localDateString', () => {
  it('formats a local date as YYYY-MM-DD with zero padding', () => {
    expect(localDateString(new Date(2026, 0, 5))).toBe('2026-01-05');
    expect(localDateString(new Date(2026, 11, 31))).toBe('2026-12-31');
  });

  it('uses the local calendar day, not UTC (edge case 13 bug class)', () => {
    // 23:30 local on Aug 22 — toISOString() could roll this into Aug 23
    // in west-of-UTC zones; localDateString must not.
    expect(localDateString(new Date(2026, 7, 22, 23, 30))).toBe('2026-08-22');
    // 00:30 local stays on the local day too.
    expect(localDateString(new Date(2026, 7, 22, 0, 30))).toBe('2026-08-22');
  });
});

describe('shiftBackOneDay', () => {
  it('steps back one calendar day', () => {
    expect(shiftBackOneDay('2026-08-23')).toBe('2026-08-22');
  });

  it('crosses month and year boundaries', () => {
    expect(shiftBackOneDay('2026-08-01')).toBe('2026-07-31');
    expect(shiftBackOneDay('2026-01-01')).toBe('2025-12-31');
  });

  it('handles leap days', () => {
    expect(shiftBackOneDay('2024-03-01')).toBe('2024-02-29');
    expect(shiftBackOneDay('2023-03-01')).toBe('2023-02-28');
  });

  it('is DST-safe on spring-forward and fall-back days (edge case 14)', () => {
    // Anchored at noon, so a 23-hour or 25-hour day cannot skip or repeat.
    expect(shiftBackOneDay('2026-03-09')).toBe('2026-03-08'); // US spring forward 2026-03-08
    expect(shiftBackOneDay('2026-11-02')).toBe('2026-11-01'); // US fall back 2026-11-01
  });
});

describe('isLateNight', () => {
  it('is true from midnight up to 3:59 local (edge case 13)', () => {
    expect(isLateNight(new Date(2026, 7, 23, 0, 0).getTime())).toBe(true);
    expect(isLateNight(new Date(2026, 7, 23, 3, 59).getTime())).toBe(true);
  });

  it('is false from 4:00 local onward', () => {
    expect(isLateNight(new Date(2026, 7, 23, 4, 0).getTime())).toBe(false);
    expect(isLateNight(new Date(2026, 7, 23, 12, 0).getTime())).toBe(false);
    expect(isLateNight(new Date(2026, 7, 23, 23, 59).getTime())).toBe(false);
  });
});

describe('localDateStringInZone', () => {
  // 2026-08-22T23:30:00Z — a moment that lands on different calendar days
  // in Tokyo (already Aug 23) and Los Angeles (still Aug 22). Audit W22:
  // a note recorded in Tokyo and drained in LA files under its Tokyo day.
  const instant = Date.UTC(2026, 7, 22, 23, 30);

  it('resolves the day in the stored zone, not the device zone', () => {
    expect(localDateStringInZone(instant, 'Asia/Tokyo')).toBe('2026-08-23');
    expect(localDateStringInZone(instant, 'America/Los_Angeles')).toBe('2026-08-22');
    expect(localDateStringInZone(instant, 'UTC')).toBe('2026-08-22');
  });

  it('falls back to a valid device-zone date on an unknown zone', () => {
    expect(localDateStringInZone(instant, 'Not/AZone')).toMatch(/^\d{4}-\d{2}-\d{2}$/);
  });
});
