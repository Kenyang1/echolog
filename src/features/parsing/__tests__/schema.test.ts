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
  it('EC-: accepts a well-formed entry', () => {
    const result = parsedEntrySchema.safeParse(validEntry);
    expect(result.success).toBe(true);
  });

  it('EC-: rounds fractional mood and duration instead of rejecting', () => {
    const parsed = parsedEntrySchema.parse({
      ...validEntry,
      mood_score: 3.6,
      logs: [{ ...validLog, duration_min: 29.6 }],
    });
    expect(parsed.mood_score).toBe(4);
    expect(parsed.logs[0].duration_min).toBe(30);
  });

  it('EC-: rejects out-of-range mood scores (server clamps; client refuses — W29 contract)', () => {
    expect(parsedEntrySchema.safeParse({ ...validEntry, mood_score: 0 }).success).toBe(false);
    expect(parsedEntrySchema.safeParse({ ...validEntry, mood_score: 6 }).success).toBe(false);
    expect(parsedEntrySchema.safeParse({ ...validEntry, mood_score: null }).success).toBe(true);
  });

  it('EC-: defaults missing details, mood_labels, and reflection', () => {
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

  it('EC-: rejects malformed and impossible dates and unknown categories', () => {
    expect(
      parsedEntrySchema.safeParse({
        ...validEntry,
        logs: [{ ...validLog, occurred_on: 'yesterday' }],
      }).success
    ).toBe(false);
    // Regex-shaped but not a real calendar day (qa gate).
    expect(
      parsedEntrySchema.safeParse({
        ...validEntry,
        logs: [{ ...validLog, occurred_on: '2026-13-45' }],
      }).success
    ).toBe(false);
    expect(
      parsedEntrySchema.safeParse({
        ...validEntry,
        logs: [{ ...validLog, occurred_on: '2026-02-31' }],
      }).success
    ).toBe(false);
    expect(
      parsedEntrySchema.safeParse({
        ...validEntry,
        logs: [{ ...validLog, category: 'coding' }],
      }).success
    ).toBe(false);
  });

  it('EC-: clamps confidence into 0..1 instead of discarding a good parse (audit W29)', () => {
    const over = parsedEntrySchema.parse({
      ...validEntry,
      logs: [{ ...validLog, confidence: 1.2 }],
    });
    expect(over.logs[0].confidence).toBe(1);
    const under = parsedEntrySchema.parse({
      ...validEntry,
      logs: [{ ...validLog, confidence: -0.5 }],
    });
    expect(under.logs[0].confidence).toBe(0);
  });

  it('EC-: clamps mood_labels to the contract maximum of 3 (audit W29)', () => {
    const parsed = parsedEntrySchema.parse({
      ...validEntry,
      mood_labels: ['a', 'b', 'c', 'd', 'e'],
    });
    expect(parsed.mood_labels).toEqual(['a', 'b', 'c']);
  });

  it('accepts a sensitive entry and preserves its flag (SPEC §9.8 / EC16)', () => {
    const parsed = parsedEntrySchema.parse({
      ...validEntry,
      sensitive: true,
      mood_score: 1,
      mood_labels: ['heavy'],
      reflection: '', // prompt rule 9: empty when sensitive
    });
    expect(parsed.sensitive).toBe(true);
    expect(parsed.reflection).toBe('');
  });

  it('EC5 schema-side fixture only — parser correction behavior is NOT asserted here', () => {
    // "drank 3 glasses — actually 4" → the model must emit 4 (prompt rule 3).
    // The live model isn't jest-reachable; this pins the schema side of the
    // golden fixture so the expected shape is executable (qa gate).
    const parsed = parsedEntrySchema.parse({
      ...validEntry,
      logs: [{ ...validLog, category: 'water', value: 4, unit: 'glasses', duration_min: null }],
    });
    expect(parsed.logs[0].value).toBe(4);
  });

  it('EC6 schema-side fixture only — parser date resolution is NOT asserted here', () => {
    // "yesterday's workout" with local context 2026-08-23 → occurred_on
    // 2026-08-22 (prompt rule 2). Same caveat as EC5: schema side only.
    const parsed = parsedEntrySchema.parse({
      ...validEntry,
      logs: [{ ...validLog, occurred_on: '2026-08-22' }],
    });
    expect(parsed.logs[0].occurred_on).toBe('2026-08-22');
  });

  it('accepts a non-log capture: is_loggable false, zero logs (EC7)', () => {
    const parsed = parsedEntrySchema.parse({
      ...validEntry,
      is_loggable: false,
      logs: [],
      mood_score: null,
      polished_text: 'milk, eggs, the brown bread she likes',
    });
    expect(parsed.is_loggable).toBe(false);
    expect(parsed.logs).toEqual([]);
  });
});

describe('response schemas', () => {
  it('EC-: transcribe: accepts ok payloads, rejects ok:false', () => {
    expect(transcribeResponseSchema.safeParse({ ok: true, transcript: 'hi' }).success).toBe(true);
    expect(transcribeResponseSchema.safeParse({ ok: false, transcript: 'hi' }).success).toBe(false);
  });

  it('EC-: parse: requires model and latency alongside the entry', () => {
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

  it('EC-: fallback: the 502 degrade shape keeps the words', () => {
    const result = parseFallbackSchema.safeParse({
      ok: false,
      error: 'model unavailable',
      fallback: { polished_text: 'the raw words' },
    });
    expect(result.success).toBe(true);
  });
});

describe('journalOnlyEntry', () => {
  it('EC-: wraps raw text with no logs, no mood, no reflection', () => {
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
