// Kept-take custody helpers (audit B1 + the privacy/qa cache-orphan gates).

const mockMoved: string[] = [];
const mockDeleted: string[] = [];

// Importing the REAL sweep pattern pulls in the outbox store's dependency
// chain — mock its storage/auth edges.
jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);
jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    auth: { getSession: jest.fn(async () => ({ data: { session: null } })) },
  },
}));

jest.mock('expo-file-system', () => {
  class MockFile {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    move(destination: MockFile) {
      if (this.uri.includes('unmovable')) throw new Error('locked');
      mockMoved.push(`${this.uri} -> ${destination.uri}`);
      this.uri = destination.uri;
    }
    delete() {
      if (this.uri.includes('undeletable')) throw new Error('locked');
      mockDeleted.push(this.uri);
    }
  }
  return { File: MockFile, Paths: { document: 'file:///doc' } };
});

// eslint-disable-next-line import/first
import { OUTBOX_AUDIO_PATTERN } from '@/features/outbox/outboxStore';
// eslint-disable-next-line import/first
import { discardRecording, stashKeptTake } from '@/features/recording/audioFiles';

beforeEach(() => {
  mockMoved.length = 0;
  mockDeleted.length = 0;
});

describe('discardRecording (audit B1)', () => {
  it('EC-: deletes and never throws — even on a locked file', () => {
    discardRecording('file:///cache/take.m4a');
    expect(mockDeleted).toEqual(['file:///cache/take.m4a']);
    expect(() => discardRecording('file:///cache/undeletable.m4a')).not.toThrow();
  });
});

describe('stashKeptTake (privacy gate: cache orphans)', () => {
  it("EC-: moves the take into the sweep's ob-* namespace under the document dir", () => {
    const stashed = stashKeptTake('file:///cache/take.m4a');
    expect(stashed).toMatch(/^file:\/\/\/doc\/ob-keep-.*\.m4a$/);
    expect(mockMoved).toHaveLength(1);
    // The REAL sweep pattern (imported, not retyped — qa gate): renaming
    // either side must fail this test.
    expect(OUTBOX_AUDIO_PATTERN.test(stashed)).toBe(true);
  });

  it('EC-: falls back to the original uri when the move fails', () => {
    expect(stashKeptTake('file:///cache/unmovable.m4a')).toBe('file:///cache/unmovable.m4a');
  });
});
