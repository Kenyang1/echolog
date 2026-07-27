import 'react-native-url-polyfill/auto';
import { createClient } from '@supabase/supabase-js';
import { Platform } from 'react-native';

import { LargeSecureStore } from '@/lib/largeSecureStore';

const url = process.env.EXPO_PUBLIC_SUPABASE_URL;
const anonKey = process.env.EXPO_PUBLIC_SUPABASE_ANON_KEY;

/** False until .env has EXPO_PUBLIC_SUPABASE_URL / _ANON_KEY. The app renders
 *  a setup notice instead of crashing, so the shell is demoable without keys. */
export const isSupabaseConfigured = Boolean(url && anonKey);

export const supabase = createClient(
  url ?? 'https://not-configured.supabase.co',
  anonKey ?? 'not-configured',
  {
    auth: {
      // Web falls back to supabase-js's localStorage default.
      ...(Platform.OS === 'web' ? {} : { storage: new LargeSecureStore() }),
      autoRefreshToken: true,
      persistSession: true,
      detectSessionInUrl: false,
    },
  }
);
