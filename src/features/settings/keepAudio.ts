// Capture-time read of the profiles.keep_audio opt-in (SPEC §9.1; audit B2).
//
// The pipeline decides audio custody in module code (no React context), so
// the server truth is mirrored here: AuthProvider seeds it at boot, and the
// settings toggle updates it on write. Until the profile loads, the answer
// is false — the privacy-SAFE direction (delete after transcription).

let cached = false;

export function setKeepAudioCache(value: boolean): void {
  cached = value;
}

export function getKeepAudioCache(): boolean {
  return cached;
}
