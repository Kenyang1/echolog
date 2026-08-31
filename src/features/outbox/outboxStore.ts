import AsyncStorage from '@react-native-async-storage/async-storage';
import { Directory, File, Paths } from 'expo-file-system';

import type { SaveEntryInput } from '@/features/entries/saveEntry';
import type { ParsedEntry } from '@/features/parsing/schema';
import { getLiveStashes } from '@/features/recording/audioFiles';
import { getDeviceTimezone } from '@/lib/dates';
import { newClientId } from '@/lib/ids';
import { supabase } from '@/lib/supabase';
import { t } from '@/locales/i18n';

// Offline outbox (SPEC edge case 10): captures that couldn't reach the
// pipeline wait here — audio MOVED out of the temp cache into the app's
// document directory (one copy exists, and the outbox owns it — audit B1).
// Items become 'ready' once processed and still pass the mandatory review
// gate (SPEC §3.3); the outbox never auto-saves. The one exception is
// kind 'confirmed' (audit W25): a payload the user already confirmed on the
// Review screen that only failed on the network — it saves itself verbatim.
//
// Known limitation (privacy gate): Paths.document is included in iCloud /
// Android auto-backup, and expo-file-system 19 exposes no exclude-from-backup
// flag, so queued audio can reach a device backup until it is deleted here.

export type OutboxItem = {
  id: string;
  kind: 'voice' | 'text' | 'confirmed';
  /** The identity whose words these are (audit B4 / reliability gate): the
   *  drain must never process another user's items, and 'confirmed' items
   *  must never save under a different session. Missing on legacy items. */
  userId?: string;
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
  /** Backoff gate (reliability gate): the drain skips this item until the
   *  time arrives, so a burst of foreground/connectivity events cannot burn
   *  every strike in seconds. */
  nextAttemptAt?: number;
  /** profiles.keep_audio was ON at capture (audit B2): the drain keeps the
   *  m4a after transcription so it can upload once the entry saves. */
  keepAudio?: boolean;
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
/** Item cap (re-verify gate / audit W11 half): the queue is one AsyncStorage
 *  value rewritten per mutation — it must not grow without bound. */
const MAX_ITEMS = 50;

let items: OutboxItem[] = [];
let loaded = false;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

/** No `.catch(() => {})` here (audit B10): if this write fails, the caller
 *  must find out — "saved offline" would otherwise be a lie. Every enqueue
 *  ROLLS BACK its in-memory item on a failed write (re-verify gate): the
 *  caller's recovery UI owns the words, and a shadow copy that might or
 *  might not survive a restart is worse than an honest retry offer. */
async function persist(): Promise<void> {
  await AsyncStorage.setItem(STORAGE_KEY, JSON.stringify(items));
}

function assertCapacity(): void {
  if (items.length >= MAX_ITEMS) {
    throw new Error(t('errors.outboxFull'));
  }
}

function newOutboxId(): string {
  return `ob-${newClientId()}`;
}

async function currentUserId(): Promise<string | undefined> {
  const {
    data: { session },
  } = await supabase.auth.getSession();
  return session?.user.id;
}

export function subscribeOutbox(listener: () => void): () => void {
  listeners.add(listener);
  return () => listeners.delete(listener);
}

export function getOutboxItems(): OutboxItem[] {
  return items;
}

/** The sweep's namespace: every audio file under outbox/stash custody
 *  matches this. Exported so tests and stashKeptTake's naming can never
 *  silently diverge from what the sweep reclaims (qa gate). */
export const OUTBOX_AUDIO_PATTERN = /\/ob-[^/]+\.m4a$/;

/** Delete any ob-*.m4a in the document directory that no queue item owns
 *  (privacy gate): a crash or failed persist can strand a moved recording
 *  with no owning record — without this sweep that voice audio would live
 *  (and be backed up) forever. Runs after every load, before any drain. */
export function sweepOrphanAudio(): void {
  try {
    const known = new Set(items.map((i) => i.audioPath).filter(Boolean));
    // A live stash (owned only by the in-memory pendingEntry) is not an
    // orphan — a capture racing a slow cold-start load must survive it
    // (re-verify gate).
    const live = getLiveStashes();
    for (const child of new Directory(Paths.document).list()) {
      if (
        child instanceof File &&
        OUTBOX_AUDIO_PATTERN.test(child.uri) &&
        !known.has(child.uri) &&
        !live.has(child.uri)
      ) {
        try {
          child.delete();
        } catch {
          // locked or already gone — the next launch's sweep retries
        }
      }
    }
  } catch {
    // listing failed — try again next launch
  }
}

export async function loadOutbox(): Promise<OutboxItem[]> {
  if (loaded) return items;
  let readOk = true;
  try {
    const raw = await AsyncStorage.getItem(STORAGE_KEY);
    items = raw ? (JSON.parse(raw) as OutboxItem[]) : [];
  } catch {
    // A failed READ is not evidence the queue is empty — and emphatically
    // not evidence that audio on disk is orphaned (re-verify gate BLOCK):
    // the record may be readable next launch; deleted audio never is.
    items = [];
    readOk = false;
  }
  loaded = true;
  if (readOk) {
    sweepOrphanAudio();
    ageOutKeptAudio();
  }
  notify();
  return items;
}

/** Bound the backed-up retention window (privacy gate): a kept take whose
 *  TRANSCRIPT is already safe but that nobody has reviewed in two weeks
 *  stops waiting — the words remain, only the audio ages out. Items still
 *  awaiting transcription are untouched: their audio IS the words. */
const AUDIO_AGE_OUT_MS = 14 * 86_400_000;

function ageOutKeptAudio(): void {
  const cutoff = Date.now() - AUDIO_AGE_OUT_MS;
  let aged = false;
  items = items.map((item) => {
    if (item.audioPath && item.keepAudio && item.text && item.capturedAt < cutoff) {
      try {
        new File(item.audioPath).delete();
      } catch {
        // already gone — fine
      }
      aged = true;
      return { ...item, audioPath: undefined };
    }
    return item;
  });
  if (aged) void persist().catch(() => {});
}

export async function enqueueVoice(
  tempUri: string,
  durationMs: number,
  capturedAt: number,
  /** Capture-time intent (audit B2): stamped, not re-read at drain time, so
   *  toggling the setting later never changes an existing note's fate. */
  keepAudio = false
): Promise<void> {
  assertCapacity();
  const id = newOutboxId();
  const userId = await currentUserId();
  // MOVE, not copy (audit B1): exactly one copy of the user's voice exists
  // afterwards, out of the volatile cache, and the outbox owns its lifecycle.
  // move() throws synchronously; on failure nothing was enqueued and the
  // caller's retry alert still points at the untouched cache file.
  const source = new File(tempUri);
  const destination = new File(Paths.document, `${id}.m4a`);
  source.move(destination);
  items = [
    ...items,
    {
      id,
      kind: 'voice',
      userId,
      audioPath: destination.uri,
      durationMs,
      capturedAt,
      timezone: getDeviceTimezone(),
      keepAudio,
      failures: 0,
      status: 'pending',
    },
  ];
  notify();
  try {
    await persist();
  } catch (e) {
    // Roll everything back — including the move — so the caller's retry
    // alert (which closes over the ORIGINAL cache uri) still works
    // (re-verify gate). If the move-back itself fails, the file stays in
    // the document dir where the next launch's sweep reclaims it.
    items = items.filter((i) => i.id !== id);
    try {
      destination.move(new File(tempUri));
    } catch {
      // sweep territory
    }
    notify();
    throw e;
  }
}

export async function enqueueText(text: string, capturedAt: number): Promise<void> {
  assertCapacity();
  const id = newOutboxId();
  const userId = await currentUserId();
  items = [
    ...items,
    {
      id,
      kind: 'text',
      userId,
      text,
      durationMs: 0,
      capturedAt,
      timezone: getDeviceTimezone(),
      failures: 0,
      status: 'pending',
    },
  ];
  notify();
  try {
    await persist();
  } catch (e) {
    // Roll back: the caller restores the typed draft, and a shadow copy
    // here would produce a duplicate entry when the user resubmits it.
    items = items.filter((i) => i.id !== id);
    notify();
    throw e;
  }
}

/** A voice capture whose transcription already succeeded before the network
 *  dropped — keeps its voice identity but skips STT when drained. When the
 *  user opted into audio retention, the take rides along under outbox
 *  custody (moved out of the volatile cache) so it can upload after save. */
export async function enqueueTranscript(
  transcript: string,
  durationMs: number,
  capturedAt: number,
  audioToKeepUri?: string
): Promise<void> {
  assertCapacity();
  const id = newOutboxId();
  const userId = await currentUserId();
  let audioPath: string | undefined;
  let destination: File | undefined;
  if (audioToKeepUri) {
    destination = new File(Paths.document, `${id}.m4a`);
    new File(audioToKeepUri).move(destination);
    audioPath = destination.uri;
  }
  items = [
    ...items,
    {
      id,
      kind: 'voice',
      userId,
      text: transcript,
      audioPath,
      durationMs,
      capturedAt,
      timezone: getDeviceTimezone(),
      keepAudio: Boolean(audioToKeepUri),
      failures: 0,
      status: 'pending',
    },
  ];
  notify();
  try {
    await persist();
  } catch (e) {
    // Roll back: the caller's recovery alert keeps the transcript alive,
    // and a kept take moves back so that alert's uri stays valid.
    items = items.filter((i) => i.id !== id);
    if (destination && audioToKeepUri) {
      try {
        destination.move(new File(audioToKeepUri));
      } catch {
        // sweep territory
      }
    }
    notify();
    throw e;
  }
}

/** A payload the user already confirmed on Review that only failed on the
 *  network (audit W25) — drains straight to saveEntry, no second review.
 *  Idempotent end to end: the payload carries its clientId. Returns the
 *  item id so the caller can reference or remove it. */
export async function enqueueConfirmed(payload: SaveEntryInput): Promise<string> {
  assertCapacity();
  const id = newOutboxId();
  const userId = await currentUserId();
  items = [
    ...items,
    {
      id,
      kind: 'confirmed',
      userId,
      durationMs: 0,
      capturedAt: payload.capturedAt,
      timezone: payload.timezone ?? getDeviceTimezone(),
      failures: 0,
      status: 'pending',
      // expectedUserId makes the RPC itself refuse a mismatched session —
      // the airtight half of the drain's identity check (re-verify gate).
      savePayload: { ...payload, expectedUserId: payload.expectedUserId ?? userId },
    },
  ];
  notify();
  try {
    await persist();
  } catch (e) {
    // Unlike captures (whose words exist nowhere else), a confirmed payload's
    // words are still on the Review screen — roll the shadow copy back so a
    // later "discard" there cannot be overridden by a drain writing this
    // in-memory copy anyway (reliability gate).
    items = items.filter((i) => i.id !== id);
    notify();
    throw e;
  }
  return id;
}

export async function updateItem(id: string, patch: Partial<OutboxItem>): Promise<void> {
  items = items.map((item) => (item.id === id ? { ...item, ...patch } : item));
  notify();
  await persist();
}

/** Delete an item's audio file and forget the path — used the moment a
 *  transcript is safely persisted (SPEC §9.1: audio has served its purpose).
 *  keep_audio is wired (audit B2/B3): the drain skips this call for opted-in
 *  items, whose audio waits under custody — bounded by ageOutKeptAudio —
 *  until the post-save upload in audioRetention.ts settles it. */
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

export async function removeItem(
  id: string,
  opts?: {
    /** Detach WITHOUT deleting the audio: the caller is handing the file to
     *  a background upload (reliability gate). The file keeps its ob-* name,
     *  so if that upload never finishes, the next launch's sweep reclaims
     *  it — settled one way or the other. */
    preserveAudio?: boolean;
  }
): Promise<void> {
  const item = items.find((i) => i.id === id);
  if (!opts?.preserveAudio && item?.audioPath) {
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

/** Empty the queue and delete every audio file it owns. Called on sign-out,
 *  identity switch, and account deletion (audit B4/B5): a queue must never
 *  outlive the user whose words it holds. */
export async function clearOutbox(): Promise<void> {
  for (const item of items) {
    if (item.audioPath) {
      try {
        new File(item.audioPath).delete();
      } catch {
        // already gone — fine
      }
    }
  }
  items = [];
  notify();
  // Even if this write fails, the drain's per-item userId check keeps the
  // stale on-disk queue from ever processing under the next identity.
  await persist().catch(() => {});
}
