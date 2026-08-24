import 'react-native-get-random-values';

// Client-generated idempotency keys (audit 2026-08-22 B6). The CSPRNG comes
// from the react-native-get-random-values polyfill loaded at app entry — no
// Math.random anywhere near a key that guards against duplicate saves.

/** RFC 4122 v4 id, e.g. "8f14e45f-ceea-467f-a9d0-91b2ab1efc73". */
export function newClientId(): string {
  const bytes = new Uint8Array(16);
  crypto.getRandomValues(bytes);
  bytes[6] = (bytes[6] & 0x0f) | 0x40; // version 4
  bytes[8] = (bytes[8] & 0x3f) | 0x80; // variant 10
  const hex = Array.from(bytes, (b) => b.toString(16).padStart(2, '0')).join('');
  return `${hex.slice(0, 8)}-${hex.slice(8, 12)}-${hex.slice(12, 16)}-${hex.slice(16, 20)}-${hex.slice(20)}`;
}
