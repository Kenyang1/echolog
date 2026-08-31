// Export honesty (audit W10 both halves + B5): the payload carries the
// profile row, the plaintext file NEVER outlives the share interaction, and
// account deletion sweeps every export — matching files only. These are the
// two §9 deletion paths the qa gate flagged as unasserted.

const mockDeleted: string[] = [];
const mockDirListing: unknown[] = [];
const mockShare = jest.fn(async (..._args: unknown[]) => {
  void _args;
});
const mockIsAvailable = jest.fn(async () => true);
const mockWritten: string[] = [];

jest.mock('expo-file-system', () => {
  class MockFile {
    uri: string;
    exists = false;
    constructor(...parts: (string | { uri: string })[]) {
      this.uri = parts.map((p) => (typeof p === 'string' ? p : p.uri)).join('/');
    }
    create() {}
    write(content: string) {
      mockWritten.push(content);
    }
    delete() {
      mockDeleted.push(this.uri);
    }
  }
  class MockDirectory {
    constructor(..._parts: unknown[]) {
      void _parts;
    }
    list() {
      return mockDirListing;
    }
  }
  return { File: MockFile, Directory: MockDirectory, Paths: { document: 'file:///doc' } };
});

jest.mock('expo-sharing', () => ({
  isAvailableAsync: () => mockIsAvailable(),
  shareAsync: (...args: unknown[]) => mockShare(...args),
}));

const mockTables: Record<string, unknown> = {};

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      getSession: jest.fn(async () => ({
        data: { session: { user: { id: 'user-1', email: 'me@example.com' } } },
      })),
    },
    from: jest.fn((table: string) => {
      const result = { data: mockTables[table] ?? [], error: null };
      const thenable = {
        order: () => thenable,
        select: () => thenable,
        maybeSingle: async () => ({ data: mockTables[table] ?? null, error: null }),
        then: (resolve: (v: typeof result) => void) => resolve(result),
      };
      return { select: () => thenable };
    }),
  },
}));

// Imports follow the mock declarations (hoisted factories close over them).
// eslint-disable-next-line import/first
import { deleteExportFiles, exportData } from '@/features/settings/exportData';

beforeEach(() => {
  mockDeleted.length = 0;
  mockDirListing.length = 0;
  mockWritten.length = 0;
  mockShare.mockReset().mockResolvedValue(undefined);
  mockIsAvailable.mockReset().mockResolvedValue(true);
  mockTables.entries = [{ id: 'e1' }];
  mockTables.logs = [{ id: 'l1' }];
  mockTables.reflections = [{ id: 'r1' }];
  mockTables.profiles = { id: 'user-1', keep_audio: true };
});

describe('exportData (EC- / SPEC §9.6)', () => {
  it('EC-: includes the profile row and format_version 2 — "all of it" (W10)', async () => {
    await exportData();
    const payload = JSON.parse(mockWritten[0]);
    expect(payload.format_version).toBe(2);
    expect(payload.profile).toEqual({ id: 'user-1', keep_audio: true });
    expect(payload.entries).toEqual([{ id: 'e1' }]);
    expect(payload.logs).toEqual([{ id: 'l1' }]);
    expect(payload.reflections).toEqual([{ id: 'r1' }]);
    expect(payload.account.id).toBe('user-1');
  });

  it('EC-: deletes the file after a completed share (W10)', async () => {
    await exportData();
    expect(mockDeleted.some((uri) => /echolog-export-.*\.json$/.test(uri))).toBe(true);
  });

  it('EC-: deletes the file even when the share throws', async () => {
    mockShare.mockRejectedValue(new Error('cancelled weirdly'));
    await expect(exportData()).rejects.toThrow();
    expect(mockDeleted.some((uri) => /echolog-export-.*\.json$/.test(uri))).toBe(true);
  });

  it('EC-: deletes the file when sharing is unavailable', async () => {
    mockIsAvailable.mockResolvedValue(false);
    await expect(exportData()).rejects.toThrow();
    expect(mockDeleted.some((uri) => /echolog-export-.*\.json$/.test(uri))).toBe(true);
  });
});

describe('deleteExportFiles (audit B5)', () => {
  it('EC-: deletes matching exports and ONLY matching exports', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { File } = require('expo-file-system');
    mockDirListing.push(new File('file:///doc/echolog-export-2026-08-23.json'));
    mockDirListing.push(new File('file:///doc/echolog-export-2026-08-01.json'));
    mockDirListing.push(new File('file:///doc/ob-keep-take.m4a')); // must survive
    mockDirListing.push(new File('file:///doc/unrelated.json')); // must survive
    deleteExportFiles();
    expect(mockDeleted.sort()).toEqual([
      'file:///doc/echolog-export-2026-08-01.json',
      'file:///doc/echolog-export-2026-08-23.json',
    ]);
  });

  it('EC-: is a no-op when the listing fails', () => {
    // eslint-disable-next-line @typescript-eslint/no-require-imports
    const { Directory } = require('expo-file-system');
    jest.spyOn(Directory.prototype, 'list').mockImplementation(() => {
      throw new Error('io');
    });
    expect(() => deleteExportFiles()).not.toThrow();
    expect(mockDeleted).toHaveLength(0);
    jest.restoreAllMocks();
  });
});
