import type { Session } from '@supabase/supabase-js';
import { useQueryClient } from '@tanstack/react-query';
import {
  createContext,
  useContext,
  useEffect,
  useRef,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';

import { clearOutbox } from '@/features/outbox/outboxStore';
import { loadKeepAudioCache, setKeepAudioCache } from '@/features/settings/keepAudio';
import { getDeviceTimezone } from '@/lib/dates';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';
import { t } from '@/locales/i18n';

export type AuthState =
  | { status: 'loading'; session: null }
  | { status: 'unconfigured'; session: null }
  | { status: 'error'; session: null; message: string }
  | { status: 'ready'; session: Session };

const AuthContext = createContext<AuthState>({ status: 'loading', session: null });

export function useAuth(): AuthState {
  return useContext(AuthContext);
}

/** True while the session belongs to an un-linked anonymous user. */
export function useIsAnonymous(): boolean {
  const auth = useAuth();
  return auth.status === 'ready' && (auth.session.user.is_anonymous ?? false);
}

/** Ensures a session always exists: anonymous on first launch, a fresh
 *  anonymous one after sign-out, and the permanent one once linked. The
 *  profile row's timezone is kept current for every identity. */
export function AuthProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<AuthState>({ status: 'loading', session: null });
  const queryClient = useQueryClient();
  const lastUserIdRef = useRef<string | null>(null);

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setState({ status: 'unconfigured', session: null });
      return;
    }

    let cancelled = false;

    // Offline cold start (privacy gate): restore the last-known keep_audio
    // opt-in before any capture can happen; server truth overwrites below.
    void loadKeepAudioCache();

    const ensureProfile = async (session: Session) => {
      const { data, error } = await supabase
        .from('profiles')
        .upsert({ id: session.user.id, timezone: getDeviceTimezone() })
        .select('keep_audio')
        .single();
      if (error) throw error;
      // Seed the capture pipeline's mirror of the opt-in (audit B2) — this
      // runs at boot and on every identity change, so module code can read
      // the flag without a React context.
      setKeepAudioCache(Boolean((data as { keep_audio?: boolean } | null)?.keep_audio));
    };

    const bootstrapAnonymous = async () => {
      const { data, error } = await supabase.auth.signInAnonymously();
      if (error) throw error;
      if (!data.session) throw new Error(t('errors.authNoSession'));
      await ensureProfile(data.session);
      return data.session;
    };

    (async () => {
      try {
        const {
          data: { session: existing },
        } = await supabase.auth.getSession();

        const session = existing ?? (await bootstrapAnonymous());
        if (existing) await ensureProfile(existing);
        lastUserIdRef.current = session.user.id;
        if (!cancelled) setState({ status: 'ready', session });
      } catch (e) {
        if (!cancelled) {
          setState({
            status: 'error',
            session: null,
            message: e instanceof Error ? e.message : String(e),
          });
        }
      }
    })();

    const {
      data: { subscription },
    } = supabase.auth.onAuthStateChange((event, session) => {
      if (event === 'SIGNED_OUT' || (!session && event !== 'INITIAL_SESSION')) {
        // The app never runs session-less: boot a fresh anonymous identity.
        // The outbox goes with the departing user (audit B4/B5): queued words
        // — including confirmed payloads — must never drain into, or linger
        // for, whoever holds this phone next. This single hook covers every
        // sign-out path (settings, account deletion, session revocation).
        void clearOutbox();
        queryClient.clear();
        lastUserIdRef.current = null;
        setState({ status: 'loading', session: null });
        bootstrapAnonymous()
          .then((fresh) => {
            lastUserIdRef.current = fresh.user.id;
            if (!cancelled) setState({ status: 'ready', session: fresh });
          })
          .catch((e) => {
            if (!cancelled) {
              setState({
                status: 'error',
                session: null,
                message: e instanceof Error ? e.message : String(e),
              });
            }
          });
        return;
      }
      if (session) {
        // Identity switch (anonymous → signed-in account): drop the previous
        // user's cached entries so nothing leaks across identities. Note the
        // anonymous→email CONVERSION keeps the same id and does not land here,
        // so a converting user's queued words survive — only a genuine switch
        // clears them (audit B4).
        if (lastUserIdRef.current && lastUserIdRef.current !== session.user.id) {
          void clearOutbox();
          queryClient.clear();
          // Drop the keep_audio mirror to the safe direction SYNCHRONOUSLY
          // (privacy audit): ensureProfile below is un-awaited, and for that
          // round trip the previous user's opt-in must not retain the new
          // user's audio. The profile seed then restores the real value.
          setKeepAudioCache(false);
          ensureProfile(session).catch(() => {});
        }
        lastUserIdRef.current = session.user.id;
        setState({ status: 'ready', session });
      }
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, [queryClient]);

  // Supabase recommends pausing token auto-refresh while backgrounded.
  useEffect(() => {
    if (!isSupabaseConfigured) return;
    supabase.auth.startAutoRefresh();
    const sub = AppState.addEventListener('change', (appState) => {
      if (appState === 'active') supabase.auth.startAutoRefresh();
      else supabase.auth.stopAutoRefresh();
    });
    return () => {
      sub.remove();
      supabase.auth.stopAutoRefresh();
    };
  }, []);

  return <AuthContext.Provider value={state}>{children}</AuthContext.Provider>;
}
