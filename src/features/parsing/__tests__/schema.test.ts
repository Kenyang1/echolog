import {
  journalOnlyEntry,
  parsedEntrySchema,
  parseFallbackSchema,
  parseResponseSchema,
  transcribeResponseSchema,
} from '@/features/parsing/schema';

// Everything crossing the Edge Function boundary is validated here before
// touching app state — audit B17 named this the #3 highest-risk untested
// unit: one strictness drift turns a successful parse into a user-facing
// "unexpected parse response".

const validLog = {
  category: 'workout',
  value: null,
  unit: null,
  duration_min: 30,
  details: { activity: 'run' },
  occurred_on: '2026-08-22',
  confidence: 0.95,
};

const validEntry = {
  is_loggable: true,
  sensitive: false,
  logs: [validLog],
  mood_score: 3,
  mood_labels: ['drained', 'proud'],
  polished_text: 'Got a run in.',
  reflection: 'showed up.',
};

describe('parsedEntrySchema', () => {
  it('accepts a well-formed entry', () => {
    const result = parsedEntrySchema.safeParse(validEntry);
    expect(result.success).toBe(true);
  });

  it('rounds fractional mood and duration instead of rejecting', () => {
    const parsed = parsedEntrySchema.parse({
      ...validEntry,
      mood_score: 3.6,
      logs: [{ ...validLog, duration_min: 29.6 }],
    });
    expect(parsed.mood_score).toBe(4);
    expect(parsed.logs[0].duration_min).toBe(30);
  });

  it('rejects out-of-range mood scores (server clamps; client refuses — W29 contract)', () => {
    expect(parsedEntrySchema.safeParse({ ...validEntry, mood_score: 0 }).success).toBe(false);
    expect(parsedEntrySchema.safeParse({ ...validEntry, mood_score: 6 }).success).toBe(false);
    expect(parsedEntrySchema.safeParse({ ...validEntry, mood_score: null }).success).toBe(true);
  });

  it('defaults missing details, mood_labels, and reflection', () => {
    const { details: _d, ...logWithoutDetails } = validLog;
    const {
      mood_labels: _m,
      reflection: _r,
      ...entryRest
    } = { ...validEntry, logs: [logWithoutDetails] };
    const parsed = parsedEntrySchema.parse(entryRest);
    expect(parsed.logs[0].details).toEqual({});
    expect(parsed.mood_labels).toEqual([]);
    expect(parsed.reflection).toBe('');
  });

  it('rejects malformed dates and unknown categories', () => {
    expect(
      parsedEntrySchema.safeParse({
        ...validEntry,
        logs: [{ ...validLog, occurred_on: 'yesterday' }],
      }).success
    ).toBe(false);
    expect(
      parsedEntrySchema.safeParse({
        ...validEntry,
        logs: [{ ...validLog, category: 'coding' }],
      }).success
    ).toBe(false);
  });

  it('rejects confidence outside 0..1 (documented W29 divergence from the server)', () => {
    expect(
      parsedEntrySchema.safeParse({ ...validEntry, logs: [{ ...validLog, confidence: 1.2 }] })
        .success
    ).toBe(false);
  });
});

describe('response schemas', () => {
  it('transcribe: accepts ok payloads, rejects ok:false', () => {
    expect(transcribeResponseSchema.safeParse({ ok: true, transcript: 'hi' }).success).toBe(true);
    expect(transcribeResponseSchema.safeParse({ ok: false, transcript: 'hi' }).success).toBe(false);
  });

  it('parse: requires model and latency alongside the entry', () => {
    expect(
      parseResponseSchema.safeParse({
        ok: true,
        parsed: validEntry,
        model: 'claude-haiku-4-5',
        latencyMs: 1200,
      }).success
    ).toBe(true);
    expect(parseResponseSchema.safeParse({ ok: true, parsed: validEntry }).success).toBe(false);
  });

  it('fallback: the 502 degrade shape keeps the words', () => {
    const result = parseFallbackSchema.safeParse({
      ok: false,
      error: 'model unavailable',
      fallback: { polished_text: 'the raw words' },
    });
    expect(result.success).toBe(true);
  });
});

describe('journalOnlyEntry', () => {
  it('wraps raw text with no logs, no mood, no reflection', () => {
    const entry = journalOnlyEntry('just the words');
    expect(entry.polished_text).toBe('just the words');
    expect(entry.logs).toEqual([]);
    expect(entry.mood_score).toBeNull();
    expect(entry.reflection).toBe('');
    expect(entry.sensitive).toBe(false);
    // …and it satisfies the schema it feeds back into.
    expect(parsedEntrySchema.safeParse(entry).success).toBe(true);
  });
});
