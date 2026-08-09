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
  occurred_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  confidence: z.number().min(0).max(1),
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
  mood_labels: z.array(z.string()).default([]),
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
