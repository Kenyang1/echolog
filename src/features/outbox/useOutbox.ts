import NetInfo from '@react-native-community/netinfo';
import { useCallback, useEffect, useRef, useSyncExternalStore } from 'react';
import { AppState } from 'react-native';

import {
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

// Drains pending outbox items whenever connectivity or the foreground
// returns. Sequential on purpose (SPEC edge case 17: pipelines are 1-deep).
// Network failure → stay pending for the next trigger. Server failure →
// degrade to a journal-only draft so the words still reach review.

export function useOutbox() {
  const items = useSyncExternalStore(subscribeOutbox, getOutboxItems, getOutboxItems);
  const drainingRef = useRef(false);

  const drain = useCallback(async () => {
    if (drainingRef.current) return;
    drainingRef.current = true;
    try {
      const net = await NetInfo.fetch();
      if (net.isConnected === false) return;

      for (const item of getOutboxItems().filter((i) => i.status === 'pending')) {
        try {
          await updateItem(item.id, { attempts: item.attempts + 1 });
          let transcript = item.text ?? '';
          if (item.kind === 'voice' && !item.text) {
            if (!item.audioPath) throw new Error('outbox item lost its audio');
            transcript = await transcribeAudio(item.audioPath);
            // Transcript survives even if the parse below fails later.
            await updateItem(item.id, { text: transcript });
          }
          if (!transcript) {
            // Nothing recoverable in the audio — drop it quietly.
            await removeItem(item.id);
            continue;
          }
          const { parsed, model, latencyMs } = await parseTranscript(
            transcript,
            item.capturedAt
          );
          await updateItem(item.id, {
            status: 'ready',
            transcript,
            parsed,
            model,
            latencyMs,
          });
        } catch (e) {
          if (isNetworkFailure(e)) return; // back offline — try again later
          if (item.attempts + 1 >= 3) {
            // Server keeps refusing: give the words a journal-only path to
            // review rather than holding them hostage (SPEC §3.3).
            const words = item.text ?? '';
            if (words) {
              await updateItem(item.id, {
                status: 'ready',
                transcript: words,
                parsed: journalOnlyEntry(words),
                model: 'fallback',
                latencyMs: 0,
              });
            }
            // Voice items with no transcript stay pending — audio is safe,
            // a later attempt (or fixed backend) can still recover them.
          }
        }
      }
    } finally {
      drainingRef.current = false;
    }
  }, []);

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

  return { items, pending, ready, drain };
}

export type { OutboxItem };
