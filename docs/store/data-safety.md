# Store privacy declarations — answer sheet

Source of truth for the App Store "App Privacy" nutrition label and the
Play Console "Data safety" form. Every answer below is traced to code at
`main` ≥ `5a19522` (privacy cluster merged). **The pre-keep_audio answer set
("audio is never stored") is obsolete and must not be entered** — the
2026-08-31 release-readiness gate flagged this as the answer most likely to
cost a review week.

## What the app collects

| Data type | Collected? | Linked to user? | Purpose | Evidence |
|---|---|---|---|---|
| **Audio (voice recordings)** | **Yes — only when the user opts in** (`profiles.keep_audio`, off by default). Default path: processed ephemerally (sent for transcription, then deleted on-device; never stored server-side). | Yes (stored at `{user_id}/{entry_id}.m4a` in a private bucket) | App functionality | `audioRetention.ts`, `0004_audio_bucket.sql`, `(tabs)/index.tsx` custody |
| **Health & wellness (mood scores/labels)** | Yes | Yes | App functionality | `entries.mood_score/mood_labels`, `0001_init.sql` |
| **User content (journal text, transcripts, habit logs)** | Yes | Yes | App functionality | `entries`, `logs` tables |
| **User ID** | Yes (account id; anonymous by default) | Yes | App functionality | Supabase auth |
| **Email** | Only if the user creates an account | Yes | Account management | `authApi.ts` |
| Location, contacts, browsing, identifiers for ads, diagnostics, analytics | **No** | — | — | `package.json` has no analytics/crash/ads SDK (verified every audit) |

- **Tracking (ATT / "used to track you"):** No. Nothing is shared for
  advertising or cross-app tracking.
- **Encrypted in transit:** Yes (HTTPS everywhere). At rest: Supabase-managed;
  device session encrypted (`largeSecureStore.ts`).
- **User can request deletion:** Yes, in-app (Settings → delete account),
  server-verified including stored audio (`delete-account/index.ts`
  verified-empty sweep). Per-entry deletion removes that entry's audio too.
- **Data deletion + export:** in-app export (JSON; kept recordings excluded
  and the UI says so).

## Third-party processors (disclose in the privacy policy; not "sharing" for ads)

| Processor | What crosses | When | Evidence |
|---|---|---|---|
| OpenAI (speech-to-text) | Raw audio bytes + constant filename | Every voice entry (incl. the ephemeral default path) | `transcribe/index.ts` |
| Anthropic (parsing/reflection) | Transcript + local datetime + timezone — **no id, email, or name** (test-pinned) | Every entry parse; weekly reflection sends aggregates only | `parse-entry/index.ts`, `api.test.ts` exact-keys |
| Supabase | All stored data (database, auth, private storage) | Always | — |

Apple note: default-path audio may qualify for the real-time-processing
exception, but the safe declaration is **Audio Data: collected (opt-in),
linked to user** — and the processor transfer must appear in the privacy
policy regardless (release-readiness gate).

## Age rating

13+ (SPEC §9.9). Answer "sensitive themes" questions with the crisis-content
path in mind (SPEC §9.8: static support banner, no AI commentary).

## Console checklist (owner)

- [ ] App Store Connect → App Privacy: enter the table above
- [ ] Play Console → Data safety: same, plus "data encrypted in transit" and "deletion available"
- [ ] Both stores: privacy policy URL (see `privacy-policy-draft.md` — must be hosted first; Play blocks every track without it)
- [ ] Supabase → Auth → Apple provider: add `com.echolog.app` alongside `host.exp.Exponent` (audit W40)
