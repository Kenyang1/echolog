import AsyncStorage from '@react-native-async-storage/async-storage';
import { useCallback, useEffect, useState } from 'react';

// Device-local preferences. These describe how the app behaves on THIS
// phone, so they live here rather than in the profile row (which is about
// the person). Echo's tint is the one exception in spirit — but it's
// cosmetic, and keeping it local avoids a round trip on every launch.

export type EchoTint = 'default' | 'violet' | 'teal' | 'amber' | 'coral';

export type Preferences = {
  haptics: boolean;
  echoTint: EchoTint;
};

const DEFAULTS: Preferences = { haptics: true, echoTint: 'default' };
const KEY = 'echolog.preferences.v1';

let cache: Preferences = DEFAULTS;
const listeners = new Set<() => void>();

function notify(): void {
  for (const listener of listeners) listener();
}

export function getPreferences(): Preferences {
  return cache;
}

export async function loadPreferences(): Promise<Preferences> {
  try {
    const raw = await AsyncStorage.getItem(KEY);
    if (raw) cache = { ...DEFAULTS, ...(JSON.parse(raw) as Partial<Preferences>) };
  } catch {
    cache = DEFAULTS;
  }
  notify();
  return cache;
}

export async function setPreference<K extends keyof Preferences>(
  key: K,
  value: Preferences[K]
): Promise<void> {
  cache = { ...cache, [key]: value };
  notify();
  await AsyncStorage.setItem(KEY, JSON.stringify(cache)).catch(() => {});
}

export function usePreferences() {
  const [prefs, setPrefs] = useState<Preferences>(cache);

  useEffect(() => {
    const listener = () => setPrefs(getPreferences());
    listeners.add(listener);
    loadPreferences();
    return () => {
      listeners.delete(listener);
    };
  }, []);

  const update = useCallback(
    <K extends keyof Preferences>(key: K, value: Preferences[K]) => setPreference(key, value),
    []
  );

  return { prefs, update };
}
