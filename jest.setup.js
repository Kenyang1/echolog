// Pin the test timezone (qa-test-writer gate): under CI's default UTC, every
// "local calendar day, not UTC" assertion is vacuous — a toISOString-based
// implementation produces identical output. America/Santiago is west of UTC
// (so UTC-day bugs surface) and its DST transitions happen at MIDNIGHT (24:00
// / 25:00-hour days), the exact class the noon-anchored date math defends
// against. dates.test.ts carries a canary that fails if this pin breaks.
process.env.TZ = 'America/Santiago';
