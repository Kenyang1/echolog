import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';

import type { SaveEntryInput } from '@/features/entries/saveEntry';
import type { ParsedEntry } from '@/features/parsing/schema';
import { getDeviceTimezone } from '@/lib/dates';
import { newClientId } from '@/lib/ids';

// Offline outbox (SPEC edge case 10): captures that couldn't reach the
// pipeline wait here — audio MOVED out of the temp cache into the app's
// document directory (one copy exists, and the outbox owns it — audit B1).
// Items become 'ready' once processed and still pass the mandatory review
// gate (SPEC §3.3); the outbox never auto-saves. The one exception is
// kind 'confirmed' (audit W25): a payload the user already confirmed on the
// Review screen that only failed on the network — it saves itself verbatim.

export type OutboxItem = {
  id: string;
  kind: 'voice' | 'text' | 'confirmed';
  /** Persistent copy under Paths.document (voice items awaiting STT only —
   *  cleared the moment a transcript is persisted). */
  audioPath?: string;
  /** Typed capture, or the transcript once STT has succeeded. */
  text?: string;
  durationMs: number;
  capturedAt: number;
  /** IANA zone captured at enqueue (audit W22): a note recorded in Tokyo and
   *  drained in LA still resolves "this morning" — and its calendar day —
   *  against Tokyo. Missing on legacy items → device zone. */
  timezone?: string;
  /** Non-network failures only (audit W24): offline flaps never consume
   *  retries. Missing on legacy items → 0. */
  failures?: number;
  /** 'stuck' (audit B23): repeated real failures — parked visibly for the
   *  user to keep-trying or let go; never silently retried forever. */
  status: 'pending' | 'ready' | 'stuck';
  /** kind 'confirmed' only: the reviewed payload, saved verbatim on drain. */
  savePayload?: SaveEntryInput;
  // populated when status === 'ready':
  transcript?: string;
  parsed?: ParsedEntry;
  model?: string;
  latencyMs?: number;
  /** Legacy field (pre-reliability): total attempts incl. network flaps. */
  attempts?: number;
};

const STORAGE_KEY = 'echolog.outbox.v1';

let items: OutboxItem[] = [];
let loaded = false;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

/** No `.catch(() => {})` here (audit B10): if this write fails, the caller
 *  must find out — "saved offline" would otherwise be a lie. Mutators update
 *  memory and notify BEFORE persisting, so even on a failed write the item
 *  stays alive (and drainable) for the rest of the session. */
async function persist(): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function newOutboxId(): string {
  return `ob-${newClientId()}`;
}

export function subscribeOutbox(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getOutboxItems(): OutboxItem[] {
  return items;
}

export async function loadOutbox(): Promise<OutboxItem[]> {
  if (loaded) return items;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    items = raw ? (JSON.parse(raw) as OutboxItem[]) : [];
  } catch {
    items = [];
  }
  loaded = true;
  notify();
  return items;
}

export async function enqueueVoice(
  tempUri: string,
  durationMs: number,
  capturedAt: number
): Promise<void> {
  const id = newOutboxId();
  // MOVE, not copy (audit B1): exactly one copy of the user's voice exists
  // afterwards, out of the volatile cache, and the outbox owns its lifecycle.
  const source = new File(tempUri);
  const destination = new File(Paths.document, `${id}.m4a`);
  source.move(destination);
  items = [
    ...items,
    {
      id,
      kind: 'voice',
      audioPath: destination.uri,
      durationMs,
      capturedAt,
      timezone: getDeviceTimezone(),
      failures: 0,
      status: 'pending',
    },
  ];
  notify();
  await persist();
}

export async function enqueueText(text: string, capturedAt: number): Promise<void> {
  items = [
    ...items,
    {
      id: newOutboxId(),
      kind: 'text',
      text,
      durationMs: 0,
      capturedAt,
      timezone: getDeviceTimezone(),
      failures: 0,
      status: 'pending',
    },
  ];
  notify();
  await persist();
}

/** A voice capture whose transcription already succeeded before the network
 *  dropped — keeps its voice identity but skips STT when drained. */
export async function enqueueTranscript(
  transcript: string,
  durationMs: number,
  capturedAt: number
): Promise<void> {
  items = [
    ...items,
    {
      id: newOutboxId(),
      kind: 'voice',
      text: transcript,
      durationMs,
      capturedAt,
      timezone: getDeviceTimezone(),
      failures: 0,
      status: 'pending',
    },
  ];
  notify();
  await persist();
}

/** A payload the user already confirmed on Review that only failed on the
 *  network (audit W25) — drains straight to saveEntry, no second review.
 *  Idempotent end to end: the payload carries its clientId. */
export async function enqueueConfirmed(payload: SaveEntryInput): Promise<void> {
  items = [
    ...items,
    {
      id: newOutboxId(),
      kind: 'confirmed',
      durationMs: 0,
      capturedAt: payload.capturedAt,
      timezone: payload.timezone ?? getDeviceTimezone(),
      failures: 0,
      status: 'pending',
      savePayload: payload,
    },
  ];
  notify();
  await persist();
}

export async function updateItem(id: string, patch: Partial<OutboxItem>): Promise<void> {
  items = items.map((item) => (item.id === id ? { ...item, ...patch } : item));
  notify();
  await persist();
}

/** Delete an item's audio file and forget the path — used the moment a
 *  transcript is safely persisted (SPEC §9.1: audio has served its purpose). */
export async function clearItemAudio(id: string): Promise<void> {
  const item = items.find((i) => i.id === id);
  if (item?.audioPath) {
    try {
      new File(item.audioPath).delete();
    } catch {
      // already gone — fine
    }
  }
  items = items.map((i) => (i.id === id ? { ...i, audioPath: undefined } : i));
  notify();
  await persist();
}

export async function removeItem(id: string): Promise<void> {
  const item = items.find((i) => i.id === id);
  if (item?.audioPath) {
    try {
      new File(item.audioPath).delete();
    } catch {
      // already gone — fine
    }
  }
  items = items.filter((i) => i.id !== id);
  notify();
  await persist();
}
