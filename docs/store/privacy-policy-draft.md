# EchoLog privacy policy — DRAFT

> **Status: draft for owner review.** Not yet published. Before submission:
> (1) review as the legal owner and add the legal entity name + contact
> email below, (2) host at a stable public URL (GitHub Pages works) and
> paste that URL into both store consoles, (3) **delete this entire
> blockquote** — it is scaffolding, not policy. Play additionally requires a
> web page where account deletion can be REQUESTED from outside the app —
> the same host can serve it.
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

These services process data on our behalf, and no more than each needs:

- **OpenAI** transcribes your recordings (it receives the audio; we send no
  name, email, or account id with it). Like most transcription providers,
  OpenAI may retain API inputs briefly for abuse monitoring under its own
  API terms; it may not use them to train models or for advertising.
- **Anthropic (Claude)** turns your transcript into logs and a journal draft
  (it receives the transcript, the local date/time, and your timezone). Once
  a week, it also turns your habit and mood numbers into one short
  reflection — that call sends only counts and mood scores by day, never
  your journal text or transcript. Nothing sent to Anthropic includes your
  name, email, or account id.
- **Supabase** hosts the database, authentication, and private audio storage.
- **Google** and **Apple**, only if you choose them to sign in — they act as
  your identity provider for that sign-in and receive nothing from your
  journal.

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

EchoLog is for people 13 and older. It is not directed at children, and we
do not knowingly collect data from anyone under 13; if we learn we have, we
delete it.

## Changes

If this policy changes, the date above changes and the app's store listing
links to the new version.

## Contact

_[owner: add the legal entity name and a contact email before publishing]_
