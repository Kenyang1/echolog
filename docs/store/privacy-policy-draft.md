# EchoLog privacy policy — DRAFT

> **Status: draft for owner review.** Not yet published. Before submission:
> (1) review as the legal owner, (2) fill in the contact email, (3) host at a
> stable URL (GitHub Pages works) and paste that URL into both store consoles.
> Every claim below is traced to shipped code at `main` ≥ `5a19522`; if the
> code changes, this document must change in the same PR.

_Last updated: 2026-09-01_

EchoLog is a voice journal. You talk about your day; it becomes habit logs, a
mood score, and a short journal entry that you approve before anything is
saved. This policy says exactly what data that involves, in the same plain
language the app uses.

## What we collect

- **Your entries** — journal text, the transcript of what you said, habit
  logs, and mood scores/labels. Saved to your account only after you confirm
  them on the review screen. Nothing is saved without your confirmation.
- **Your voice** — by default, a recording exists only long enough to be
  transcribed, then it is deleted from your device and was never stored on
  our servers. If you turn on **"keep my recordings"** in Settings, new
  entries' recordings are kept in private storage that only your account can
  access, until you delete the entry or your account.
- **Account details** — an anonymous account id by default; your email only
  if you create an account.
- **Your timezone** — so entries land on the right calendar day.

We collect **no** location, contacts, advertising identifiers, analytics, or
crash reports, and we do not track you across apps.

## Who processes it

Three services process data on our behalf, and no more than each needs:

- **OpenAI** transcribes your recordings (it receives the audio; we send no
  name, email, or account id with it).
- **Anthropic (Claude)** turns the transcript into logs and a journal draft
  (it receives the transcript, the local date/time, and your timezone —
  nothing that identifies you).
- **Supabase** hosts the database, authentication, and private audio storage.

None of them may use your data for advertising. We never sell data.

## Sensitive moments

If an entry sounds like a heavy moment, the app shows a quiet support notice
and the AI writes no commentary about it — that rule is enforced in code, not
just in a prompt.

## Your controls

- **Export** — Settings → export gives you every entry, log, and reflection
  as a file (kept recordings aren't included, and the app says so).
- **Delete an entry** — deletes its logs and its kept recording.
- **Delete your account** — Settings → delete erases everything on our
  servers, including kept recordings; the deletion is verified before your
  account is removed, and local copies (queued notes, exports) are cleared
  from your phone too.

## Age

EchoLog is for people 13 and older.

## Changes

If this policy changes, the date above changes and the app's store listing
links to the new version.

## Contact

_[owner: add a contact email before publishing]_
