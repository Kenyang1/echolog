# EchoLog

Voice-first habit, mood, and journal tracker. Speak → transcribe → understand → confirm → save. Full product spec and 3-week plan: [SPEC.md](./SPEC.md).

**Stack:** Expo (SDK 54 — pinned to match the Expo Go app on our test devices) · TypeScript · Expo Router · Supabase · Claude API

## Setup

1. **Install deps**

   ```sh
   npm install
   ```

2. **Create a Supabase project** at [database.new](https://database.new), then:
   - SQL Editor → run the contents of `supabase/migrations/0001_init.sql`
   - Authentication → Sign In / Up → enable **Anonymous sign-ins**

3. **Configure env**

   ```sh
   cp .env.example .env
   ```

   Fill in your project URL and anon key (Dashboard → Project Settings → API).

4. **Deploy the AI Edge Functions** (needs the [Supabase CLI](https://supabase.com/docs/guides/cli) and two API keys: [Anthropic](https://console.anthropic.com) for parsing — a funded API key, subscriptions don't cover API calls — and [OpenAI](https://platform.openai.com) for speech-to-text):

   ```sh
   supabase login
   ```

   ```sh
   supabase link --project-ref YOUR-PROJECT-REF
   ```

   ```sh
   supabase secrets set ANTHROPIC_API_KEY=sk-ant-... OPENAI_API_KEY=sk-...
   ```

   ```sh
   supabase functions deploy transcribe parse-entry
   ```

   Optional overrides: `PARSE_MODEL` (default `claude-haiku-4-5`), `STT_MODEL`
   (default `gpt-4o-mini-transcribe`).

5. **OAuth providers** (for Google/Apple sign-in — one-time dashboard setup):
   - **Supabase** → Authentication → URL Configuration → Redirect URLs: add
     `exp://**` (Expo Go dev) and `echolog://**` (builds).
   - **Supabase** → Authentication → Sign In / Up: enable **Allow manual linking**
     (required so sign-up can attach Google to the anonymous user without
     losing data).
   - **Google**: [console.cloud.google.com](https://console.cloud.google.com) →
     create an OAuth client (type **Web application**) with authorized redirect
     URI `https://YOUR-PROJECT-REF.supabase.co/auth/v1/callback` → paste client
     ID + secret into Supabase → Auth → Providers → Google.
   - **Apple** (iOS): Supabase → Auth → Providers → Apple → enable, and add
     `host.exp.Exponent` to **Authorized Client IDs** (that's Expo Go's bundle
     id; the real bundle id joins it at build time, which needs the Apple
     Developer Program).

6. **Run**

   ```sh
   npx expo start --go
   ```

   (`--go` keeps the QR pointed at Expo Go — with `expo-dev-client` installed,
   bare `expo start` targets a dev build that doesn't exist yet.)

   Scan the QR code with Expo Go (iOS/Android). The status chip on the Talk
   screen should read **connected** — that means an anonymous session exists
   and the `profiles` row was written. Record a sentence and the review modal
   shows the transcript + parsed JSON.

## Layout

- `src/app/` — Expo Router routes (thin; screens compose features)
- `src/components/echo/` — the Echo orb (mascot)
- `src/features/` — auth, recording, parsing, entries, progress
- `src/lib/` — supabase client, dates, secure storage
- `src/locales/en.json` — English UI copy and native permission text; interpolated with `t()` from `src/locales/i18n.ts`
- `src/theme/` — design tokens
- `supabase/` — SQL migrations + (soon) Edge Functions

## Build log

- **Day 1** ✅ scaffold, theme, tab shell, Supabase schema + anonymous auth
- **Day 2** ✅ voice recording with live amplitude (`expo-audio`), recording overlay, Echo ripples
- **Day 3** ✅ `transcribe` + `parse-entry` Edge Functions, speak → structured JSON in-app
- **Day 4** ✅ Review & Confirm screen — edit logs/mood/journal, save writes `entries`+`logs` (the core loop completes)
- **Day 5** ✅ Timeline (day-grouped) + entry detail with edit/delete + live today strip
- **Day 6** ✅ text fallback, Echo thinking/bloom states, haptics, save celebration
- **Day 7** ✅ bug bash, real Progress (streak + habit grid), demo seed data, [DEMO.md](./DEMO.md)

### Phase 2

- **Day 8** ✅ accounts: email sign-up converts the anonymous user in place (data survives), log-in with orphan warning, sign-out → fresh anonymous session, third-entry nudge
- **Day 9** ✅ Google sign-in (links in place on sign-up) + Apple sign-in (native sheet; replaces session until supabase-js ships id-token linking)
- **Day 10** ✅ offline outbox: captures queue durably when offline, auto-process on reconnect, review gate preserved
- **Day 11** ✅ mood trend chart (14 days, gaps stay gaps) + weekly reflection (`weekly-reflection` function; aggregates only, never journal text)
- **Day 12** ✅ glassmorphism restyle (PDS v1.2), profile screen, settings depth: audio retention opt-in, JSON export, account deletion (`delete-account` function)
- **Day 13** — journal quality tuning, privacy policy v1
- **Day 14** — EAS builds → TestFlight / Play internal
