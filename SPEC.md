# EchoLog — Product Spec & Implementation Plan

Voice-first habit, mood, and journal tracker. Speak → transcribe → understand → confirm → save → view progress.

- **Stack:** React Native, Expo (SDK 54+), TypeScript, Expo Router, Supabase (Auth, Postgres, Storage, Edge Functions), Claude API for understanding, dedicated STT API for transcription.
- **Platforms:** iOS + Android via in-app voice capture. Siri Shortcuts (App Intents) and Android App Actions are **post-launch**, not dependencies.
- **Status:** Pre-build. This doc is the source of truth for the 3-week plan.

---

## 1. Product Vision

**Talking is the lowest-friction way to log your life.** Typing a journal entry or tapping through five habit-tracker screens is why people quit those apps. EchoLog collapses the entire loop into one spoken sentence: *"Did a 30-minute run, drank like 4 glasses of water, feeling pretty good"* becomes a workout log, a water log, a mood score, and a polished journal paragraph — after the user confirms it.

**Positioning:** Not a therapy app, not a gamified habit RPG, not a productivity guilt machine. A calm daily companion that listens for 15 seconds and keeps a beautiful record. Echo, the sound-wave orb, is the embodiment of "being heard" — ambient, reactive, never chatty.

**North-star metric:** entries confirmed per weekly active user. The product wins when speaking to it becomes a reflex.

**Principles**
1. **Voice first, never voice only.** Every voice path has a text fallback.
2. **AI proposes, the user disposes.** Structured data is *always* confirmed on a review screen before saving. No silent writes.
3. **Calm over streak-shame.** Progress is framed as "showing up," never as breaking chains.
4. **Private by default.** Voice is sensitive data. Audio is discarded after transcription unless the user opts in to keep it.

## 2. Target Users

Primary: **16–28, phone-native, aspirational journalers.** They've abandoned Notion templates, paper journals, and at least one habit app. They already talk to their phone (voice notes, TikTok, Siri). They want self-knowledge without homework.

| Persona | Snapshot | What they need from EchoLog |
|---|---|---|
| **The overloaded student** (19) | Tracks nothing consistently, vents in voice notes to friends | 15-second brain-dump after class that becomes a real journal |
| **The gym-consistency seeker** (24) | Uses a lifting app but never logs water/sleep/mood | One place to mumble "leg day, slept 6 hours, meh" post-workout |
| **The mental-health-aware journaler** (26) | Knows journaling helps, can't sustain typing | Mood trends over weeks without ever writing a paragraph |

Anti-persona (for now): quantified-self power users who want gram-level macro tracking. EchoLog logs *events and feelings*, not spreadsheets.

## 3. Core Flows

### 3.1 The core loop (happy path)
1. **Open app** → lands on Talk screen. Echo idles (slow breathing pulse). Today's summary strip shows what's already logged.
2. **Tap the talk button** → recording starts. Echo enlarges and ripples with the user's actual voice amplitude. Live timer. Tap again (or auto-stop on 5s silence) to finish.
3. **Processing** → Echo shifts to a "thinking" shimmer. Audio → STT → Claude parse. Target < 4s perceived.
4. **Review & Confirm screen** → shows (a) structured log cards (category icon, value, unit, editable), (b) the polished journal text (editable), (c) detected mood chip. User can edit any card, delete a card, fix the mood, or discard everything.
5. **Confirm** → saves entry + logs to Supabase. Echo does a single soft "bloom" acknowledgment. Return to Talk screen; today strip updates.
6. **View progress** → Timeline tab (reverse-chron entries) and Progress tab (streaks, per-category counts, mood trend).

### 3.2 Secondary flows
- **Text fallback:** keyboard icon on Talk screen → type instead of speak → same parse → same Review screen. (Also the path when mic permission is denied.)
- **Quick edit:** tap any entry in Timeline → detail → edit journal text or logs → re-save.
- **Onboarding:** 3 screens max — (1) value prop with Echo demo animation, (2) mic permission with plain-language rationale, (3) name + pick categories you care about (pre-checks all 7; purely for personalizing the Progress tab). Anonymous Supabase session created silently; real account linking is Phase 2.
- **Delete/export (Settings):** export all data as JSON; delete account wipes rows + storage.

### 3.3 Flow rules
- The Review screen is **mandatory** for structured data. The only un-reviewed save is "journal only" when parsing finds zero structured items — and even that shows the polished text for confirmation.
- An entry with zero confirmed logs is still a valid journal entry. Never block a save because parsing failed.

## 4. Screens & UX Direction

### Screen list (MVP)
| # | Screen | Route | Notes |
|---|---|---|---|
| 1 | Onboarding (3 steps) | `(onboarding)/` | Skippable except mic rationale |
| 2 | Talk (home) | `(tabs)/index` | Echo center-stage, today strip, talk button, keyboard fallback |
| 3 | Recording state | same screen | State of Talk screen, not a separate route |
| 4 | Review & Confirm | `review` (modal) | Parsed cards + journal + mood; edit-in-place |
| 5 | Timeline | `(tabs)/timeline` | Grouped by day; entry cards show journal snippet + log chips |
| 6 | Entry detail | `entry/[id]` | Full journal, logs, edit, delete |
| 7 | Progress | `(tabs)/progress` | Streak count, 7-day category dots, mood trend line (Phase 2 charts) |
| 8 | Settings | `settings` | Audio retention toggle, export, delete account, legal |

### UX direction
- **Mood:** calm, dark-first. Near-black blue-charcoal base (`#0E1116`-ish), one ambient accent gradient that subtly shifts with the day's mood (cool teal neutral → warm amber positive → muted violet low). Light theme in Phase 2.
- **Type:** one variable sans (Inter or General Sans). Big, confident sizes on Talk screen; comfortable reading sizes in journal views. No ALL-CAPS labels.
- **Surfaces:** soft glass cards (low-opacity fills, 1px hairline borders, large radii ~20px). Depth from subtle blur/glow around Echo, not drop shadows everywhere.
- **Motion:** everything spring-based (Reanimated). Echo is the only element allowed big motion; UI transitions stay quiet so Echo owns the stage.
- **Haptics:** light tick on record start/stop, soft success on confirm. Never buzz for errors — show, don't punish.
- **Tone of copy:** warm, brief, lowercase-friendly. "got it. saved to today." Never "Awesome job!!! 🎉". Never therapy-speak ("I hear that you're struggling").
- **Streak framing:** "4 days of showing up." A missed day shows "welcome back" — no broken-chain imagery, no guilt copy, ever.

## 5. Echo — Mascot Usage Guidelines

**What Echo is:** a soft, luminous sound-wave orb — concentric blurred rings that breathe. Echo is *ambient feedback*, the feeling of being listened to. Think Siri-orb warmth, not Clippy.

**What Echo is never:** no face, no eyes, no limbs, no speech bubbles, no first-person dialogue ("I'm so proud of you!"), no notification nagging in Echo's "voice," no merch-style poses. Echo reacts; Echo does not talk. All app copy is the *app* speaking, kept neutral-warm.

### State machine
| State | Trigger | Visual | Motion |
|---|---|---|---|
| **Idle** | Talk screen, resting | Medium orb, neutral accent | Slow breathe: scale 1.0→1.04, ~4s loop |
| **Listening** | Recording | Enlarged ~1.3×, rings ripple | Ring amplitude driven by live mic metering (real, not faked) |
| **Thinking** | STT/parse in flight | Slight shrink, inner shimmer rotates | Gentle orbital shimmer, 1.5s loop |
| **Confirming** | Review screen open | Small, docked top corner | Near-still; tiny pulse when a card is edited |
| **Bloom** | Entry saved | One expanding ring burst, then settle | Single 800ms bloom — never loops, never confetti |
| **Low-mood aware** | Entry with mood ≤ 2 confirmed | Slightly dimmer, slower breathe, warmer hue | Calm; explicitly *no* celebration animation |

**Color behavior:** Echo's hue follows the app accent (mood-tinted). Saturation stays muted; Echo must never look alarm-red or notification-orange.

**Implementation:** Reanimated + Skia (`@shopify/react-native-skia`) radial gradients; amplitude from `expo-audio` metering. Phase 1 ships Idle/Listening/Thinking/Bloom only; Confirming and Low-mood-aware are Phase 2.

## 6. Database Schema (Supabase / Postgres)

Two core tables: `entries` (one per voice/text session — owns the journal) and `logs` (zero-to-many structured facts extracted from an entry). Mood lives on the entry. All tables RLS-locked to `auth.uid()`.

```sql
-- Enable in Supabase: anonymous sign-ins (Auth settings) for MVP.

create type category as enum
  ('workout','water','sleep','mood','meditation','journal','other');

create table profiles (
  id           uuid primary key references auth.users on delete cascade,
  display_name text,
  timezone     text not null default 'UTC',
  tracked_categories category[] not null default
    '{workout,water,sleep,mood,meditation,journal,other}',
  keep_audio   boolean not null default false,   -- privacy: opt-IN to retain audio
  created_at   timestamptz not null default now()
);

create table entries (
  id             uuid primary key default gen_random_uuid(),
  user_id        uuid not null references auth.users on delete cascade,
  local_date     date not null,              -- user-tz date the entry belongs to
  raw_transcript text,
  polished_text  text,                       -- AI journal, user-editable
  mood_score     smallint check (mood_score between 1 and 5),
  mood_labels    text[] not null default '{}',   -- e.g. {tired, hopeful}
  source         text not null default 'voice' check (source in ('voice','text')),
  audio_path     text,                       -- storage path; null when discarded
  sensitive      boolean not null default false, -- safety flag from parser
  model_meta     jsonb not null default '{}',    -- model ids, latency, confidence
  created_at     timestamptz not null default now(),
  updated_at     timestamptz not null default now()
);

create table logs (
  id          uuid primary key default gen_random_uuid(),
  entry_id    uuid not null references entries on delete cascade,
  user_id     uuid not null references auth.users on delete cascade,
  category    category not null,
  value       numeric,          -- 4 (glasses), 7.5 (hours), null for journal-ish logs
  unit        text,             -- 'glasses' | 'hours' | 'min' | null
  duration_min integer,
  details     jsonb not null default '{}',  -- {"activity":"run","intensity":"moderate"}
  occurred_on date not null,    -- resolved date ("yesterday" → actual date)
  created_at  timestamptz not null default now()
);

create index on entries (user_id, local_date desc);
create index on logs (user_id, occurred_on desc);
create index on logs (user_id, category, occurred_on desc);

alter table profiles enable row level security;
alter table entries  enable row level security;
alter table logs     enable row level security;

create policy "own profile"  on profiles for all
  using (id = auth.uid()) with check (id = auth.uid());
create policy "own entries"  on entries  for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
create policy "own logs"     on logs     for all
  using (user_id = auth.uid()) with check (user_id = auth.uid());
```

**Storage:** private bucket `audio`, paths `{user_id}/{entry_id}.m4a`, RLS policy matching the first path segment to `auth.uid()`. Only used when `keep_audio = true`.

**Streaks & aggregates:** computed client-side from `logs` in MVP (cheap at MVP data volumes); move to a Postgres view/materialized rollup if Progress queries get heavy. A "day counts" if it has ≥1 confirmed entry.

**Why this shape:** one spoken sentence → one `entries` row + N `logs` rows means the journal and its extracted facts stay linked (delete the entry, logs cascade), while Progress queries only ever touch the skinny `logs` table.

## 7. AI Pipeline & Prompt Designs

### Architecture
```
app ──(audio m4a)──▶ Edge Function `transcribe` ──▶ STT API ──▶ transcript
app ──(transcript + context)──▶ Edge Function `parse-entry` ──▶ Claude ──▶ JSON
```
- **All AI keys live in Edge Functions** (Supabase secrets). The app never holds a vendor key.
- **STT:** OpenAI `gpt-4o-transcribe` (or Deepgram Nova) — pick one, wrap it behind `transcribe` so it's swappable.
- **Understanding:** Claude — `claude-haiku-4-5` for speed/cost in MVP; A/B `claude-sonnet-5` in Phase 2 if parse quality needs it. One call returns structure + polished journal + mood (single call keeps them consistent and halves latency/cost).
- **Strict JSON:** use tool-use / forced JSON output. On invalid JSON: one repair retry, then degrade gracefully to journal-only (raw transcript as journal draft).

### Prompt 1 — `parse-entry` system prompt (the core prompt)

```
You turn a person's spoken self-log into structured data and a short journal
entry. You receive a raw speech-to-text transcript plus context. Output ONLY
valid JSON matching the schema.

CONTEXT PROVIDED: user's local datetime, timezone, and their tracked categories.

RULES
1. Extract zero or more logs. Categories: workout, water, sleep, mood,
   meditation, journal, other. Only extract what was actually said — NEVER
   invent, estimate, or round values the user did not state. Vague quantities
   ("some water", "a bit of yoga") → value null, keep the category.
2. Resolve relative time ("yesterday", "this morning", "last night['s] sleep")
   into occurred_on dates using the provided local datetime. Sleep described
   on waking ("slept 7 hours") belongs to the night ending today.
3. Honor spoken corrections: "3 glasses — actually 4" means 4.
4. mood: infer score 1–5 (1 very low, 3 neutral, 5 great) ONLY when feelings
   are expressed or clearly implied; otherwise null. Add 1–3 lowercase
   mood_labels in the user's own vocabulary.
5. polished_text: rewrite the transcript as a journal entry in the USER'S
   voice. First person, past tense, keep their word choices and personality,
   fix only grammar/filler ("um", "like"). Never add facts, feelings, or
   advice they didn't express. 1–4 sentences for short logs; preserve
   paragraphs for long reflections.
6. Each log gets confidence 0–1. Below 0.6, still include it — the user
   confirms everything on a review screen.
7. If the transcript contains self-harm, suicidal ideation, or acute crisis
   content: set sensitive=true, still journal it faithfully and gently, and
   DO NOT add advice or commentary.
8. If the transcript is not a self-log (grocery list, pocket dial, song
   lyrics): return no logs, is_loggable=false, and a lightly cleaned
   transcript as polished_text.
9. reflection: ONE short warm sentence acknowledging the entry (e.g. "solid
   day of showing up."). Lowercase, no exclamation marks, no emoji, no
   advice, no questions. Empty string if sensitive=true.

SCHEMA
{
  "is_loggable": boolean,
  "sensitive": boolean,
  "logs": [{
    "category": "workout|water|sleep|mood|meditation|journal|other",
    "value": number|null, "unit": string|null, "duration_min": number|null,
    "details": object, "occurred_on": "YYYY-MM-DD", "confidence": number
  }],
  "mood_score": number|null,
  "mood_labels": string[],
  "polished_text": string,
  "reflection": string
}
```

**Few-shot example (include 2–3 in the prompt):**

Input transcript: *"uh so I did like a 30 minute run this morning, drank maybe 4 glasses of water, actually 5, and honestly feeling kind of drained but proud of myself"* (local: 2026-07-26 18:04, tz America/Chicago)

```json
{
  "is_loggable": true, "sensitive": false,
  "logs": [
    {"category":"workout","value":null,"unit":null,"duration_min":30,
     "details":{"activity":"run"},"occurred_on":"2026-07-26","confidence":0.95},
    {"category":"water","value":5,"unit":"glasses","duration_min":null,
     "details":{},"occurred_on":"2026-07-26","confidence":0.9}
  ],
  "mood_score": 3, "mood_labels": ["drained","proud"],
  "polished_text": "Got a 30-minute run in this morning and kept up with water — five glasses. Feeling kind of drained, but honestly proud of myself.",
  "reflection": "tired and still showed up — that counts."
}
```

### Prompt 2 — `weekly-reflection` (Phase 2)
Input: last 7 days of logs + mood scores (no raw transcripts). Output: 2–3 sentence pattern observation ("you meditated on 4 of the last 5 days — mood entries on those days averaged higher"). Same tone rules: observations only, no advice, no diagnosis, no "you should."

### Latency budget (tap-stop → review screen)
Upload 0.5s + STT 1.5s + Claude parse 1.5s ≈ **3.5s target, 6s ceiling.** Echo's thinking state must feel alive the whole time; past 8s, offer "keep waiting / save raw transcript."

## 8. Folder Structure

As built (Expo SDK 57 puts routes at `src/app/`; alias `@/*` → `src/*`):

```
echolog/
├── src/
│   ├── app/                      # Expo Router routes only — thin files
│   │   ├── _layout.tsx           # providers: theme, auth, query client
│   │   ├── (onboarding)/         # welcome.tsx, permissions.tsx, profile.tsx
│   │   ├── (tabs)/
│   │   │   ├── _layout.tsx
│   │   │   ├── index.tsx         # Talk screen
│   │   │   ├── timeline.tsx
│   │   │   └── progress.tsx
│   │   ├── review.tsx            # modal: Review & Confirm
│   │   ├── entry/[id].tsx
│   │   └── settings.tsx
│   ├── components/
│   │   ├── echo/                 # EchoOrb.tsx, states, useEchoState.ts
│   │   └── ui/                   # Card, Button, Chip, EmptyState…
│   ├── features/
│   │   ├── recording/            # useRecorder.ts (expo-audio), metering
│   │   ├── parsing/              # api calls to edge fns, ParsedEntry types, zod schemas
│   │   ├── entries/              # queries/mutations (TanStack Query + supabase-js)
│   │   └── progress/             # streak + aggregate computation
│   ├── lib/                      # supabase.ts, dates.ts (tz!), haptics.ts
│   ├── theme/                    # tokens.ts, moodAccent.ts
│   └── types/                    # db.ts (generated: supabase gen types)
├── supabase/
│   ├── migrations/
│   └── functions/
│       ├── transcribe/index.ts   # audio → transcript (holds STT key)
│       └── parse-entry/index.ts  # transcript → JSON (holds Claude key)
├── assets/
└── SPEC.md
```

Conventions: routes stay dumb (compose features), all Supabase access goes through `features/*` hooks, every Edge Function response validated with zod before touching app state.

## 9. Privacy & Security

Voice + mood + journal is among the most sensitive data a consumer app can hold. This is a product feature, not a compliance chore — say it plainly in onboarding.

1. **Audio is ephemeral by default.** Transcribe, then delete the temp file and never upload the audio. `keep_audio` is an opt-in setting (Phase 2 exposes it).
2. **Keys server-side only.** STT and Claude keys live in Supabase Edge Function secrets. The client calls functions with the user's JWT; functions verify it.
3. **RLS everywhere.** Every table and the storage bucket enforce `auth.uid()` ownership. No service-role key ever ships in the app.
4. **Data minimization to AI vendors.** Edge Functions send transcript + timezone + local datetime only — no user id, name, or email. Use API tiers with no-training/zero-retention terms; link vendor policies in the privacy policy.
5. **On-device:** Supabase session in `expo-secure-store`. No journal content in push notifications, logs, or crash reports (scrub Sentry breadcrumbs).
6. **User rights:** Settings → Export my data (JSON of entries+logs) and Delete my account (Edge Function: deletes rows, storage, then auth user). Required by Apple review anyway.
7. **Analytics:** events only (`entry_confirmed`, `parse_failed`), never content. PostHog or none in MVP.
8. **Not a medical device.** Mood tracking is self-reflection. If `sensitive=true`: no AI reflection line; show a quiet static banner with crisis resources (region-aware: 988 in US) — shown, never pushed. No AI-generated advice on sensitive entries, ever.
9. **Age:** 13+ rating; no under-13 targeting (COPPA).

## 10. Edge Cases & Handling

| # | Case | Handling |
|---|---|---|
| 1 | Mic permission denied | Talk button becomes "type instead"; settings deep-link to re-enable. Never dead-end. |
| 2 | Silence / <1s recording | Client-side check; Echo settles, "didn't catch that — try again?" No API call. |
| 3 | Rambling 3-min recording | Soft cap 2 min with visible countdown at 1:40; parse handles long text fine, cap protects STT cost. |
| 4 | Multiple habits in one utterance | Core feature — parser returns N logs, Review shows N cards. |
| 5 | Spoken corrections ("3, actually 4") | Prompt rule 3; final value wins. |
| 6 | Relative dates ("yesterday's workout") | Prompt rule 2 + local datetime context → `occurred_on`. Review card shows the date so mistakes are visible. |
| 7 | Non-log content (pocket dial, lyrics) | `is_loggable=false` → "didn't sound like a log — save as journal anyway?" |
| 8 | STT nonsense / heavy noise | Confidence-poor transcripts still hit Review; user sees garbage transcript and discards. Show raw transcript in a collapsible on Review. |
| 9 | Claude returns invalid JSON | One repair retry with the parse error; then fall back to journal-only draft from raw transcript. Never lose the user's words. |
| 10 | Offline / request fails | Save audio+transcript locally in an outbox (AsyncStorage/SQLite), banner "will finish when back online", retry with backoff. Phase 2 for full outbox; Phase 1 shows retry button. |
| 11 | App backgrounded / call interrupts recording | expo-audio interruption event → keep partial audio, offer resume/use-it. |
| 12 | Duplicate log ("logged my run twice") | Review screen shows "today already has a workout" hint chip; user decides. No auto-dedupe. |
| 13 | Midnight boundary / 12:30am entry | `local_date` from device tz; entries after midnight before 4am get a "log this for yesterday?" toggle on Review. |
| 14 | Timezone travel | `local_date` computed at creation from current device tz; stored per-entry, so history never shifts. |
| 15 | Non-English speech | STT auto-detects; prompt handles any language, polished_text mirrors the input language. Officially "English-first" in MVP marketing. |
| 16 | Self-harm / crisis content | `sensitive=true` → journal saved faithfully, no reflection line, quiet crisis-resource banner. See §9.8. |
| 17 | Two rapid entries racing | Disable talk button while an entry is in Review; queue is 1-deep. |
| 18 | Anonymous user reinstalls app | MVP reality: anonymous session lost = data orphaned. Mitigate in Phase 2 with account linking prompt after 3rd entry ("keep your streak safe"). |

## 11. Phased Build Plan

Bias: end-to-end and demoable **every single day** after Day 2. Cut scope, never cut the loop.

### Phase 1 — Days 1–7: demoable MVP (speak → confirm → save → see it)

**In:** anonymous auth, record, transcribe, parse, Review screen, save, Timeline, minimal Progress (streak number + today chips), Echo v1 (idle/listening/thinking/bloom), text fallback.
**Out (deliberately):** real sign-in, charts, audio retention, offline outbox, weekly reflections, notifications, light theme, Siri/App Actions.

| Day | Ship | Demoable as |
|---|---|---|
| 1 | Expo + TS + Router scaffold, theme tokens, tab shell, Supabase project, schema migration, anonymous auth on first launch | App opens, styled shell, session exists |
| 2 | `useRecorder` (expo-audio) with metering; record/stop/duration; static Echo placeholder reacting to amplitude | Speak and watch the orb move with your voice |
| 3 | Edge functions `transcribe` + `parse-entry` deployed with prompt v1; app wires audio → transcript → parsed JSON (console/dev panel) | Speak → see structured JSON |
| 4 | Review & Confirm screen: log cards (edit value/category/delete), journal text editable, mood chip; confirm writes `entries`+`logs` | **The core loop, end to end** |
| 5 | Timeline (grouped by day) + entry detail + delete; today summary strip on Talk screen | Speak → save → scroll your history |
| 6 | Echo v1 real (Skia orb, 4 states), haptics, empty states, text-input fallback, error toasts | The product *feels* like EchoLog |
| 7 | Bug bash on both platforms, seed demo data, latency tuning, record the demo | 2-min demo video / live demo |

**Day-7 demo script:** cold open on Talk screen → speak the run/water/mood line → Review shows 2 cards + mood + journal → edit water 4→5 → confirm → bloom → Timeline shows it → Progress shows streak "1". Under 90 seconds.

### Phase 2 — Week 2: polish & trust

Priorities in order:
1. **Accounts:** Sign in with Apple + Google via Supabase; link anonymous data on upgrade; prompt after 3rd entry.
2. **Progress tab for real:** 7-day category dot-grid, mood trend line, gentle streaks (victory-lap copy, no shame).
3. **Reliability:** offline outbox, retry/backoff, parse-repair path, interruption handling (edge cases 10, 11).
4. **Echo & motion polish:** confirming + low-mood states, mood-tinted accent, transitions.
5. **Journal quality:** tune prompt on ~50 real transcripts; A/B `claude-haiku-4-5` vs `claude-sonnet-5`; add few-shots for failure patterns found.
6. **Settings:** audio retention opt-in, export JSON, delete account, privacy policy v1.
7. **Weekly reflection** (Prompt 2) as a Progress-tab card.
8. **EAS builds** → TestFlight + Play internal track; 5–10 real testers by end of week.

### Phase 3 — Week 3: launch prep

1. **Onboarding final:** value-prop animation with Echo, mic rationale, personalization; measure completion.
2. **Store readiness:** iOS `NSMicrophoneUsageDescription` copy, Android `RECORD_AUDIO`, privacy nutrition labels / Data safety form (voice data → transcribed → discarded), account deletion visible (Apple 5.1.1(v)), screenshots + preview video, ASO pass on title/subtitle/keywords.
3. **Hardening:** Sentry (content-scrubbed), minimal analytics funnel (record → parse → confirm rates), rate limiting on Edge Functions, cost guardrails (per-user daily parse cap ~30), load-test parse function.
4. **Beta loop:** fix top 5 tester issues; watch confirm-rate (target: >85% of parses confirmed with ≤1 edit).
5. **Launch checklist:** production EAS builds, staged rollout on Play, App Store review buffer (submit by day 18), landing page + privacy policy live, support email.
6. **Monetization decision (decide, don't build):** free MVP; likely Phase 4 sub gates weekly reflections + long-term insights, never the core log loop.
7. **Post-launch backlog (written down, not built):** Siri Shortcuts via App Intents (config plugin / dev build), Android App Actions, widgets, streak-safe reminders, light theme, multi-language marketing.

### Risks to watch
| Risk | Mitigation |
|---|---|
| Parse quality feels dumb → trust dies | Review screen catches everything; log every correction (event, not content) to tune prompts weekly |
| Latency > 6s kills the magic | Haiku-class model, single AI call, Echo thinking-state; measure p95 from Day 3 |
| Anonymous-auth data loss anger | Account-linking prompt early in Phase 2, before any real launch |
| STT cost creep from long rambles | 2-min cap, daily per-user caps, monitor per-entry cost from Day 3 |
| App Store rejection (voice privacy) | Ephemeral-audio default + clear labels + deletion flow — done in Phases 2–3, not last minute |
