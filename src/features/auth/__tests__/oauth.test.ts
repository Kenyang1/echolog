// Pins the Apple sign-in data-minimization contract (audit 2026-09-03 NB7):
// docs/store/data-safety.md declares Email-only collection, so the sheet must
// request EMAIL and nothing else, and only the identityToken may reach
// Supabase. A re-added FULL_NAME scope or a widened payload falsifies a
// signed store declaration — these tests make that a red suite, not a
// silent drift.
//
// Tagged EC- (SPEC §9 invariant, same convention as api.test.ts): SPEC §10
// EC18 (anonymous reinstall) stays honestly UNCOVERED — appleAuth replaces
// the session and cannot satisfy it.

const mockSignInAsync = jest.fn();
const mockSignInWithIdToken = jest.fn();

jest.mock('expo-apple-authentication', () => ({
  AppleAuthenticationScope: { FULL_NAME: 0, EMAIL: 1 },
  signInAsync: (...args: unknown[]) => mockSignInAsync(...args),
}));

jest.mock('expo-auth-session', () => ({
  makeRedirectUri: () => 'echolog://redirect',
}));

jest.mock('expo-auth-session/build/QueryParams', () => ({
  getQueryParams: jest.fn(),
}));

jest.mock('expo-web-browser', () => ({
  maybeCompleteAuthSession: jest.fn(),
  openAuthSessionAsync: jest.fn(),
}));

jest.mock('@/lib/supabase', () => ({
  supabase: {
    auth: {
      signInWithIdToken: (...args: unknown[]) => mockSignInWithIdToken(...args),
    },
  },
}));

// eslint-disable-next-line import/first
import { AppleAuthenticationScope } from 'expo-apple-authentication';

// eslint-disable-next-line import/first
import { appleAuth, OAuthCanceled } from '@/features/auth/oauth';
// eslint-disable-next-line import/first
import { t } from '@/locales/i18n';

// Every field the real AppleAuthenticationCredential carries, so that
// forwarding ANY of them (not just email/name) trips the strict payload
// assertion below. `user` is Apple's stable subject id — an identifier the
// data-safety form does not declare as sent to Supabase alongside the token.
const fullCredential = {
  user: 'apple-sub-000',
  state: null,
  fullName: { givenName: 'A', familyName: 'B' },
  email: 'person@example.com',
  realUserStatus: 2,
  identityToken: 'tok-123',
  authorizationCode: 'code-abc',
};

beforeEach(() => {
  mockSignInAsync.mockReset();
  mockSignInWithIdToken.mockReset();
});

describe('EC-: appleAuth data minimization (SPEC §9.4, data-safety.md Email row)', () => {
  it('EC-: requests the EMAIL scope only — FULL_NAME must never be in the sheet', async () => {
    mockSignInAsync.mockResolvedValue(fullCredential);
    mockSignInWithIdToken.mockResolvedValue({ error: null });

    await appleAuth();

    expect(mockSignInAsync).toHaveBeenCalledTimes(1);
    const request = mockSignInAsync.mock.calls[0][0] as {
      requestedScopes: number[];
    };
    expect(request.requestedScopes).toEqual([AppleAuthenticationScope.EMAIL]);
    expect(request.requestedScopes).not.toContain(AppleAuthenticationScope.FULL_NAME);
  });

  it('EC-: exactly {provider, token} reaches Supabase — no other credential field ever does', async () => {
    mockSignInAsync.mockResolvedValue(fullCredential);
    mockSignInWithIdToken.mockResolvedValue({ error: null });

    await appleAuth();

    expect(mockSignInWithIdToken).toHaveBeenCalledTimes(1);
    // toStrictEqual: an undefined-valued extra key (e.g. a forwarded field
    // absent from a slimmer fixture) would pass toEqual — strict fails it.
    expect(mockSignInWithIdToken.mock.calls[0][0]).toStrictEqual({
      provider: 'apple',
      token: 'tok-123',
    });
    const wire = JSON.stringify(mockSignInWithIdToken.mock.calls);
    expect(wire).not.toContain('person@example.com');
    expect(wire).not.toContain('apple-sub-000');
    expect(wire).not.toContain('code-abc');
  });

  it('EC-: a missing identityToken throws the honest noTokens error and never calls Supabase', async () => {
    mockSignInAsync.mockResolvedValue({ ...fullCredential, identityToken: null });

    await expect(appleAuth()).rejects.toThrow(t('auth.oauth.noTokens'));
    expect(mockSignInWithIdToken).not.toHaveBeenCalled();
  });

  it('EC-: user cancellation maps to OAuthCanceled, not a scary error', async () => {
    mockSignInAsync.mockRejectedValue(
      Object.assign(new Error('canceled'), { code: 'ERR_REQUEST_CANCELED' })
    );

    await expect(appleAuth()).rejects.toBeInstanceOf(OAuthCanceled);
    expect(mockSignInWithIdToken).not.toHaveBeenCalled();
  });

  it('EC-: a non-canceled native failure passes through — it must NOT be swallowed as a cancel', async () => {
    mockSignInAsync.mockRejectedValue(
      Object.assign(new Error('boom'), { code: 'ERR_INVALID_RESPONSE' })
    );

    const failure = await appleAuth().then(
      () => {
        throw new Error('appleAuth should have rejected');
      },
      (e: unknown) => e
    );
    expect(failure).toBeInstanceOf(Error);
    expect((failure as Error).message).toBe('boom');
    expect(failure).not.toBeInstanceOf(OAuthCanceled);
    expect(mockSignInWithIdToken).not.toHaveBeenCalled();
  });

  it('EC-: a Supabase rejection surfaces its message instead of being swallowed', async () => {
    mockSignInAsync.mockResolvedValue(fullCredential);
    mockSignInWithIdToken.mockResolvedValue({ error: { message: 'token expired' } });

    await expect(appleAuth()).rejects.toThrow('token expired');
  });
});
