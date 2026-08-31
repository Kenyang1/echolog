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
  /** Machine-initiated saves only (outbox drain): the identity these words
   *  belong to. The save_entry RPC refuses if the arriving session is anyone
   *  else — a sign-out racing the drain must never write into the next
   *  account (re-verify gate). */
  expectedUserId?: string;
  /** Client-side only — NEVER serialized into the RPC payload. A kept take
   *  (audit B2) that uploads after the save succeeds; see retainAudio. */
  audioUri?: string;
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
      ...(input.expectedUserId ? { expected_user_id: input.expectedUserId } : {}),
      local_date: localDate,
      raw_transcript: input.transcript,
      polished_text: input.polishedText,
      mood_score: input.moodScore === null ? null : Math.round(input.moodScore),
      mood_labels: input.moodLabels,
      source: input.source,
      sensitive: input.sensitive,
      // Never persist AI commentary on a crisis entry (SPEC §9.8, audit W30).
      // Enforced here — the pure, tested layer — as well as at the Review
      // call site, so no future caller can forget it.
      model_meta: input.sensitive
        ? { ...input.modelMeta, reflection: '' }
        : input.modelMeta,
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

export type SaveEntryResult = {
  id: string;
  /** False when the idempotency key matched an existing row — the save was a
   *  dedupe, nothing new (including edits) was written. The UI says "already
   *  saved" instead of celebrating (reliability gate). */
  inserted: boolean;
  /** The identity this entry was saved under — the owner assertion for any
   *  follow-up write (audio retention) that runs after the save commits. */
  userId: string;
};

/** Writes one entries row + N logs rows in a single transaction via the
 *  save_entry RPC (0003_reliability.sql) — atomic, idempotent on clientId,
 *  with user identity resolved server-side from the JWT. Called after the
 *  user confirms on the Review screen, or by the outbox drain replaying a
 *  payload that was already confirmed there — never without that gate
 *  (SPEC.md principle 2). */
export async function saveEntry(input: SaveEntryInput): Promise<SaveEntryResult> {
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
  if (error) {
    // The RPC's identity assertion fires when a sign-out raced this save —
    // surface it as the session problem it is, not raw SQL text.
    throw new Error(
      /identity mismatch/i.test(error.message) ? t('errors.noSession') : error.message
    );
  }
  const row = data as { id?: unknown; inserted?: unknown } | null;
  if (!row || typeof row.id !== 'string' || row.id.length === 0) {
    throw new Error(t('errors.incompleteSave'));
  }
  return { id: row.id, inserted: row.inserted !== false, userId: session.user.id };
}
