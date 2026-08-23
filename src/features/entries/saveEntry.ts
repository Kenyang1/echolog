import type { ParsedLog } from '@/features/parsing/schema';
import { localDateString, localDateStringInZone, shiftBackOneDay } from '@/lib/dates';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { t } from '@/locales/i18n';

export type SaveEntryInput = {
  /** Idempotency key, stable per capture (audit B6): a retried save — lost
   *  response, resurrected outbox item, double tap — can never write twice. */
  clientId: string;
  transcript: string;
  polishedText: string;
  moodScore: number | null;
  moodLabels: string[];
  logs: ParsedLog[];
  source: 'voice' | 'text';
  sensitive: boolean;
  modelMeta: Record<string, unknown>;
  capturedAt: number;
  /** IANA zone the words were captured in (audit W22) — an outbox item
   *  recorded in Tokyo and saved after landing in LA still files under its
   *  Tokyo day. Undefined → device zone. */
  timezone?: string;
  /** Edge case 13: entries confirmed between midnight and 4am can belong to yesterday. */
  logForYesterday?: boolean;
};

/** Pure payload construction for the save_entry RPC — exported so the date
 *  arithmetic (edge cases 13/14) is unit-testable without a network. */
export function buildSaveEntryArgs(input: SaveEntryInput): {
  p_entry: Record<string, unknown>;
  p_logs: Record<string, unknown>[];
} {
  const today = input.timezone
    ? localDateStringInZone(input.capturedAt, input.timezone)
    : localDateString(new Date(input.capturedAt));
  const localDate = input.logForYesterday ? shiftBackOneDay(today) : today;
  return {
    p_entry: {
      client_id: input.clientId,
      local_date: localDate,
      raw_transcript: input.transcript,
      polished_text: input.polishedText,
      mood_score: input.moodScore === null ? null : Math.round(input.moodScore),
      mood_labels: input.moodLabels,
      source: input.source,
      sensitive: input.sensitive,
      model_meta: input.modelMeta,
    },
    p_logs: input.logs.map((log) => ({
      category: log.category,
      value: log.value,
      unit: log.unit,
      // integer column — round as the last line of defense
      duration_min: log.duration_min === null ? null : Math.round(log.duration_min),
      details: log.details,
      occurred_on:
        input.logForYesterday && log.occurred_on === today ? localDate : log.occurred_on,
    })),
  };
}

/** Writes one entries row + N logs rows in a single transaction via the
 *  save_entry RPC (0003_reliability.sql) — atomic, idempotent on clientId,
 *  with user identity resolved server-side from the JWT. Only called after
 *  the user confirms on the Review screen — no silent writes (SPEC.md
 *  principle 2). */
export async function saveEntry(input: SaveEntryInput): Promise<string> {
  if (!isSupabaseConfigured) {
    throw new Error(t('errors.supabaseNotConfigured'));
  }
  const {
    data: { session },
  } = await supabase.auth.getSession();
  if (!session) {
    throw new Error(t('errors.noSession'));
  }

  const { data, error } = await supabase.rpc('save_entry', buildSaveEntryArgs(input));
  if (error) throw new Error(error.message);
  if (typeof data !== 'string' || data.length === 0) {
    throw new Error(t('errors.incompleteSave'));
  }
  return data;
}
