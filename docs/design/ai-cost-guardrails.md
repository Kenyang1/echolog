# AI cost guardrails — implementation notes

**Milestone:** SPEC.md §11 Phase 3 item 3 — "rate limiting on Edge Functions, cost guardrails (per-user daily parse cap ~30)". Audit IDs **B11** (no per-user rate limit / daily cap) and **B12** (input size caps), and the `edge-function-reviewer` rule-6 standing BLOCK.
**Status:** designed, implemented once, gate-reviewed twice, then lost with an unsaved worktree (2026-09-08). This document is the plan of record for the re-implementation. Everything below was verified by the gate reviewers; the "gate requirements" section is what the naive design got wrong the first time — do not skip it.
**Must land before:** any public tester link. A single hostile tester can otherwise run up the Claude and OpenAI bills without bound.

---

## 1. Goal

Bound per-user AI spend per day, server-side, without ever losing a user's words. Three functions call vendors: `transcribe` (OpenAI STT), `parse-entry` (Claude), `weekly-reflection` (Claude). Each gets a per-user daily cap enforced before the vendor call. Denials are honest to the user, retryable where the condition is time-bounded, and never destroy a take.

## 2. Design (settled — do not re-litigate)

### 2.1 Storage: `supabase/migrations/0005_ai_usage.sql`

- Table `public.ai_usage (user_id uuid references auth.users on delete cascade, day date, kind text check in ('transcribe','parse','reflection'), count integer check >= 0, primary key (user_id, day, kind))`.
- RLS enabled. One policy: `"own usage"` `for select using (auth.uid() = user_id)`. **No** insert/update/delete policies — the RPC is the only writer.
- **Table-level grants must be explicit** (RLS does not filter TRUNCATE): `revoke all on table public.ai_usage from public, anon, authenticated; grant select on table public.ai_usage to authenticated;`
- **Idempotent**: `drop policy if exists "own usage" on public.ai_usage;` before `create policy`, `create table if not exists`, `create or replace function`. Operators run migrations by hand in the SQL editor; a re-run must not abort.
- Header comment must state the apply order: **apply 0005 before deploying transcribe / parse-entry / weekly-reflection** — all three fail closed (503) on a missing RPC, which takes the whole capture loop down. Add a post-apply check in the style of 0004's header: `select policyname from pg_policies where tablename='ai_usage';` and `select public.consume_ai_budget('parse', 0);` (returns `false`, proves the RPC is in PostgREST's schema cache).

### 2.2 RPC: `consume_ai_budget(p_kind text, p_cap integer) returns boolean`

- `security definer`, `set search_path = ''`, every reference schema-qualified. This is the one deliberate exception to 0003's SECURITY INVOKER rule: clients must not be able to forge, reset, or inflate counters.
- Identity from `auth.uid()` only; raise if null. Raise on unknown `p_kind`.
- Cap: `v_cap := least(coalesce(p_cap, 0), 200)`; `if v_cap <= 0 then return false`. The env-provided cap lets ops tune without a migration; the 200 ceiling bounds a direct hostile caller (who can only burn their own counter anyway).
- Atomic increment, single statement:
  ```sql
  insert into public.ai_usage as u (user_id, day, kind, count)
  values (v_user, (now() at time zone 'utc')::date, p_kind, 1)
  on conflict (user_id, day, kind) do update
    set count = u.count + 1
    where u.count < v_cap
  returning u.count into v_count;
  return v_count is not null;
  ```
  With cap 30, calls 1–30 succeed and call 31 finds `30 < 30` false, returns no row, denies. Race-proof: two concurrent requests serialize on the row.
- Day boundary is **UTC**, not the user's local midnight. This is a cost guard, not a UX surface; UTC keeps the increment race-free and timezone-forgery-proof. Document it in the header.
- Retention: prune inside the RPC (`delete from public.ai_usage where day < (now() at time zone 'utc')::date - 1`). **Do not scope the prune to the caller** — SECURITY DEFINER can prune everyone's stale rows, and a caller-scoped prune leaves inactive users' rows forever (a per-user last-active trace). Keep the header comment honest about what the prune does and does not guarantee.
- `revoke execute ... from public, anon; grant execute ... to authenticated, service_role;` (mirror 0003).

### 2.3 Shared helper: `supabase/functions/_shared/limits.ts`

```ts
export type BudgetResult =
  | { allowed: true }
  | { allowed: false; status: 401 | 429 | 503; error: string; reason: 'daily-limit' | 'ai-unavailable'; resetAt?: string };
```

- `consumeDailyBudget(req, kind, cap)`: build a supabase-js client from `SUPABASE_URL` + `SUPABASE_ANON_KEY` + the incoming `Authorization` header (**the caller's own JWT — no service role here**), call `rpc('consume_ai_budget', { p_kind, p_cap })`.
  - Missing header → 401.
  - RPC error → **fail closed**: 503, `reason: 'ai-unavailable'`. Refusing the vendor call beats running uncapped; words survive because transcribe denials are retryable and parse denials degrade (see §2.5).
  - `data !== true` → 429, `reason: 'daily-limit'`, `resetAt` = next UTC midnight as an ISO instant (computed from the same UTC-date boundary the RPC uses). The client uses it to park work until the cap lifts.
- `capFromEnv(name, fallback)`: read the raw string; **blank/whitespace → fallback**; parse; require `Number.isFinite(n) && n >= 1`; `Math.min(Math.floor(n), 200)` (mirror the RPC ceiling). Non-finite (`Infinity`, `1e999`) is rejected before the clamp. On an unusable value, `console.error` once at module load naming only the variable. A blank or zero secret must never silently disable capture app-wide.
- Telemetry (edge-function-reviewer rule 8 — no content, no user id):
  - denial: `console.log(JSON.stringify({ fn: 'limits', denied: 'daily-cap', kind, cap }))`
  - RPC error: `console.error('budget check failed', kind, error.code ?? 'error')` — **log the stable code, never `error.message`** (a wrapped Postgres detail can embed the user id; matches `delete-account/index.ts`).
- The two server literals (`'daily limit reached'`, `'couldn't reach the AI check — try again in a moment'`) exist only for clients older than this build. Every current client path maps `reason` to en.json copy (§2.6). Keep the literals voice-correct anyway (lowercase, no exclamation, no blame).

### 2.4 Function integration

Common shape: gate **after** the cheap validations (so a malformed request burns no budget) and **before** the vendor `fetch`. Denial body: `{ ok: false, error, reason, resetAt? }` with the helper's status.

- **parse-entry** — `PARSE_DAILY_CAP = capFromEnv('PARSE_DAILY_CAP', 30)`. Counted per request; the repair retry (rule 7) can at worst double vendor calls → ≤ 60 Haiku calls/user/day. The 429 body **also carries `fallback: { polished_text: transcript }`** so the existing degrade path saves the words as a journal-only draft. The 503 body carries no fallback (retryable, not degraded). Add a `budgetMs` field to the structured log so the gate's DB round-trip is measured against the 3.5 s / 6 s latency budget; keep `latencyMs` historically comparable (do not move `started`). Cite one measured p95 in the PR.
- **transcribe** — `TRANSCRIBE_DAILY_CAP = capFromEnv('TRANSCRIBE_DAILY_CAP', 40)` (above parse: empty-transcript retries and outbox re-drains legitimately transcribe more often than they parse). **B12:** lower `MAX_AUDIO_BYTES` to `5 * 1024 * 1024`, byte-for-byte the `file_size_limit = 5242880` on the audio bucket (0004:25); a real 2-minute take at HIGH_QUALITY is ~1.9 MB. The 413 check stays before the budget consume. No stale "25 MiB" reference may survive outside dated audit archives.
- **weekly-reflection** — `REFLECT_DAILY_CAP = capFromEnv('REFLECT_DAILY_CAP', 5)`. Gate **after** the cached-reflection and `MIN_ENTRIES` checks so cache hits and thin weeks cost nothing; the cap only bounds a hostile client walking `weekStart` values.
- Budget is consumed before the vendor call and **not released** on vendor failure. This is a decided trade (server-decided, no farming vector, one fewer RPC); the consequence is that copy must never assert the user "spent" their notes on a day the vendor failed — phrase copy as "used up" / "for today", not as blame.

### 2.5 Client — `src/features/parsing/api.ts` and `schema.ts`

- `PipelineError` gains `reason?: 'daily-limit' | 'ai-unavailable'` and `retryAt?: number` (device-clock ms). Callers branch on `reason`, never on message text.
- `schema.ts`: add
  ```ts
  export const budgetDenialSchema = z.object({
    reason: z.enum(['daily-limit', 'ai-unavailable']).optional(),
    resetAt: z.string().datetime().optional(),
  }).passthrough();
  ```
  and let `parseFallbackSchema` extend it. **All three** consumers (transcribe path, parse path, reflectionQueries) validate the denial body through this schema — SPEC §8 says every Edge Function response is zod-validated; do not duck-type two of the three.
- One exported mapper, `budgetDenial(body)`, used by every consumer: `reason` → `t('errors.dailyAiLimit' | 'errors.aiUnavailable')` (transcribe daily-limit needs no separate key — the foreground parks the take before any message renders; do not add an orphaned `errors.dailyVoiceLimit`). `resetAt` → `retryAt = Date.parse(resetAt)` only if finite.
- Parse path: a 429 with a fallback body returns `{ degraded: true, degradedReason: 'daily-limit', retryAt }` (it does not throw). A 503 throws a non-network `PipelineError` with `reason: 'ai-unavailable'` — never a silent degrade, and never the supabase generic "non-2xx" message.
- `isNetworkFailure` stays false for both reasons: a denial must not be mistaken for offline.

### 2.6 Copy — `src/locales/en.json` (copy-tone-editor gates every key)

Keys the flows need (final wording is copy-tone-editor's call; all lowercase, no exclamation, no blame, name the way forward):

- `errors.dailyAiLimit` — "today's AI notes are used up — this one saves as a plain journal entry"
- `errors.aiUnavailable` — "couldn't reach the AI check just now — try again in a moment"
- `outbox.savedForTomorrow.title/message` — the take is kept and will process after the reset
- `talk.aiPaused.title` — "saving plainly today" (pairs with `errors.dailyAiLimit` on the review push)
- `progress.reflection.dailyLimit.title/message` — "today's reflections are used up — try again tomorrow"
- The transcribe `ai-unavailable` alert must not pair a "couldn't hear that back" title with a budget-check body; give it a title that names what actually failed.

No key may exist that no screen renders.

### 2.7 Foreground capture — `src/app/(tabs)/index.tsx`

The transcribe alert today has two exits: "try again" (futile until the cap lifts) and "discard" (deletes the only copy of the take). A denial must never land there.

- Add `parkTake(copy, retryAt)`: `enqueueVoice(uri, durationMs, startedAt, keepAudio, nextAttemptAt)` — custody moves to `Paths.document`, the take survives to the drain after the reset. Reuse it for the existing offline branch so the enqueue-failure rollback stays single-sourced.
- Route **both** `reason === 'daily-limit'` (with `retryAt`) **and** `reason === 'ai-unavailable'` (no `retryAt`, generic saved-offline copy) into `parkTake` and `return` before the alert.
- `parkTake`'s own enqueue-failure alert must not offer a futile retry for a known-until-tomorrow cap: offer a words-preserving exit (open the type overlay, or leave the cache file under the sweep's custody). Discard must never be the only way out of an alert.
- Parse path: after `router.push` to Review with a `degradedReason === 'daily-limit'` result, show the `talk.aiPaused` notice so the user knows structure and the crisis banner are off for the day.

### 2.8 Outbox drain — `src/features/outbox/useOutbox.ts` and `outboxStore.ts`

- `OutboxItem` gains `nextAttemptAt` semantics wide enough for a UTC-midnight park: raise `MAX_DEFER_MS` to 26 h; `isDue` uses it.
- On a transcribe denial (`reason` present on the thrown error): **no strike**.
  - `daily-limit` with a finite future `retryAt`: `nextAttemptAt = min(retryAt, now + MAX_DEFER_MS − 60 s)` (convert the server instant into a device-clock deadline and clamp inside the horizon — a skewed device must not hot-loop).
  - `daily-limit` with a missing/past `retryAt`: defer with an escalating interval, `min(BACKOFF_BASE_MS * 2 ** defers, 30 min)`, using a separate `defers` counter — never a fixed 30 s.
  - `ai-unavailable`: take a **normal strike** and the existing geometric backoff. It is a server failure; the 3-strike degrade/`stuck` ladder is exactly the right shape and guarantees termination. An unbounded no-strike loop would re-upload full audio every 30 s for the length of an outage (the first version had this bug).
- A denial is per-user, so it is global to the pass: on a denial, apply the computed deadline to every remaining due item (or end the pass) instead of uploading each one to be refused by the same counter.
- Parse path in the drain: **read `degradedReason`/`retryAt`** from `parseTranscript`. On `daily-limit`, leave the item `pending` with `nextAttemptAt = retryAt` (the transcript is already persisted, nothing is at risk) so it gets a real parse after the reset — do not silently write a `model: 'fallback'` item to `ready`. Because `PARSE_DAILY_CAP` (30) < `TRANSCRIBE_DAILY_CAP` (40), the parse cap is the *likely* one to hit.
- Timer: when `next − now > MAX_TIMER_MS`, re-arm at a coarse cadence (e.g. 30 min) or rely on the AppState/NetInfo listeners — do not re-arm a no-op drain every 5 minutes for 24 hours.

### 2.9 Reflections — `src/features/progress/reflectionQueries.ts`, `ReflectionCard.tsx`

Validate the error body with `budgetDenialSchema`; throw typed errors for `daily-limit` (`DailyLimitReached`) and `ai-unavailable` (`AiUnavailable`) **before** the generic `throw new Error(detail.error)`; the card alerts `t('progress.reflection.dailyLimit.*')` / `t('errors.aiUnavailable')`. The server literal must never render.

### 2.10 Docs

- `README.md`: setup step 2 runs migrations 0001 → 0005 (or `npx supabase db push`) with a bold "apply 0005 before deploying the functions"; the deploy step deploys all four functions; the optional-overrides list documents `PARSE_DAILY_CAP` / `TRANSCRIBE_DAILY_CAP` / `REFLECT_DAILY_CAP` (defaults 30 / 40 / 5; range 1–200; blank or invalid → default).
- `docs/store/data-safety.md` owner checklist: add 0005 + the three AI functions to the apply-then-deploy step.
- `docs/qa/edge-cases.md`: add the hand-executable `capFromEnv` table (unset → 30; `'50'` → 50; `'abc'` → 30; `''` → 30; `'12.7'` → 12; `'-5'` → 30; `'999'` → 200; `Infinity`/`1e999` → fallback + `console.error`). **Do not claim an EC10 outbox test exists unless it does** — the first version's matrix certified coverage that was absent.

## 3. Open decisions (owner's call — record the answer in SPEC.md, then implement)

1. **§9.8 crisis headroom.** Past the parse cap every entry is built by `journalOnlyEntry`, which hardcodes `sensitive: false`, so the crisis-resource banner cannot render for the rest of the day — a cost knob now controls a safety surface. Options: exempt a small reserve of parses from the cap; run a sensitive-only classification when the cap is spent; or floor the configurable cap above expected daily usage. Minimum: write the decision into SPEC §9.8.
2. **Retention window.** Prune keeps yesterday + today. Confirm that is enough for support/debug, or widen.

## 4. Test plan (qa-test-writer gates; every title EC-tagged, `EC-` cases cite `SPEC §11 P3-3`)

`src/features/parsing/__tests__/api.test.ts` — use a shared `httpError(status, body)` helper so fixtures carry a real `status`:
- transcribe 429 → `PipelineError` with `reason: 'daily-limit'`, `retryAt` = parsed `resetAt`, app copy, `isNetworkFailure` false.
- parse 429 with fallback → `degraded: true`, `degradedReason: 'daily-limit'`, `retryAt`, words preserved, `logs: []`.
- parse 503 → throws, `reason: 'ai-unavailable'`, message is `t('errors.aiUnavailable')`, **not** the server literal and **not** the supabase generic (use an unmistakable fixture literal such as `'SERVER LITERAL MUST NOT REACH THE USER'`).
- transcribe 503 → same mapping.
- unparseable `resetAt` → no `retryAt`, still `reason: 'daily-limit'`.

`src/features/outbox/__tests__/useOutbox.test.ts` (EC10):
- spent cap defers to `retryAt`, `failures` unchanged, `status` pending, one upload attempt;
- the same item processes on the first drain after the reset;
- `ai-unavailable` takes a strike and reaches a terminal state across passes;
- cap denial with no parseable `retryAt` defers with escalation, never a fixed 30 s;
- a park 24 h out is **not** due (pins `MAX_DEFER_MS`), paired with the existing clock-skew case.

`src/features/progress/__tests__/reflectionQueries.test.ts` (new): 429 → `DailyLimitReached`; 503 → app copy, never the server literal.

Edge Functions have no jest reach; `capFromEnv` and the 401/429/503 branching are covered by the hand table until a `deno test` target for `_shared/` exists (backlog).

## 5. Acceptance checklist

- [ ] `0005_ai_usage.sql` committed, idempotent, explicit grants, apply-order header, post-apply checks.
- [ ] `_shared/limits.ts` committed (**verify both new files appear in `git show --stat`** — the first version left them untracked).
- [ ] Caps enforced in all three functions before the vendor call; `budgetMs` logged; one measured p95 cited.
- [ ] `MAX_AUDIO_BYTES` = 5 MiB (B12).
- [ ] Every denial body zod-validated on the client; one `budgetDenial` mapper; no orphaned en.json key; no server literal reaches the UI on this build.
- [ ] Foreground: both denial reasons park the take; no alert whose only exit is discard.
- [ ] Drain: daily-limit defers without strike (clamped, escalating), ai-unavailable strikes, degraded parses defer instead of freezing, denial ends the pass, coarse re-arm.
- [ ] Reflections handle both reasons with typed errors.
- [ ] README / data-safety / edge-cases updated; edge-cases claims only tests that exist.
- [ ] Gates run: `edge-function-reviewer`, `supabase-security-auditor`, `privacy-guard`, `reliability-reviewer`, `qa-test-writer`, `copy-tone-editor` — all SHIP.
- [ ] Deploy order: apply 0005 → `npx supabase functions deploy transcribe parse-entry weekly-reflection`.
