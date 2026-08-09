import type { ParsedLog } from '@/features/parsing/schema';
import { localDateString } from '@/lib/dates';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type SaveEntryInput = {
  transcript: string;
  polishedText: string;
  moodScore: number | null;
  moodLabels: string[];
  logs: ParsedLog[];
  source: 'voice' | 'text';
  sensitive: boolean;
  modelMeta: Record<string, unknown>;
  capturedAt: number;
  /** Edge case 13: entries confirmed between midnight and 4am can belong to yesterday. */
  logForYesterday?: boolean;
};

function shiftBack(date: string): string {
  const d = new Date(`${date}T12:00:00`);
  d.setDate(d.getDate() - 1);
  return localDateString(d);
}

/** Writes one entries row + N logs rows. Only called after the user confirms
 *  on the Review screen — no silent writes (SPEC.md principle 2). */
export async function saveEntry(input: SaveEntryInput): Promise<string> {
  if (!isSupabaseConfigured) {
    throw new Error('supabase is not configured — see README setup');
  }
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) {
    throw new Error('no session — check your connection and try again');
  }

  const today = localDateString(new Date(input.capturedAt));
  const localDate = input.logForYesterday ? shiftBack(today) : today;

  const { data: entry, error } = await supabase
    .from('entries')
    .insert({
      user_id: session.user.id,
      local_date: localDate,
      raw_transcript: input.transcript,
      polished_text: input.polishedText,
      mood_score: input.moodScore === null ? null : Math.round(input.moodScore),
      mood_labels: input.moodLabels,
      source: input.source,
      sensitive: input.sensitive,
      model_meta: input.modelMeta,
    })
    .select('id')
    .single();
  if (error) throw new Error(error.message);

  if (input.logs.length > 0) {
    const rows = input.logs.map((log) => ({
      entry_id: entry.id,
      user_id: session.user.id,
      category: log.category,
      value: log.value,
      unit: log.unit,
      // integer column — round as the last line of defense
      duration_min: log.duration_min === null ? null : Math.round(log.duration_min),
      details: log.details,
      occurred_on:
        input.logForYesterday && log.occurred_on === today ? localDate : log.occurred_on,
    }));
    const { error: logsError } = await supabase.from('logs').insert(rows);
    if (logsError) {
      // Best-effort compensation; true atomicity (a save_entry RPC in one
      // transaction) is scheduled with Phase 2 reliability work.
      const { error: cleanupError } = await supabase.from('entries').delete().eq('id', entry.id);
      if (cleanupError) {
        throw new Error(
          'save may be incomplete — check your timeline before retrying'
        );
      }
      throw new Error(logsError.message);
    }
  }

  return entry.id;
}
