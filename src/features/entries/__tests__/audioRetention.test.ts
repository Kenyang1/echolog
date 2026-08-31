// The keep_audio upload path (audit B1/B2 + the privacy-gate identity
// BLOCK): a kept take uploads only when the LIVE session still is the entry's
// owner, the audio_path stamp must actually land (or the object is removed),
// and the LOCAL file is deleted on every outcome. Failing to retain degrades
// to the privacy-safe default; audio lingering untracked does not.

const mockDeleted: string[] = [];
const mockUpload = jest.fn();
const mockRemove = jest.fn(async () => ({ data: [], error: null }));
const mockUpdate = jest.fn();
const mockUpdateEq = jest.fn();
const mockUpdateSelect = jest.fn();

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
    storage: { from: jest.fn(() => ({ upload: mockUpload, remove: mockRemove })) },
    from: jest.fn(() => ({ update: mockUpdate })),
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
  mockRemove.mockClear();
  // Rows-returned contract (re-verify gate): the stamp is judged by the
  // selected rows, never by a count header a 204 might omit.
  mockUpdateSelect.mockReset().mockResolvedValue({ data: [{ id: 'entry-9' }], error: null });
  mockUpdateEq.mockReset().mockReturnValue({ select: mockUpdateSelect });
  mockUpdate.mockReset().mockReturnValue({ eq: mockUpdateEq });
  getSessionMock.mockResolvedValue({ data: { session: { user: { id: 'user-1' } } } });
});

describe('audioStoragePath', () => {
  it('EC-: is the {user_id}/{entry_id}.m4a shape — the single client-side source of it', () => {
    // (The storage policy enforcing this shape is SQL, not jest-reachable;
    // this pins the one place the client constructs it.)
    expect(audioStoragePath('user-1', 'entry-9')).toBe('user-1/entry-9.m4a');
  });
});

describe('retainAudio', () => {
  it('EC-: uploads to the OWNER path, stamps audio_path with that exact path, deletes local', async () => {
    await retainAudio('entry-9', 'file:///doc/ob-keep-take.m4a', 'user-1');
    expect(mockUpload).toHaveBeenCalledWith(
      'user-1/entry-9.m4a',
      expect.any(Uint8Array),
      expect.objectContaining({ contentType: 'audio/mp4', upsert: true })
    );
    // Payload capture (qa gate): the stamped VALUE must be the storage path,
    // not the local uri or another column.
    expect(mockUpdate).toHaveBeenCalledWith({ audio_path: 'user-1/entry-9.m4a' });
    expect(mockUpdateEq).toHaveBeenCalledWith('id', 'entry-9');
    expect(mockUpdateSelect).toHaveBeenCalledWith('id');
    expect(mockRemove).not.toHaveBeenCalled();
    expect(mockDeleted).toEqual(['file:///doc/ob-keep-take.m4a']);
  });

  it("EC-: NEVER uploads under a session that isn't the owner (privacy gate BLOCK)", async () => {
    getSessionMock.mockResolvedValue({ data: { session: { user: { id: 'user-2' } } } });
    await retainAudio('entry-9', 'file:///doc/ob-keep-take.m4a', 'user-1');
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockDeleted).toEqual(['file:///doc/ob-keep-take.m4a']);
  });

  it('EC-: removes the uploaded object when the stamp does not land (0 rows)', async () => {
    mockUpdateSelect.mockResolvedValue({ data: [], error: null });
    await retainAudio('entry-9', 'file:///doc/ob-keep-take.m4a', 'user-1');
    // Entry deleted mid-upload (or refused): an unreferenced object must
    // not linger server-side.
    expect(mockRemove).toHaveBeenCalledWith(['user-1/entry-9.m4a']);
    expect(mockDeleted).toEqual(['file:///doc/ob-keep-take.m4a']);
  });

  it('EC-: a failed upload stamps nothing and still deletes the local file', async () => {
    mockUpload.mockResolvedValue({ error: { message: 'quota' } });
    await retainAudio('entry-9', 'file:///doc/ob-keep-take.m4a', 'user-1');
    expect(mockUpdate).not.toHaveBeenCalled();
    expect(mockDeleted).toEqual(['file:///doc/ob-keep-take.m4a']);
  });

  it('EC-: an unreadable file still ends deleted (best-effort, no throw)', async () => {
    await expect(
      retainAudio('entry-9', 'file:///doc/unreadable.m4a', 'user-1')
    ).resolves.toBeUndefined();
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockDeleted).toEqual(['file:///doc/unreadable.m4a']);
  });

  it('EC-: no session → no upload, local file still deleted', async () => {
    getSessionMock.mockResolvedValue({ data: { session: null } });
    await retainAudio('entry-9', 'file:///doc/ob-keep-take.m4a', 'user-1');
    expect(mockUpload).not.toHaveBeenCalled();
    expect(mockDeleted).toEqual(['file:///doc/ob-keep-take.m4a']);
  });
});
