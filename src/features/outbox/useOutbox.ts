import NetInfo from '@react-native-community/netinfo';
import { useQueryClient } from '@tanstack/react-query';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import { entriesKey } from '@/features/entries/queries';
import { saveEntry } from '@/features/entries/saveEntry';
import {
  clearItemAudio,
  getOutboxItems,
  loadOutbox,
  removeItem,
  subscribeOutbox,
  updateItem,
  type OutboxItem,
} from '@/features/outbox/outboxStore';
import {
  isNetworkFailure,
  parseTranscript,
  transcribeAudio,
} from '@/features/parsing/api';
import { journalOnlyEntry } from '@/features/parsing/schema';
import { supabase } from '@/lib/supabase';
import { t } from '@/locales/i18n';

// Drains pending outbox items whenever connectivity or the foreground
// returns. Sequential on purpose (SPEC edge case 17: pipelines are 1-deep).
// Network failure → stay pending, no strike (audit W24). Real failures →
// three strikes spaced by backoff, then degrade to a journal-only draft
// (words exist) or park as 'stuck' for the user to resolve (audit B23) —
// never a silent forever-loop, never a strike burned by an event burst.

const MAX_FAILURES = 3;
const BACKOFF_BASE_MS = 30_000;

export type DrainDeps = {
  /** Fired after a confirmed payload lands, so the caller can refresh queries. */
  onEntrySaved?: () => void;
};

// Module-level, not per-hook: there is exactly one queue, so there is exactly
// one drain — a second mounted consumer must not create a second runner.
let drainInFlight = false;

/** The drain loop, standalone and unit-testable (qa gate). */
export async function drainOutbox(deps: DrainDeps = {}): Promise<void> {
  if (drainInFlight) return;
  drainInFlight = true;
  try {
    const net = await NetInfo.fetch();
    if (net.isConnected === false) return;

    const {
      data: { session },
    } = await supabase.auth.getSession();
    const currentUser = session?.user.id;
    // Mid re-auth (sign-out → fresh anonymous bootstrap) there is briefly no
    // session; everything below needs an identity — wait, don't strike.
    if (!currentUser) return;

    const now = Date.now();
    for (const item of getOutboxItems().filter(
      (i) => i.status === 'pending' && (i.nextAttemptAt ?? 0) <= now
    )) {
      // Never process another identity's words (audit B4 / reliability gate):
      // skip silently, no strike — clearOutbox on sign-out is the belt, this
      // check is the suspenders for any path that missed it.
      if (item.userId && item.userId !== currentUser) continue;
      // A confirmed payload writes with no human in the loop; without a
      // stamped owner it must never write at all.
      if (item.kind === 'confirmed' && !item.userId) continue;
      try {
        if (item.kind === 'confirmed') {
          // Already reviewed and confirmed (audit W25) — no second review
          // gate, just the save it was promised. saveEntry is idempotent on
          // the payload's clientId, so a crash between save and remove
          // cannot double-write.
          if (item.savePayload) {
            await saveEntry(item.savePayload);
            deps.onEntrySaved?.();
          }
          await removeItem(item.id);
          continue;
        }

        let transcript = item.text ?? '';
        if (item.kind === 'voice' && !item.text) {
          if (!item.audioPath) throw new Error(t('errors.recordingRead'));
          transcript = await transcribeAudio(item.audioPath);
          if (!transcript.trim()) {
            // Empty STT output is retryable (audit B9): a model hiccup on
            // quiet audio must not destroy the only copy of the take.
            throw new Error(t('errors.emptyTranscript'));
          }
          // Transcript survives even if the parse below fails later.
          await updateItem(item.id, { text: transcript });
          // …and the audio has served its purpose (SPEC §9.1).
          await clearItemAudio(item.id);
        }

        const { parsed, model, latencyMs } = await parseTranscript(
          transcript,
          item.capturedAt,
          item.timezone
        );
        await updateItem(item.id, {
          status: 'ready',
          transcript,
          parsed,
          model,
          latencyMs,
        });
      } catch (e) {
        if (isNetworkFailure(e)) return; // back offline — no strike (W24)
        // Re-read before deciding (reliability gate): updateItem replaced the
        // array's object, so the loop's `item` may lack a transcript persisted
        // moments ago — parking recoverable words as 'stuck' would offer to
        // delete them.
        const fresh = getOutboxItems().find((i) => i.id === item.id) ?? item;
        const failures = (fresh.failures ?? 0) + 1;
        // Bookkeeping writes swallow persist errors deliberately: the words
        // themselves are untouched, and aborting the drain over a failed
        // counter update would help nobody.
        if (failures < MAX_FAILURES) {
          await updateItem(item.id, {
            failures,
            // Geometric backoff (30s, 60s): the drain fires on every
            // foreground/connectivity event, and without a delay a backend
            // 500 burns every strike in seconds of app-switching.
            nextAttemptAt: Date.now() + BACKOFF_BASE_MS * 2 ** (failures - 1),
          }).catch(() => {});
          continue;
        }
        const words = fresh.text ?? '';
        if (fresh.kind !== 'confirmed' && words) {
          // Server keeps refusing: give the words a journal-only path to
          // review rather than holding them hostage (SPEC §3.3).
          await updateItem(item.id, {
            status: 'ready',
            failures,
            transcript: words,
            parsed: journalOnlyEntry(words),
            model: 'fallback',
            latencyMs: 0,
          }).catch(() => {});
        } else {
          // Nothing text-shaped to fall back to (voice that never
          // transcribed, or a confirmed payload the server rejects): park it
          // visibly (audit B23). The user chooses keep-trying, open-it (for
          // confirmed payloads), or let-go; the audio — if any — stays until
          // they decide.
          await updateItem(item.id, { status: 'stuck', failures }).catch(() => {});
        }
      }
    }
  } finally {
    drainInFlight = false;
  }
}

export function useOutbox() {
  const items = useSyncExternalStore(subscribeOutbox, getOutboxItems, getOutboxItems);
  const queryClient = useQueryClient();
  const timerRef = useRef<ReturnType<typeof setTimeout> | null>(null);

  const drain = useCallback(async () => {
    await drainOutbox({
      onEntrySaved: () => queryClient.invalidateQueries({ queryKey: entriesKey }),
    });
    // Backoff-aware self-scheduling: an item waiting out its delay must retry
    // even if no connectivity/foreground event happens to fire in time.
    if (timerRef.current) clearTimeout(timerRef.current);
    const now = Date.now();
    const waiting = getOutboxItems().filter(
      (i) =>
        i.status === 'pending' &&
        typeof i.nextAttemptAt === 'number' &&
        i.nextAttemptAt > now
    );
    if (waiting.length === 0) return;
    const next = Math.min(...waiting.map((i) => i.nextAttemptAt as number));
    timerRef.current = setTimeout(() => {
      void drain();
    }, Math.max(1_000, next - now));
  }, [queryClient]);

  /** User chose "keep trying" on a stuck item — fresh strikes, immediate drain. */
  const retryStuck = useCallback(
    async (id: string) => {
      await updateItem(id, {
        status: 'pending',
        failures: 0,
        nextAttemptAt: undefined,
      }).catch(() => {});
      void drain();
    },
    [drain]
  );

  useEffect(() => {
    loadOutbox().then(drain);

    const netSub = NetInfo.addEventListener((state) => {
      if (state.isConnected) drain();
    });
    const appSub = AppState.addEventListener('change', (state) => {
      if (state === 'active') drain();
    });
    return () => {
      netSub();
      appSub.remove();
      if (timerRef.current) clearTimeout(timerRef.current);
    };
  }, [drain]);

  const pending = items.filter((i) => i.status === 'pending');
  const ready = items.filter((i) => i.status === 'ready');
  const stuck = items.filter((i) => i.status === 'stuck');

  return { items, pending, ready, stuck, drain, retryStuck };
}

export type { OutboxItem };
