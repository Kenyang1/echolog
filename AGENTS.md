# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v54.0.0/ before writing any code.
(Project pinned to SDK 54 to match the Expo Go build on the team's devices — see feature/sdk-54 PR.)

# Agent roster

Nine project subagents live in `.claude/agents/`. Each is grounded in SPEC.md, DESIGN.md and the real
source tree; the full rules live in the agent files. Route by what the change touches:

| Agent | Fires on | Prevents |
|---|---|---|
| `expo-54-guard` | any `expo-*` / Reanimated API, `package.json` versions, `app.config.ts` plugins | pre-54 API shapes, silent SDK version drift |
| `supabase-security-auditor` | `supabase/migrations/**`, RLS policies, storage buckets, `src/types/db.ts` | missing RLS, unscoped storage paths, service-role key leakage, client-writable privilege columns |
| `edge-function-reviewer` | `supabase/functions/**`, `supabase/config.toml` | vendor-key exposure, missing `verify_jwt`, uncapped AI spend, unvalidated responses |
| `privacy-guard` | voice / transcript / journal / mood data, logging, analytics, AI-vendor calls | entry content in logs or crash reports, audio kept without opt-in, over-sharing to vendors |
| `release-readiness` | `app.config.ts`, `eas.json`, assets, version/build numbers, the deletion path | store-blocking config gaps; run it before every EAS build |
| `design-system-guard` | UI under `src/components/`, `src/app/`, `src/features/` | off-token colour/type/motion, Echo mascot violations |
| `reliability-reviewer` | capture→save path, outbox, retry, AsyncStorage, timezone logic | lost entries, double-saves, wrong `local_date` |
| `copy-tone-editor` | `src/locales/en.json`, any user-facing string | off-voice copy, guilt/streak-shame framing, hardcoded strings |
| `qa-test-writer` | test cases, edge-case coverage audits | untested logic; tracks SPEC.md §10's 18 edge cases by number |

Invoke one by name, or let routing match on the agent's `description`.

## Conventions

- **Reviewers are read-only by construction.** Seven of the nine have no `Write`/`Edit` in their
  frontmatter, so they physically cannot autofix — they report, you decide. Only `copy-tone-editor`
  (scoped to `en.json`) and `qa-test-writer` can write.
- **`qa-test-writer` has two modes.** This repo has no test runner today, so it writes test cases as an
  executable-by-hand spec under `docs/qa/`. Once a runner is installed it writes real test files instead.
  Every case carries the SPEC.md §10 edge-case number it covers, so coverage gaps stay countable.
- **`KNOWN GAP` entries are real, not false positives.** Each agent file carries a ledger of verified
  issues found when it was written, and re-reports them every run until they are fixed.
- **Overlap on `supabase/functions/**` is deliberate.** Three agents review it from different angles —
  database privilege, function quality and cost, and privacy. Expect duplicate hits on `verify_jwt` and
  service-role checks; that is defence in depth, not a bug.

## `/audit` — state-of-the-app refresh

`.claude/commands/audit.md` is the lead-auditor prompt. Run `/audit` (optionally `/audit YYYY-MM-DD`)
before starting a milestone: it inventories every directory, runs typecheck/lint/`expo install --check`,
picks which of the nine subagents to invoke based on what changed since the last audit, and writes a
plain-English report to `docs/audits/<date>.md`. Report-only — it never edits source.
