import { z } from 'zod';

// Mirrors the record_parse tool schema in supabase/functions/parse-entry.
// Everything crossing the Edge Function boundary is validated here before
// touching app state (folder convention in SPEC.md §8).

export const categorySchema = z.enum([
  'workout',
  'water',
  'sleep',
  'mood',
  'meditation',
  'journal',
  'other',
]);

// duration_min and mood_score land in integer/smallint DB columns; round
// rather than reject so a fractional model output degrades gracefully.
const roundedNullable = z
  .number()
  .nullable()
  .transform((v) => (v === null ? null : Math.round(v)));

export const parsedLogSchema = z.object({
  category: categorySchema,
  value: z.number().nullable(),
  unit: z.string().nullable(),
  duration_min: roundedNullable,
  details: z.record(z.string(), z.unknown()).default({}),
  occurred_on: z
    .string()
    .regex(/^\d{4}-\d{2}-\d{2}$/)
    // The regex alone accepts "2026-13-45", and engines ROLL impossible
    // days ("2026-02-31" → Mar 3) rather than failing — so validate by
    // round-trip: a real calendar day survives Date construction unchanged.
    .refine((s) => {
      const [y, m, d] = s.split('-').map(Number);
      const dt = new Date(y, m - 1, d, 12);
      return dt.getFullYear() === y && dt.getMonth() === m - 1 && dt.getDate() === d;
    }),
  // Clamp instead of reject (audit W29): the server's validate() never checks
  // confidence, so a model emitting 1.2 used to pass the server and then fail
  // here — discarding a perfectly good parse the user just spoke.
  confidence: z.number().transform((v) => Math.min(1, Math.max(0, v))),
});

export const parsedEntrySchema = z.object({
  is_loggable: z.boolean(),
  sensitive: z.boolean(),
  logs: z.array(parsedLogSchema),
  mood_score: z
    .number()
    .min(1)
    .max(5)
    .nullable()
    .transform((v) => (v === null ? null : Math.round(v))),
  // The record_parse tool schema declares maxItems 3 but the server never
  // enforces it (audit W29) — clamp rather than fail the whole parse.
  mood_labels: z
    .array(z.string())
    .default([])
    .transform((labels) => labels.slice(0, 3)),
  polished_text: z.string(),
  reflection: z.string().default(''),
});

export const transcribeResponseSchema = z.object({
  ok: z.literal(true),
  transcript: z.string(),
});

export const parseResponseSchema = z.object({
  ok: z.literal(true),
  parsed: parsedEntrySchema,
  model: z.string(),
  latencyMs: z.number(),
});

// The server's graceful-degradation shape (parse-entry returns 502 with the
// raw transcript preserved). SPEC §7: never lose the user's words.
export const parseFallbackSchema = z.object({
  ok: z.literal(false),
  error: z.string().optional(),
  fallback: z.object({ polished_text: z.string() }),
});

export type ParsedLog = z.infer<typeof parsedLogSchema>;
export type ParsedEntry = z.infer<typeof parsedEntrySchema>;

/** A journal-only entry from raw text — the "never block a save" fallback. */
export function journalOnlyEntry(text: string): ParsedEntry {
  return {
    is_loggable: true,
    sensitive: false,
    logs: [],
    mood_score: null,
    mood_labels: [],
    polished_text: text,
    reflection: '',
  };
}
