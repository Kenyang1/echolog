// The drain state machine (qa gate's top-priority missing suite): retryable
// empty transcripts (B9), backoff-spaced strikes with a terminal state (B23,
// W24, reliability gate), single-flight re-entrancy, identity scoping (B4),
// and the stale-snapshot regression the reliability gate caught.

const mockDeleted: string[] = [];

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-file-system', () => {
  class MockFile {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    move(destination: MockFile) {
      this.uri = destination.uri;
    }
    delete() {
      mockDeleted.push(this.uri);
    }
  }
  class MockDirectory {
    list() {
      return [];
    }
  }
  return { File: MockFile, Directory: MockDirectory, Paths: { document: 'file:///doc' } };
});

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({ data: { session: { user: { id: 'user-1' } } } })),
    },
  },
}));

jest.mock('@react-native-community/netinfo', () => ({
  fetch: jest.fn(async () => ({ isConnected: true })),
  addEventListener: jest.fn(() => () => {}),
}));

jest.mock('@/features/parsing/api', () => ({
  transcribeAudio: jest.fn(),
  parseTranscript: jest.fn(),
  isNetworkFailure: jest.fn(
    (e: unknown) => Boolean(e && (e as { network?: boolean }).network === true)
  ),
}));

jest.mock('@/features/entries/saveEntry', () => ({
  saveEntry: jest.fn(async () => ({ id: 'entry-1', inserted: true })),
}));

jest.mock('@/features/entries/queries', () => ({ entriesKey: ['entries'] }));

type Store = typeof import('@/features/outbox/outboxStore');
type Outbox = typeof import('@/features/outbox/useOutbox');

let store: Store;
let outbox: Outbox;
let api: { transcribeAudio: jest.Mock; parseTranscript: jest.Mock };
let saveEntryMock: jest.Mock;
let getSessionMock: jest.Mock;

const PARSED = {
  is_loggable: true,
  sensitive: false,
  logs: [],
  mood_score: null,
  mood_labels: [],
  polished_text: 'parsed words',
  reflection: '',
};

const CONFIRMED_PAYLOAD = {
  clientId: 'stable-key',
  transcript: 'raw',
  polishedText: 'Polished.',
  moodScore: null,
  moodLabels: [],
  logs: [],
  source: 'text' as const,
  sensitive: false,
  modelMeta: {},
  capturedAt: 99,
  timezone: 'America/Chicago',
};

function networkError(): Error {
  return Object.assign(new Error('offline'), { network: true });
}

beforeEach(() => {
  jest.resetModules();
  jest.useFakeTimers();
  jest.setSystemTime(new Date(2026, 7, 23, 12, 0));
  mockDeleted.length = 0;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  store = require('@/features/outbox/outboxStore');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  outbox = require('@/features/outbox/useOutbox');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  api = require('@/features/parsing/api');
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  saveEntryMock = require('@/features/entries/saveEntry').saveEntry;
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  getSessionMock = require('@/lib/supabase').supabase.auth.getSession;
});

afterEach(() => {
  jest.useRealTimers();
});

describe('happy path', () => {
  it('EC10: transcribes, deletes the audio once the transcript is safe, parses to ready', async () => {
    api.transcribeAudio.mockResolvedValue('spoken words');
    api.parseTranscript.mockResolvedValue({ parsed: PARSED, model: 'm', latencyMs: 5 });
    await store.enqueueVoice('file:///cache/a.m4a', 5_000, 1);
    await outbox.drainOutbox();
    const [item] = store.getOutboxItems();
    expect(item.status).toBe('ready');
    expect(item.text).toBe('spoken words');
    expect(item.audioPath).toBeUndefined(); // W60: audio served its purpose
    expect(mockDeleted).toHaveLength(1);
    // W22: parse resolved against the stored capture time and zone.
    expect(api.parseTranscript).toHaveBeenCalledWith('spoken words', 1, item.timezone);
  });

  it('an opted-in take (audit B2 / EC10) survives transcription under outbox custody', async () => {
    api.transcribeAudio.mockResolvedValue('spoken words');
    api.parseTranscript.mockResolvedValue({ parsed: PARSED, model: 'm', latencyMs: 5 });
    await store.enqueueVoice('file:///cache/a.m4a', 5_000, 1, true);
    const movedTo = store.getOutboxItems()[0].audioPath;
    await outbox.drainOutbox();
    const [item] = store.getOutboxItems();
    expect(item.status).toBe('ready');
    // Exact-path assertion (qa gate): the SAME file enqueueVoice moved,
    // not any truthy string a clobbering drain might leave behind.
    expect(item.audioPath).toBe(movedTo);
    expect(item.audioPath).toMatch(/^file:\/\/\/doc\/ob-.*\.m4a$/);
    expect(mockDeleted).toHaveLength(0);
  });
});

describe('empty transcript is retryable (B9)', () => {
  it('EC10: keeps the audio, takes one strike, schedules a backoff — never deletes', async () => {
    api.transcribeAudio.mockResolvedValue('   ');
    await store.enqueueVoice('file:///cache/a.m4a', 5_000, 1);
    await outbox.drainOutbox();
    const [item] = store.getOutboxItems();
    expect(item.status).toBe('pending');
    expect(item.failures).toBe(1);
    expect(item.nextAttemptAt).toBeGreaterThan(Date.now());
    expect(item.audioPath).toBeDefined(); // the only copy of the words survives
    expect(mockDeleted).toHaveLength(0);
  });
});

describe('backoff (reliability gate)', () => {
  it('EC10: an event burst cannot burn strikes — the item waits out its delay', async () => {
    api.transcribeAudio.mockRejectedValue(new Error('server 500'));
    await store.enqueueVoice('file:///cache/a.m4a', 5_000, 1);
    await outbox.drainOutbox(); // strike 1 → nextAttemptAt = +30s
    await outbox.drainOutbox(); // immediate re-fire: must be skipped
    await outbox.drainOutbox();
    expect(api.transcribeAudio).toHaveBeenCalledTimes(1);
    expect(store.getOutboxItems()[0].failures).toBe(1);
    jest.setSystemTime(new Date(Date.now() + 31_000));
    await outbox.drainOutbox(); // strike 2 after the delay
    expect(api.transcribeAudio).toHaveBeenCalledTimes(2);
    expect(store.getOutboxItems()[0].failures).toBe(2);
  });
});

describe('three strikes → stuck (B23)', () => {
  it('EC10: parks an untranscribable voice item visibly, audio intact', async () => {
    api.transcribeAudio.mockRejectedValue(new Error('server 500'));
    await store.enqueueVoice('file:///cache/a.m4a', 5_000, 1);
    for (let i = 0; i < 3; i++) {
      await outbox.drainOutbox();
      jest.setSystemTime(new Date(Date.now() + 120_000));
    }
    const [item] = store.getOutboxItems();
    expect(item.status).toBe('stuck');
    expect(item.failures).toBe(3);
    expect(item.audioPath).toBeDefined(); // deletion is the user's call
    expect(mockDeleted).toHaveLength(0);
  });
});

describe('network failures take no strike (W24)', () => {
  it('EC10: leaves the item untouched and stops the pass', async () => {
    api.transcribeAudio.mockRejectedValue(networkError());
    await store.enqueueVoice('file:///cache/a.m4a', 5_000, 1);
    await outbox.drainOutbox();
    const [item] = store.getOutboxItems();
    expect(item.status).toBe('pending');
    expect(item.failures ?? 0).toBe(0);
    expect(item.nextAttemptAt).toBeUndefined();
  });
});

describe('stale-snapshot regression (reliability gate BLOCK)', () => {
  it('EC10: a transcript persisted mid-pass degrades to a reviewable draft, never to stuck', async () => {
    api.transcribeAudio.mockResolvedValue('recovered words');
    api.parseTranscript.mockRejectedValue(new Error('parse 500'));
    await store.enqueueVoice('file:///cache/a.m4a', 5_000, 1);
    const [before] = store.getOutboxItems();
    await store.updateItem(before.id, { failures: 2 }); // two prior strikes
    await outbox.drainOutbox(); // STT succeeds, parse throws → 3rd strike
    const [item] = store.getOutboxItems();
    // The loop's snapshot lacked the just-persisted transcript; only a fresh
    // read can see it. Stuck would offer to delete recoverable words.
    expect(item.status).toBe('ready');
    expect(item.parsed?.polished_text).toBe('recovered words');
    expect(item.model).toBe('fallback');
  });
});

describe('re-entrancy (EC17)', () => {
  it('EC10: a second drain during the first is a no-op', async () => {
    let release!: (v: string) => void;
    api.transcribeAudio.mockReturnValue(new Promise<string>((r) => (release = r)));
    api.parseTranscript.mockResolvedValue({ parsed: PARSED, model: 'm', latencyMs: 5 });
    await store.enqueueVoice('file:///cache/a.m4a', 5_000, 1);
    const first = outbox.drainOutbox();
    const second = outbox.drainOutbox(); // must bail on the in-flight guard
    release('words');
    await Promise.all([first, second]);
    expect(api.transcribeAudio).toHaveBeenCalledTimes(1);
  });
});

describe('confirmed payloads (W25 + B4)', () => {
  it('EC10: saves verbatim (owner-stamped), removes the item, and reports the save', async () => {
    const onEntrySaved = jest.fn();
    await store.enqueueConfirmed(CONFIRMED_PAYLOAD);
    await outbox.drainOutbox({ onEntrySaved });
    expect(saveEntryMock).toHaveBeenCalledWith({
      ...CONFIRMED_PAYLOAD,
      expectedUserId: 'user-1',
    });
    expect(onEntrySaved).toHaveBeenCalledTimes(1);
    expect(store.getOutboxItems()).toHaveLength(0);
  });

  it("EC10: NEVER writes another identity's leftovers — removed, never saved", async () => {
    await store.enqueueConfirmed(CONFIRMED_PAYLOAD); // enqueued as user-1
    getSessionMock.mockResolvedValue({ data: { session: { user: { id: 'user-2' } } } });
    await outbox.drainOutbox();
    // A cross-identity leftover means clearOutbox raced a kill: the drain
    // finishes that clear (audit B4) instead of leaving a stuck chip.
    expect(saveEntryMock).not.toHaveBeenCalled();
    expect(store.getOutboxItems()).toHaveLength(0);
  });

  it('EC10: a MID-DRAIN sign-out cannot leak the payload into the next account (re-verify gate)', async () => {
    // First item blocks on a slow upload; the identity switch lands DURING
    // that await — deterministically after the top-of-pass session check has
    // already read user-1 — and the loop's stale snapshot then reaches the
    // confirmed item. Only the live re-check can catch this.
    let release!: (v: string) => void;
    api.parseTranscript.mockResolvedValue({ parsed: PARSED, model: 'm', latencyMs: 5 });
    const uploadStarted = new Promise<void>((started) => {
      api.transcribeAudio.mockImplementation(() => {
        getSessionMock.mockResolvedValue({
          data: { session: { user: { id: 'user-2' } } },
        });
        started();
        return new Promise<string>((r) => (release = r));
      });
    });
    await store.enqueueVoice('file:///cache/a.m4a', 5_000, 1);
    await store.enqueueConfirmed(CONFIRMED_PAYLOAD);
    const pass = outbox.drainOutbox();
    await uploadStarted;
    release('words');
    await pass;
    expect(saveEntryMock).not.toHaveBeenCalled();
    const confirmed = store.getOutboxItems().find((i) => i.kind === 'confirmed');
    expect(confirmed?.status).toBe('pending'); // skipped, no strike, no removal mid-race
  });

  it('EC10: waits (no strike) when there is no session at all', async () => {
    await store.enqueueConfirmed(CONFIRMED_PAYLOAD);
    getSessionMock.mockResolvedValue({ data: { session: null } });
    await outbox.drainOutbox();
    expect(saveEntryMock).not.toHaveBeenCalled();
    expect(store.getOutboxItems()[0].status).toBe('pending');
  });
});

describe('clock-skew sanitation (re-verify gate)', () => {
  it('EC10: treats an absurdly future nextAttemptAt as due now, not as a decades-long park', async () => {
    api.transcribeAudio.mockResolvedValue('words');
    api.parseTranscript.mockResolvedValue({ parsed: PARSED, model: 'm', latencyMs: 5 });
    await store.enqueueVoice('file:///cache/a.m4a', 5_000, 1);
    const [item] = store.getOutboxItems();
    // A strike taken under a wrong RTC (year-2050 clock), then NTP corrects.
    await store.updateItem(item.id, { nextAttemptAt: Date.now() + 10 ** 12 });
    await outbox.drainOutbox();
    expect(api.transcribeAudio).toHaveBeenCalledTimes(1);
    expect(store.getOutboxItems()[0].status).toBe('ready');
  });
});
