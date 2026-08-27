import AsyncStorage from '@react-native-async-storage/async-storage';

// Capture-time read of the profiles.keep_audio opt-in (SPEC §9.1; audit B2).
//
// The pipeline decides audio custody in module code (no React context), so
// the server truth is mirrored here: AuthProvider seeds it at boot, and the
// settings toggle updates it on write. Until anything loads, the answer is
// false — the privacy-SAFE direction (delete after transcription).
//
// The last-known value also persists locally (privacy gate): on an OFFLINE
// cold start the profile cannot load at all, and a user who opted in must
// not silently lose the takes they queue before connectivity returns. The
// flag is not a secret; server truth overwrites it on the next boot.

const STORAGE_KEY = 'echolog.keepAudio.v1';

let cached = false;
let seeded = false;

export function setKeepAudioCache(value: boolean): void {
  cached = value;
  seeded = true;
  AsyncStorage.setItem(STORAGE_KEY, value ? '1' : '0').catch(() => {});
}

export function getKeepAudioCache(): boolean {
  return cached;
}

/** Restore the last-known opt-in at boot. A live seed (server truth or the
 *  settings toggle) always wins over the stored value. */
export async function loadKeepAudioCache(): Promise<void> {
  try {
    const stored = (await AsyncStorage.getItem(STORAGE_KEY)) === '1';
    if (!seeded) cached = stored;
  } catch {
    // unreadable — stay at the safe default
  }
}
