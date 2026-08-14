import AsyncStorage from '@react-native-async-storage/async-storage';
import { File, Paths } from 'expo-file-system';

import type { ParsedEntry } from '@/features/parsing/schema';

// Offline outbox (SPEC edge case 10): captures that couldn't reach the
// pipeline wait here — audio copied out of the temp cache into the app's
// document directory so the OS can't clean it up. Items become 'ready'
// once processed and still pass the mandatory review gate (SPEC §3.3);
// the outbox never auto-saves.

export type OutboxItem = {
  id: string;
  kind: 'voice' | 'text';
  /** Persistent copy under Paths.document (voice items only). */
  audioPath?: string;
  /** Typed capture, or the transcript once STT has succeeded. */
  text?: string;
  durationMs: number;
  capturedAt: number;
  attempts: number;
  status: 'pending' | 'ready';
  // populated when status === 'ready':
  transcript?: string;
  parsed?: ParsedEntry;
  model?: string;
  latencyMs?: number;
};

const STORAGE_KEY = 'echolog.outbox.v1';

let items: OutboxItem[] = [];
let loaded = false;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

async function persist(): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items)).catch(() => {});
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

export async function enqueueVoice(tempUri: string, durationMs: number): Promise<void> {
  const id = `ob-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  // Move the recording out of the volatile cache directory.
  const source = new File(tempUri);
  const destination = new File(Paths.document, `${id}.m4a`);
  source.copy(destination);
  items = [
    ...items,
    {
      id,
      kind: 'voice',
      audioPath: destination.uri,
      durationMs,
      capturedAt: Date.now(),
      attempts: 0,
      status: 'pending',
    },
  ];
  await persist();
  notify();
}

export async function enqueueText(text: string): Promise<void> {
  const id = `ob-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  items = [
    ...items,
    {
      id,
      kind: 'text',
      text,
      durationMs: 0,
      capturedAt: Date.now(),
      attempts: 0,
      status: 'pending',
    },
  ];
  await persist();
  notify();
}

/** A voice capture whose transcription already succeeded before the network
 *  dropped — keeps its voice identity but skips STT when drained. */
export async function enqueueTranscript(transcript: string, durationMs: number): Promise<void> {
  const id = `ob-${Date.now()}-${Math.random().toString(36).slice(2, 8)}`;
  items = [
    ...items,
    {
      id,
      kind: 'voice',
      text: transcript,
      durationMs,
      capturedAt: Date.now(),
      attempts: 0,
      status: 'pending',
    },
  ];
  await persist();
  notify();
}

export async function updateItem(id: string, patch: Partial<OutboxItem>): Promise<void> {
  items = items.map((item) => (item.id === id ? { ...item, ...patch } : item));
  await persist();
  notify();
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
  await persist();
  notify();
}
