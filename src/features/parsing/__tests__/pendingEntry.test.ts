import {
  clearPendingEntry,
  getPendingEntry,
  setPendingEntry,
  type PendingEntry,
} from '@/features/parsing/pendingEntry';

// The 1-deep hand-off slot (SPEC edge case 17). Guards live at the four call
// sites; this pins the module contract they guard: one slot, last write wins,
// which is exactly why callers must check before writing.

function mkPending(clientId: string): PendingEntry {
  return {
    clientId,
    transcript: 'words',
    parsed: {
      is_loggable: true,
      sensitive: false,
      logs: [],
      mood_score: null,
      mood_labels: [],
      polished_text: 'words',
      reflection: '',
    },
    model: 'm',
    latencyMs: 0,
    durationMs: 0,
    capturedAt: 1,
    source: 'text',
  };
}

afterEach(() => clearPendingEntry());

describe('pendingEntry slot', () => {
  it('EC17: starts empty and round-trips one entry', () => {
    expect(getPendingEntry()).toBeNull();
    const entry = mkPending('a');
    setPendingEntry(entry);
    expect(getPendingEntry()).toBe(entry);
  });

  it('EC17: is exactly 1-deep: a second write replaces the first (why callers must guard)', () => {
    setPendingEntry(mkPending('first'));
    setPendingEntry(mkPending('second'));
    expect(getPendingEntry()?.clientId).toBe('second');
  });

  it('EC17: clears to empty', () => {
    setPendingEntry(mkPending('a'));
    clearPendingEntry();
    expect(getPendingEntry()).toBeNull();
  });
});
