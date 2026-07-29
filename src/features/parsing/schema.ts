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

export const parsedLogSchema = z.object({
  category: categorySchema,
  value: z.number().nullable(),
  unit: z.string().nullable(),
  duration_min: z.number().nullable(),
  details: z.record(z.string(), z.unknown()).default({}),
  occurred_on: z.string().regex(/^\d{4}-\d{2}-\d{2}$/),
  confidence: z.number().min(0).max(1),
});

export const parsedEntrySchema = z.object({
  is_loggable: z.boolean(),
  sensitive: z.boolean(),
  logs: z.array(parsedLogSchema),
  mood_score: z.number().min(1).max(5).nullable(),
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

export type ParsedLog = z.infer<typeof parsedLogSchema>;
export type ParsedEntry = z.infer<typeof parsedEntrySchema>;
