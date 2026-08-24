// Hand-written row types matching supabase/migrations/0001–0003.
// Known drift (audit W3): Profile lacks `plan` and there is no Reflection
// interface for migration 0002. Replace with `supabase gen types typescript`
// output once the CLI is linked.

export type Category =
  | 'workout'
  | 'water'
  | 'sleep'
  | 'mood'
  | 'meditation'
  | 'journal'
  | 'other';

export interface Profile {
  id: string;
  display_name: string | null;
  timezone: string;
  tracked_categories: Category[];
  keep_audio: boolean;
  created_at: string;
}

export interface Entry {
  id: string;
  user_id: string;
  /** Client-generated idempotency key (0003_reliability.sql); null on rows
   *  saved before the migration. */
  client_id: string | null;
  local_date: string; // YYYY-MM-DD
  raw_transcript: string | null;
  polished_text: string | null;
  mood_score: number | null; // 1–5
  mood_labels: string[];
  source: 'voice' | 'text';
  audio_path: string | null;
  sensitive: boolean;
  model_meta: Record<string, unknown>;
  created_at: string;
  updated_at: string;
}

export interface Log {
  id: string;
  entry_id: string;
  user_id: string;
  category: Category;
  value: number | null;
  unit: string | null;
  duration_min: number | null;
  details: Record<string, unknown>;
  occurred_on: string; // YYYY-MM-DD
  created_at: string;
}
