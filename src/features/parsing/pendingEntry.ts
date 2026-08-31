import type { ParsedEntry } from '@/features/parsing/schema';

// Hand-off between the Talk screen pipeline and the Review modal. Router
// params can't carry this much data; a module-level slot is enough for a
// queue that is deliberately 1-deep (SPEC.md edge case 17).
export type PendingEntry = {
  /** Idempotency key for the eventual save (audit B6) — stamped once when the
   *  capture is created and stable across retries. Outbox-sourced reviews
   *  reuse the outbox item id, so even a kill-and-resurrect re-save dedupes. */
  clientId: string;
  /** The identity these words were captured under (re-verify gate): threaded
   *  to the save's expected_user_id assertion so a sign-out while Review is
   *  open can't write the previous user's transcript into the next account.
   *  Undefined on legacy paths → the assertion is skipped, as before. */
  userId?: string;
  transcript: string;
  parsed: ParsedEntry;
  model: string;
  latencyMs: number;
  durationMs: number;
  capturedAt: number;
  /** IANA zone the words were captured in (audit W22); undefined → device zone. */
  timezone?: string;
  /** Edge case 13: preserved across a stuck-confirmed rehydration so an
   *  explicit "log this for yesterday" choice survives (re-verify gate). */
  logForYesterday?: boolean;
  /** Present only when profiles.keep_audio was ON at capture (audit B2):
   *  the take waiting to upload after a successful save. Every exit from
   *  review — save, dedupe, discard, start-over — must settle this file. */
  audioUri?: string;
  source: 'voice' | 'text';
  /** Set when this review came from the offline outbox — save/discard
   *  must clear the outbox item too. */
  outboxId?: string;
};

let pending: PendingEntry | null = null;

export function setPendingEntry(entry: PendingEntry): void {
  pending = entry;
}

export function getPendingEntry(): PendingEntry | null {
  return pending;
}

export function clearPendingEntry(): void {
  pending = null;
}
