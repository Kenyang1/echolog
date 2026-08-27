// The keep_audio upload path (audit B1/B2): a kept take uploads to the
// owner-scoped path and stamps entries.audio_path — and the LOCAL file is
// deleted on every outcome, success or failure. Failing to retain degrades
// to the privacy-safe default; audio lingering untracked on disk does not.

const mockDeleted: string[] = [];
const mockUpload = jest.fn();
const mockUpdateEq = jest.fn(async () => ({ error: null }));

jest.mock('expo-file-system', () => {
  class MockFile {
    uri: string;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    async bytes() {
      if (this.uri.includes('unreadable')) throw new Error('gone');
      return new Uint8Array([1, 2, 3]);
    }
    delete() {
      mockDeleted.push(this.uri);
    }
  }
  return { File: MockFile };
});

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({ data: { session: { user: { id: 'user-1' } } } })),
    },
    storage: { from: jest.fn(() => ({ upload: mockUpload })) },
    from: jest.fn(() => ({ update: jest.fn(() => ({ eq: mockUpdateEq })) })),
  },
}));

// Imports must follow the mock-state declarations above: the hoisted
// factories close over the mock* variables, which would hit the TDZ if the
// modules loaded first.
// eslint-disable-next-line import/first
import { audioStoragePath, retainAudio } from '@/features/entries/audioRetention';
// eslint-disable-next-line import/first
import { supabase } from '@/lib/supabase';

const getSessionMock = supabase.auth.getSession as jest.Mock;

beforeEach(() => {
  mockDeleted.length = 0;
  mockUpload.mockReset().mockResolvedValue({ error: null });
  mockUpdateEq.mockClear();
  getSessionMock.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
});

describe('audioStoragePath', () => {
  it('is the owner-scoped shape the storage policy enforces', () => {
    expect(audioStoragePath('user-1', 'entry-9')).toBe('user-1/entry-9.m4a');
  });
});

describe('retainAudio', () => {
  it('uploads to the owner path, stamps audio_path, deletes the local file', async () => {
    await retainAudio('entry-9', 'file:///doc/ob-take.m4a');
    expect(mockUpload).toHaveBeenCalledWith(
      'user-1/entry-9.m4a',
      expect.any(Uint8Array),
      expect.objectContaining({ contentType: 'audio/mp4', upsert: true })
    );
    expect(mockUpdateEq).toHaveBeenCalledWith('id', 'entry-9');
    expect(mockDeleted).toEqual(['file:///doc/ob-take.m4a']);
  });

  it('a failed upload still deletes the local file and never stamps audio_path', async () => {
    mockUpload.mockResolvedValue({ error: { message: 'quota' } });
    await retainAudio('entry-9', 'file:///doc/ob-take.m4a');
    expect(mockUpdateEq).not.toHaveBeenCalled();
    expect(mockDeleted).toEqual(['file:///doc/ob-take.m4a']);
  });

  it('an unreadable file still ends deleted (best-effort, no throw)', async () => {
    await expect(retainAudio('entry-9', 'file:///doc/unreadable.m4a')).resolves.toBeUndefined();
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockDeleted).toEqual(['file:///doc/unreadable.m4a']);
  });

  it('no session → no upload, local file still deleted', async () => {
    getSessionMock.mockResolvedValue({ data: { session: null } });
    await retainAudio('entry-9', 'file:///doc/ob-take.m4a');
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockDeleted).toEqual(['file:///doc/ob-take.m4a']);
  });
});
