import * as AppleAuthentication from 'expo-apple-authentication';
import { makeRedirectUri } from 'expo-auth-session';
import * as QueryParams from 'expo-auth-session/build/QueryParams';
import * as WebBrowser from 'expo-web-browser';
import { Platform } from 'react-native';

import { supabase } from '@/lib/supabase';
import { t } from '@/locales/i18n';

// OAuth for Expo Go (Supabase native-mobile-deep-linking guide): open the
// provider page in an auth session, catch the redirect, build the session
// from the returned URL. Anonymous users LINK the identity (same user id —
// entries survive); returning users sign in and replace the session.
//
// Requires (Supabase dashboard): Google provider configured, Apple provider
// with host.exp.Exponent in authorized client IDs, redirect URLs allow-listed
// (exp://** for Expo Go, echolog://** for builds), and manual linking enabled.

WebBrowser.maybeCompleteAuthSession();

const redirectTo = makeRedirectUri();

export class OAuthCanceled extends Error {
  constructor() {
    super('canceled');
  }
}

async function createSessionFromUrl(url: string): Promise<void> {
  const { params, errorCode } = QueryParams.getQueryParams(url);
  if (errorCode) throw new Error(errorCode);
  if (typeof params.error_description === 'string' && params.error_description) {
    throw new Error(params.error_description);
  }

  if (typeof params.code === 'string' && params.code) {
    const { error } = await supabase.auth.exchangeCodeForSession(params.code);
    if (error) throw new Error(error.message);
    return;
  }

  const { access_token, refresh_token } = params;
  if (typeof access_token !== 'string' || typeof refresh_token !== 'string') {
    throw new Error(t('auth.oauth.noTokens'));
  }
  const { error } = await supabase.auth.setSession({ access_token, refresh_token });
  if (error) throw new Error(error.message);
}

async function runBrowserFlow(authUrl: string): Promise<void> {
  const result = await WebBrowser.openAuthSessionAsync(authUrl, redirectTo);
  if (result.type !== 'success') throw new OAuthCanceled();
  await createSessionFromUrl(result.url);
}

/** Google for an ANONYMOUS user: links the identity onto the existing user
 *  (same id, data survives). Requires manual linking enabled. */
export async function linkGoogle(): Promise<void> {
  const { data, error } = await supabase.auth.linkIdentity({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw new Error(error.message);
  if (!data?.url) throw new Error(t('auth.oauth.noAuthUrl'));
  await runBrowserFlow(data.url);
  // Pick up the updated user (is_anonymous → false) on this session.
  await supabase.auth.refreshSession();
}

/** Google for a RETURNING user: replaces the session. */
export async function signInGoogle(): Promise<void> {
  const { data, error } = await supabase.auth.signInWithOAuth({
    provider: 'google',
    options: { redirectTo, skipBrowserRedirect: true },
  });
  if (error) throw new Error(error.message);
  if (!data?.url) throw new Error(t('auth.oauth.noAuthUrl'));
  await runBrowserFlow(data.url);
}

export const appleAvailable = Platform.OS === 'ios';

/** Apple via the native sheet (works in Expo Go on iOS — Supabase needs
 *  host.exp.Exponent among the Apple provider's authorized client IDs).
 *  NOTE: supabase-js has no linkIdentityWithIdToken yet, so Apple always
 *  REPLACES the session (callers must show the orphan warning even in
 *  sign-up mode). Revisit when the SDK ships id-token linking. */
export async function appleAuth(): Promise<void> {
  let credential: AppleAuthentication.AppleAuthenticationCredential;
  try {
    credential = await AppleAuthentication.signInAsync({
      // EMAIL only (release gate, App Review 5.1.1(i) data minimization):
      // we pass just the identityToken to Supabase, so requesting FULL_NAME
      // would show a scope in the sign-in sheet that the app then discards.
      requestedScopes: [AppleAuthentication.AppleAuthenticationScope.EMAIL],
    });
  } catch (e) {
    if ((e as { code?: string }).code === 'ERR_REQUEST_CANCELED') throw new OAuthCanceled();
    throw e;
  }
  if (!credential.identityToken) throw new Error(t('auth.oauth.noTokens'));

  const { error } = await supabase.auth.signInWithIdToken({
    provider: 'apple',
    token: credential.identityToken,
  });
  if (error) throw new Error(error.message);
}
