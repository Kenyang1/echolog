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
import { t } from '@/locales/i18n';

// Drains pending outbox items whenever connectivity or the foreground
// returns. Sequential on purpose (SPEC edge case 17: pipelines are 1-deep).
// Network failure → stay pending, no strike (audit W24). Real failures →
// three strikes, then degrade to a journal-only draft (words exist) or park
// as 'stuck' for the user to resolve (audit B23) — never a silent forever-loop.

const MAX_FAILURES = 3;

export function useOutbox() {
  const items = useSyncExternalStore(subscribeOutbox, getOutboxItems, getOutboxItems);
  const drainingRef = useRef(false);
  const queryClient = useQueryClient();

  const drain = useCallback(async () => {
    if (drainingRef.current) return;
    drainingRef.current = true;
    try {
      const net = await NetInfo.fetch();
      if (net.isConnected === false) return;

      for (const item of getOutboxItems().filter((i) => i.status === 'pending')) {
        try {
          if (item.kind === 'confirmed') {
            // Already reviewed and confirmed (audit W25) — no second review
            // gate, just the save it was promised. saveEntry is idempotent on
            // the payload's clientId, so a crash between save and remove
            // cannot double-write.
            if (item.savePayload) {
              await saveEntry(item.savePayload);
              queryClient.invalidateQueries({ queryKey: entriesKey });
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
          const failures = (item.failures ?? 0) + 1;
          // Bookkeeping writes swallow persist errors deliberately: the words
          // themselves are untouched, and aborting the drain over a failed
          // counter update would help nobody.
          if (failures < MAX_FAILURES) {
            await updateItem(item.id, { failures }).catch(() => {});
            continue;
          }
          const words = item.text ?? '';
          if (item.kind !== 'confirmed' && words) {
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
            // transcribed, or a confirmed payload the server rejects): park
            // it visibly (audit B23). The user chooses keep-trying or let-go;
            // the audio — if any — stays until they decide.
            await updateItem(item.id, { status: 'stuck', failures }).catch(() => {});
          }
        }
      }
    } finally {
      drainingRef.current = false;
    }
  }, [queryClient]);

  /** User chose "keep trying" on a stuck item — fresh strikes, immediate drain. */
  const retryStuck = useCallback(
    async (id: string) => {
      await updateItem(id, { status: 'pending', failures: 0 }).catch(() => {});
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
    };
  }, [drain]);

  const pending = items.filter((i) => i.status === 'pending');
  const ready = items.filter((i) => i.status === 'ready');
  const stuck = items.filter((i) => i.status === 'stuck');

  return { items, pending, ready, stuck, drain, retryStuck };
}

export type { OutboxItem };
