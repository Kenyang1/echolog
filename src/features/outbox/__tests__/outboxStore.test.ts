// The offline queue's contract (audit B1/B10/W22): voice moves (never
// copies), persistence failures surface instead of faking success, and the
// in-memory queue survives a failed write so the words stay drainable.

const mockMoved: string[] = [];
const mockDeleted: string[] = [];

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-file-system', () => {
  class MockFile {
    uri: string;
    constructor(...parts: string[]) {
      this.uri = parts.join('/');
    }
    move(destination: MockFile) {
      mockMoved.push(`${this.uri} -> ${destination.uri}`);
      this.uri = destination.uri;
    }
    delete() {
      mockDeleted.push(this.uri);
    }
  }
  return { File: MockFile, Paths: { document: 'file:///doc' } };
});

type Store = typeof import('@/features/outbox/outboxStore');

let store: Store;
let AsyncStorage: { setItem: jest.Mock; getItem: jest.Mock };

beforeEach(() => {
  jest.resetModules();
  mockMoved.length = 0;
  mockDeleted.length = 0;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  store = require('@/features/outbox/outboxStore');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  AsyncStorage = require('@react-native-async-storage/async-storage');
});

describe('enqueueText', () => {
  it('adds a pending item stamped with capture time, timezone, and zero failures', async () => {
    await store.enqueueText('offline words', 1_755_900_000_000);
    const [item] = store.getOutboxItems();
    expect(item.kind).toBe('text');
    expect(item.text).toBe('offline words');
    expect(item.status).toBe('pending');
    expect(item.capturedAt).toBe(1_755_900_000_000);
    expect(item.failures).toBe(0);
    expect(typeof item.timezone).toBe('string'); // W22: zone captured at enqueue
  });

  it('persists to storage and reloads across a restart', async () => {
    await store.enqueueText('survives restart', 1);
    // Simulate an app restart: fresh module, same storage.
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

describe('persistence failure (B10)', () => {
  it('propagates the write error instead of swallowing it', async () => {
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('disk full'));
    await expect(store.enqueueText('honest failure', 1)).rejects.toThrow('disk full');
  });

  it('keeps the item alive in memory even when the write failed', async () => {
    AsyncStorage.setItem.mockRejectedValueOnce(new Error('disk full'));
    await store.enqueueText('still drainable', 1).catch(() => {});
    expect(store.getOutboxItems()).toHaveLength(1);
    expect(store.getOutboxItems()[0].text).toBe('still drainable');
  });
});

describe('enqueueVoice (B1)', () => {
  it('MOVES the recording into the document dir — one copy, outbox-owned', async () => {
    await store.enqueueVoice('file:///cache/take.m4a', 12_000, 42);
    expect(mockMoved).toHaveLength(1);
    expect(mockMoved[0]).toMatch(/^file:\/\/\/cache\/take\.m4a -> file:\/\/\/doc\/ob-/);
    const [item] = store.getOutboxItems();
    expect(item.kind).toBe('voice');
    expect(item.audioPath).toMatch(/^file:\/\/\/doc\/ob-.*\.m4a$/);
    expect(item.capturedAt).toBe(42); // W23: record start, not enqueue time
  });
});

describe('clearItemAudio', () => {
  it('deletes the file and forgets the path once a transcript is safe', async () => {
    await store.enqueueVoice('file:///cache/take.m4a', 12_000, 1);
    const [item] = store.getOutboxItems();
    await store.clearItemAudio(item.id);
    expect(mockDeleted).toHaveLength(1);
    expect(store.getOutboxItems()[0].audioPath).toBeUndefined();
  });
});

describe('removeItem', () => {
  it('removes the item and deletes any audio it still owns', async () => {
    await store.enqueueVoice('file:///cache/take.m4a', 12_000, 1);
    const [item] = store.getOutboxItems();
    await store.removeItem(item.id);
    expect(store.getOutboxItems()).toHaveLength(0);
    expect(mockDeleted).toHaveLength(1);
  });

  it('is a safe no-op for unknown ids', async () => {
    await store.enqueueText('untouched', 1);
    await store.removeItem('ob-does-not-exist');
    expect(store.getOutboxItems()).toHaveLength(1);
  });
});

describe('enqueueConfirmed (W25)', () => {
  it('stores the reviewed payload verbatim, keyed for idempotent saving', async () => {
    const payload = {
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
    await store.enqueueConfirmed(payload);
    const [item] = store.getOutboxItems();
    expect(item.kind).toBe('confirmed');
    expect(item.status).toBe('pending');
    expect(item.capturedAt).toBe(99);
    expect(item.savePayload).toEqual(payload);
  });
});

describe('updateItem', () => {
  it('patches one item and leaves the rest untouched', async () => {
    await store.enqueueText('first', 1);
    await store.enqueueText('second', 2);
    const [first, second] = store.getOutboxItems();
    await store.updateItem(first.id, { status: 'stuck', failures: 3 });
    const after = store.getOutboxItems();
    expect(after.find((i) => i.id === first.id)?.status).toBe('stuck');
    expect(after.find((i) => i.id === second.id)?.status).toBe('pending');
  });
});
