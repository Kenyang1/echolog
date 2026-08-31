// The deleteAccount orchestration (qa gate's last open §9 BLOCK): every
// failure must abort BEFORE the local wipe — a server abort can never leave
// the user signed out with their exports deleted and the account alive —
// and success must wipe local copies BEFORE dropping the session.

const mockInvoke = jest.fn();
const mockSignOut = jest.fn(async () => ({ error: null }));
const mockDeleteExportFiles = jest.fn();

jest.mock('@/lib/supabase', () => ({
  isSupabaseConfigured: true,
  supabase: {
    functions: { invoke: (...args: unknown[]) => mockInvoke(...args) },
    auth: {
      signOut: () => mockSignOut(),
      getSession: jest.fn(async () => ({ data: { session: { user: { id: 'user-1' } } } })),
    },
  },
}));

jest.mock('@/features/settings/exportData', () => ({
  deleteExportFiles: () => mockDeleteExportFiles(),
}));

jest.mock('@react-native-async-storage/async-storage', () =>
  // eslint-disable-next-line @typescript-eslint/no-require-imports
  require('@react-native-async-storage/async-storage/jest/async-storage-mock')
);

jest.mock('expo-file-system', () => ({
  File: class {},
  Directory: class {
    list() {
      return [];
    }
  },
  Paths: { document: 'file:///doc' },
}));

// eslint-disable-next-line import/first
import { deleteAccount } from '@/features/settings/profileQueries';
// eslint-disable-next-line import/first
import { t } from '@/locales/i18n';

beforeEach(() => {
  mockInvoke.mockReset();
  mockSignOut.mockClear();
  mockDeleteExportFiles.mockClear();
});

describe('EC-: deleteAccount orchestration (SPEC §9.6)', () => {
  it('EC-: a transport/server error aborts BEFORE any local wipe, with honest copy', async () => {
    mockInvoke.mockResolvedValue({ data: null, error: new Error('non-2xx') });
    await expect(deleteAccount()).rejects.toThrow(t('settings.deleteAccount.serverError'));
    expect(mockDeleteExportFiles).not.toHaveBeenCalled();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('EC-: an ok:false body aborts the same way', async () => {
    mockInvoke.mockResolvedValue({ data: { ok: false, error: 'nope' }, error: null });
    await expect(deleteAccount()).rejects.toThrow(t('settings.deleteAccount.serverError'));
    expect(mockDeleteExportFiles).not.toHaveBeenCalled();
    expect(mockSignOut).not.toHaveBeenCalled();
  });

  it('EC-: success wipes local exports BEFORE dropping the session', async () => {
    mockInvoke.mockResolvedValue({ data: { ok: true }, error: null });
    await expect(deleteAccount()).resolves.toBeUndefined();
    expect(mockDeleteExportFiles).toHaveBeenCalledTimes(1);
    expect(mockSignOut).toHaveBeenCalledTimes(1);
    // Ordering: local wipe while the session still exists — signing out
    // first would hand cleanup to a dead identity.
    expect(mockDeleteExportFiles.mock.invocationCallOrder[0]).toBeLessThan(
      mockSignOut.mock.invocationCallOrder[0]
    );
  });
});
