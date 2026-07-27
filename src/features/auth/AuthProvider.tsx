import type { Session } from '@supabase/supabase-js';
import {
  createContext,
  useContext,
  useEffect,
  useState,
  type PropsWithChildren,
} from 'react';
import { AppState } from 'react-native';

import { getDeviceTimezone } from '@/lib/dates';
import { isSupabaseConfigured, supabase } from '@/lib/supabase';

export type AuthState =
  | { status: 'loading'; session: null }
  | { status: 'unconfigured'; session: null }
  | { status: 'error'; session: null; message: string }
  | { status: 'ready'; session: Session };

const AuthContext = createContext<AuthState>({ status: 'loading', session: null });

export function useAuth(): AuthState {
  return useContext(AuthContext);
}

/** Ensures an anonymous Supabase session exists on first launch and keeps the
 *  profile row's timezone current. Real account linking is Phase 2. */
export function AuthProvider({ children }: PropsWithChildren) {
  const [state, setState] = useState<AuthState>({ status: 'loading', session: null });

  useEffect(() => {
    if (!isSupabaseConfigured) {
      setState({ status: 'unconfigured', session: null });
      return;
    }

    let cancelled = false;

    (async () => {
      try {
        const {
          data: { session: existing },
        } = await supabase.auth.getSession();

        let session = existing;
        if (!session) {
          const { data, error } = await supabase.auth.signInAnonymously();
          if (error) throw error;
          session = data.session;
        }
        if (!session) throw new Error('Supabase returned no session');

        const { error: profileError } = await supabase
          .from('profiles')
          .upsert({ id: session.user.id, timezone: getDeviceTimezone() });
        if (profileError) throw profileError;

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
    } = supabase.auth.onAuthStateChange((_event, session) => {
      if (session) setState({ status: 'ready', session });
    });

    return () => {
      cancelled = true;
      subscription.unsubscribe();
    };
  }, []);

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
