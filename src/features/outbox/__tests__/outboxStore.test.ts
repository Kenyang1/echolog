// The offline queue's contract (audit B1/B4/B10/W22): voice moves (never
// copies), every item is stamped with its owner's identity, persistence
// failures surface instead of faking success, the in-memory queue survives a
// failed write so the words stay drainable — and orphaned audio is swept.

const mockMoved: string[] = [];
const mockDeleted: string[] = [];
const mockDirListing: unknown[] = [];

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({ data: { session: { user: { id: 'user-1' } } } })),
    },
  },
}));

jest.mock('expo-file-system', () => {
  class MockFile {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    move(destination: MockFile) {
      mockMoved.push(`${this.uri} -> ${destination.uri}`);
      this.uri = destination.uri;
    }
    delete() {
      mockDeleted.push(this.uri);
    }
  }
  class MockDirectory {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    list() {
      return mockDirListing;
    }
  }
  return { File: MockFile, Directory: MockDirectory, Paths: { document: 'file:///doc' } };
});

type Store = typeof import('@/features/outbox/outboxStore');

let store: Store;
let AsyncStorage: { setItem: jest.Mock; getItem: jest.Mock };

const CONFIRMED_PAYLOAD = {
  clientId: 'stable-key',
  transcript: 'raw',
  polishedText: 'Polished.',
  moodScore: 4,
  moodLabels: [],
  logs: [],
  source: 'text' as const,
  sensitive: false,
  modelMeta: {},
  capturedAt: 99,
  timezone: 'America/Chicago',
};

beforeEach(() => {
  jest.resetModules();
  mockMoved.length = 0;
  mockDeleted.length = 0;
  mockDirListing.length = 0;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  store = require('@/features/outbox/outboxStore');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  AsyncStorage = require('@react-native-async-storage/async-storage');
});

describe('enqueueText', () => {
  it('EC10: stamps capture time, owner identity, timezone, and zero failures', async () => {
    await store.enqueueText('offline words', 1_755_900_000_000);
    const [item] = store.getOutboxItems();
    expect(item.kind).toBe('text');
    expect(item.text).toBe('offline words');
    expect(item.status).toBe('pending');
    expect(item.capturedAt).toBe(1_755_900_000_000);
    expect(item.failures).toBe(0);
    expect(item.userId).toBe('user-1'); // B4: the queue knows whose words these are
    expect(typeof item.timezone).toBe('string'); // W22: zone captured at enqueue
  });

  it('EC10: persists to storage and reloads across a restart', async () => {
    await store.enqueueText('survives restart', 1);
    const raw = await AsyncStorage.getItem('echolog.outbox.v1');
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fresh: Store = require('@/features/outbox/outboxStore');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const freshStorage = require('@react-native-async-storage/async-storage');
    await freshStorage.setItem('echolog.outbox.v1', raw);
    const items = await fresh.loadOutbox();
    expect(items).toHaveLength(1);
    expect(items[0].text).toBe('survives restart');
  });
});

describe('enqueueTranscript', () => {
  it('EC10: keeps voice identity while carrying the already-won transcript', async () => {
    await store.enqueueTranscript('spoken words', 12_000, 7);
    const [item] = store.getOutboxItems();
    expect(item.kind).toBe('voice');
    expect(item.text).toBe('spoken words');
    expect(item.audioPath).toBeUndefined(); // STT already succeeded — no file
    expect(item.durationMs).toBe(12_000);
    expect(item.userId).toBe('user-1');
  });
});

describe('loadOutbox', () => {
  it('EC10: loads exactly once — a second call never clobbers newer in-memory items', async () => {
    await store.loadOutbox();
    await store.enqueueText('added after load', 1);
    const again = await store.loadOutbox();
    expect(again).toHaveLength(1);
    expect(again[0].text).toBe('added after load');
  });

  it('EC10: treats a corrupt stored payload as an empty queue, not a crash', async () => {
    await AsyncStorage.setItem('echolog.outbox.v1', '{not valid json');
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fresh: Store = require('@/features/outbox/outboxStore');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const freshStorage = require('@react-native-async-storage/async-storage');
    await freshStorage.setItem('echolog.outbox.v1', '{not valid json');
    await expect(fresh.loadOutbox()).resolves.toEqual([]);
  });
});

describe('persistence failure (B10 + re-verify gate)', () => {
  it('EC10: propagates the write error instead of swallowing it', async () => {
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('disk full'));
    await expect(store.enqueueText('honest failure', 1)).rejects.toThrow('disk full');
  });

  it('EC10: rolls the item back — the caller\'s recovery UI owns the words', async () => {
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('disk full'));
    await store.enqueueText('restored to the draft', 1).catch(() => {});
    // A shadow copy would duplicate the entry when the user resubmits the
    // restored draft.
    expect(store.getOutboxItems()).toHaveLength(0);
  });

  it('EC10: enqueueVoice moves the audio BACK so the retry alert still points at it', async () => {
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('disk full'));
    await store.enqueueVoice('file:///cache/take.m4a', 5_000, 1).catch(() => {});
    expect(store.getOutboxItems()).toHaveLength(0);
    expect(mockMoved).toHaveLength(2); // there and back again
    expect(mockMoved[1]).toMatch(/-> file:\/\/\/cache\/take\.m4a$/);
  });
});

describe('capacity cap (audit W11 half)', () => {
  it('EC10: refuses the 51st item with a user-explainable error', async () => {
    for (let i = 0; i < 50; i++) await store.enqueueText(`note ${i}`, i);
    await expect(store.enqueueText('one too many', 99)).rejects.toThrow();
    expect(store.getOutboxItems()).toHaveLength(50);
  });
});

describe('enqueueVoice (B1)', () => {
  it('EC10: MOVES the recording into the document dir — one copy, outbox-owned', async () => {
    await store.enqueueVoice('file:///cache/take.m4a', 12_000, 42);
    expect(mockMoved).toHaveLength(1);
    expect(mockMoved[0]).toMatch(/^file:\/\/\/cache\/take\.m4a -> file:\/\/\/doc\/ob-/);
    const [item] = store.getOutboxItems();
    expect(item.kind).toBe('voice');
    expect(item.audioPath).toMatch(/^file:\/\/\/doc\/ob-.*\.m4a$/);
    expect(item.capturedAt).toBe(42); // W23: record start, not enqueue time
    expect(item.userId).toBe('user-1');
    // Strict equality (qa gate): the default must be an explicit false stamp,
    // not an absent field — `?? false` would pass on a stamping regression.
    expect(item.keepAudio).toBe(false); // SPEC §9.1 delete-after-transcribe
  });

  it('EC10: stamps the capture-time keep-audio intent (audit B2)', async () => {
    await store.enqueueVoice('file:///cache/take.m4a', 12_000, 42, true);
    expect(store.getOutboxItems()[0].keepAudio).toBe(true);
  });
});

describe('enqueueTranscript with a kept take (audit B2)', () => {
  it('EC10: moves the audio under outbox custody alongside the transcript', async () => {
    await store.enqueueTranscript('spoken words', 9_000, 7, 'file:///cache/keep.m4a');
    const [item] = store.getOutboxItems();
    expect(item.text).toBe('spoken words');
    expect(item.keepAudio).toBe(true);
    expect(item.audioPath).toMatch(/^file:\/\/\/doc\/ob-.*\.m4a$/);
    expect(mockMoved[0]).toMatch(/^file:\/\/\/cache\/keep\.m4a -> file:\/\/\/doc\/ob-/);
  });

  it('EC10: rolls the kept take back when the write fails, so the retry alert stays valid', async () => {
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('disk full'));
    await expect(
      store.enqueueTranscript('words', 9_000, 7, 'file:///cache/keep.m4a')
    ).rejects.toThrow('disk full');
    expect(store.getOutboxItems()).toHaveLength(0);
    expect(mockMoved).toHaveLength(2); // there and back again
    expect(mockMoved[1]).toMatch(/-> file:\/\/\/cache\/keep\.m4a$/);
  });
});

describe('sweepOrphanAudio (privacy gate)', () => {
  it('EC10: NEVER runs off a failed queue read — an unreadable record is not an orphaned file', async () => {
    // Re-verify gate BLOCK: a transient AsyncStorage failure at launch must
    // not turn every queued recording into "orphans" and destroy them.
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File } = require('expo-file-system');
    mockDirListing.push(new File('file:///doc/ob-precious-words.m4a'));
    AsyncStorage.getItem.mockRejectedValueOnce(new Error('db locked'));
    await expect(store.loadOutbox()).resolves.toEqual([]);
    expect(mockDeleted).toHaveLength(0); // the audio outlives the bad read
  });

  it('EC10: deletes ob-*.m4a files no queue item owns, and nothing else', async () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File } = require('expo-file-system');
    await store.enqueueVoice('file:///cache/owned.m4a', 1_000, 1);
    const owned = store.getOutboxItems()[0].audioPath as string;
    mockDirListing.push(new File(owned)); // owned — must survive
    mockDirListing.push(new File('file:///doc/ob-orphan.m4a')); // orphan — must go
    mockDirListing.push(new File('file:///doc/export.json')); // unrelated — must survive
    mockDeleted.length = 0;
    store.sweepOrphanAudio();
    expect(mockDeleted).toEqual(['file:///doc/ob-orphan.m4a']);
  });
});

describe('clearItemAudio', () => {
  it('EC10: deletes the file and forgets the path once a transcript is safe', async () => {
    await store.enqueueVoice('file:///cache/take.m4a', 12_000, 1);
    const [item] = store.getOutboxItems();
    await store.clearItemAudio(item.id);
    expect(mockDeleted).toHaveLength(1);
    expect(store.getOutboxItems()[0].audioPath).toBeUndefined();
  });
});

describe('removeItem', () => {
  it('EC10: removes the item and deletes any audio it still owns', async () => {
    await store.enqueueVoice('file:///cache/take.m4a', 12_000, 1);
    const [item] = store.getOutboxItems();
    await store.removeItem(item.id);
    expect(store.getOutboxItems()).toHaveLength(0);
    expect(mockDeleted).toHaveLength(1);
  });

  it('EC10: preserveAudio detaches without deleting — the background upload owns the file', async () => {
    await store.enqueueVoice('file:///cache/take.m4a', 12_000, 1, true);
    const [item] = store.getOutboxItems();
    await store.removeItem(item.id, { preserveAudio: true });
    expect(store.getOutboxItems()).toHaveLength(0);
    expect(mockDeleted).toHaveLength(0); // reliability-gate custody handoff
  });

  it('EC10: is a safe no-op for unknown ids', async () => {
    await store.enqueueText('untouched', 1);
    await store.removeItem('ob-does-not-exist');
    expect(store.getOutboxItems()).toHaveLength(1);
  });
});

describe('enqueueConfirmed (W25)', () => {
  it('EC10: stores the reviewed payload stamped with its owner, inside and out', async () => {
    const id = await store.enqueueConfirmed(CONFIRMED_PAYLOAD);
    const [item] = store.getOutboxItems();
    expect(item.id).toBe(id);
    expect(item.kind).toBe('confirmed');
    expect(item.status).toBe('pending');
    expect(item.userId).toBe('user-1');
    expect(item.capturedAt).toBe(99);
    // expectedUserId makes the save_entry RPC itself refuse a mismatched
    // session (re-verify gate) — every other field passes through verbatim.
    expect(item.savePayload).toEqual({ ...CONFIRMED_PAYLOAD, expectedUserId: 'user-1' });
  });

  it('EC10: rolls the in-memory copy back when the write fails — the words are still on screen', async () => {
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('disk full'));
    await expect(store.enqueueConfirmed(CONFIRMED_PAYLOAD)).rejects.toThrow('disk full');
    // Unlike captures, no shadow copy may survive: a later on-screen discard
    // must not be overridden by a drain writing this anyway.
    expect(store.getOutboxItems()).toHaveLength(0);
  });
});

describe('ageOutKeptAudio at load (privacy gate: bounded backup residency)', () => {
  it('EC10: drops ONLY the audio of transcribed kept takes older than 14 days — words stay', async () => {
    const old = Date.now() - 15 * 86_400_000;
    const seeded = [
      // transcribed + kept + old → audio ages out, text survives
      {
        id: 'ob-old-done',
        kind: 'voice',
        userId: 'user-1',
        audioPath: 'file:///doc/ob-old-done.m4a',
        text: 'safe words',
        keepAudio: true,
        durationMs: 1,
        capturedAt: old,
        failures: 0,
        status: 'ready',
      },
      // NOT yet transcribed → its audio IS the words; must never age out
      {
        id: 'ob-old-pending',
        kind: 'voice',
        userId: 'user-1',
        audioPath: 'file:///doc/ob-old-pending.m4a',
        keepAudio: true,
        durationMs: 1,
        capturedAt: old,
        failures: 0,
        status: 'pending',
      },
      // fresh kept take → untouched
      {
        id: 'ob-fresh',
        kind: 'voice',
        userId: 'user-1',
        audioPath: 'file:///doc/ob-fresh.m4a',
        text: 'words',
        keepAudio: true,
        durationMs: 1,
        capturedAt: Date.now(),
        failures: 0,
        status: 'ready',
      },
    ];
    jest.resetModules();
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const fresh: Store = require('@/features/outbox/outboxStore');
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const freshStorage = require('@react-native-async-storage/async-storage');
    await freshStorage.setItem('echolog.outbox.v1', JSON.stringify(seeded));
    const items = await fresh.loadOutbox();
    expect(mockDeleted).toEqual(['file:///doc/ob-old-done.m4a']);
    expect(items.find((i) => i.id === 'ob-old-done')?.audioPath).toBeUndefined();
    expect(items.find((i) => i.id === 'ob-old-done')?.text).toBe('safe words');
    expect(items.find((i) => i.id === 'ob-old-pending')?.audioPath).toBeDefined();
    expect(items.find((i) => i.id === 'ob-fresh')?.audioPath).toBeDefined();
  });
});

describe('clearOutbox (B4/B5)', () => {
  it('EC10: empties the queue and deletes every audio file it owned', async () => {
    await store.enqueueVoice('file:///cache/a.m4a', 1_000, 1);
    await store.enqueueText('bye', 2);
    mockDeleted.length = 0;
    await store.clearOutbox();
    expect(store.getOutboxItems()).toHaveLength(0);
    expect(mockDeleted).toHaveLength(1); // the one voice file
  });
});

describe('updateItem', () => {
  it('EC10: patches one item and leaves the rest untouched', async () => {
    await store.enqueueText('first', 1);
    await store.enqueueText('second', 2);
    const [first, second] = store.getOutboxItems();
    await store.updateItem(first.id, { status: 'stuck', failures: 3 });
    const after = store.getOutboxItems();
    expect(after.find((i) => i.id === first.id)?.status).toBe('stuck');
    expect(after.find((i) => i.id === second.id)?.status).toBe('pending');
  });
});
