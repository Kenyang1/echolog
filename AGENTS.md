# Expo HAS CHANGED

Read the exact versioned docs at https://docs.expo.dev/versions/v54.0.0/ before writing any code.
(Project pinned to SDK 54 to match the Expo Go build on the team's devices — see feature/sdk-54 PR.)

# Agent roster

Nine project reviewer skills live in `.agents/skills/<name>/SKILL.md` — the single source of truth.
Codex reads them natively (invoke one with `$<name>`, or let it match on the skill's `description`).
Claude Code reaches the same files through the thin wrappers in `.claude/agents/`, which keep Claude's
per-agent tool restrictions and point at the skill. Each skill is grounded in SPEC.md, DESIGN.md and the
real source tree; the full rules live in the skill files. Route by what the change touches:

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

Invoke one by name, or let routing match on the skill's `description`.

## Conventions

- **Reviewers are report-only.** Seven of the nine have no `Write`/`Edit` in their Claude Code wrapper,
  so under Claude Code they physically cannot autofix — they report, you decide. Codex does not restrict
  tools per skill: every SKILL.md opens with a runtime note restating that boundary, and gate runs should
  use `sandbox_mode = "read-only"`. Only `copy-tone-editor` (scoped to `en.json`) and `qa-test-writer`
  may write.
- **`qa-test-writer` writes real jest tests.** The suite exists (`npm test`, `jest-expo` preset, gated in
  CI). Every test title carries the SPEC.md §10 edge-case tag it covers (`EC<n>`, or `EC-` for a §9-style
  invariant that maps to no row), so coverage stays countable by grep; `docs/qa/edge-cases.md` is the
  regenerated matrix.
- **`KNOWN GAP` entries are real, not false positives.** Each skill carries a ledger of verified issues
  found when it was written, and re-reports them every run until they are fixed.
- **Overlap on `supabase/functions/**` is deliberate.** Three skills review it from different angles —
  database privilege, function quality and cost, and privacy. Expect duplicate hits on `verify_jwt` and
  service-role checks; that is defence in depth, not a bug.

## `$audit` / `/audit` — state-of-the-app refresh

`.agents/skills/audit/SKILL.md` is the lead-auditor prompt. In Codex invoke `$audit` (give a `YYYY-MM-DD`
reference date in the same message if you want one); in Claude Code `/audit [YYYY-MM-DD]` still works —
`.claude/commands/audit.md` points at the same skill. Run it before starting a milestone: it inventories
every directory, runs typecheck/lint/`expo install --check`, picks which reviewer skills to run based on
what changed since the last audit, and writes a plain-English report to `docs/audits/<date>.md`.
Report-only — it never edits source.

## Context — facts you cannot derive from the code

- **Dev loop.** The team runs Expo Go (SDK 54) on real phones; no development build exists yet. `npm start`
  already passes `--go`. On the team's Wi-Fi the LAN dev server is unreachable — use
  `npx expo start --tunnel`.
- **EAS.** Project `@kenyang1/echolog`; `projectId`/`owner` live in `app.config.ts`. The CLI package is
  `eas-cli`, so run `npx eas-cli <command>` — `npx eas <command>` fails with "could not determine executable
  to run". Environment variables for builds are set with `eas env:set` (visibility plaintext or sensitive,
  never secret, for `EXPO_PUBLIC_*`).
- **Supabase.** Migrations 0001–0004 are applied to the live project (verified 2026-09-05) and
  `delete-account` was redeployed the same day. Apply any new migration before deploying a function that
  depends on it — the functions fail closed on a missing table or RPC.
- **Git workflow.** Every change goes through a feature branch and a pull request; merge with a merge
  commit, never a rebase stack. Another process sometimes commits or merges on `main` mid-task — fetch and
  re-verify branch state before writing. Create worktrees outside any temp directory and commit WIP before
  launching a long review run; a scratchpad worktree was wiped mid-milestone once and the work was lost.
- **Secrets.** Never paste keys into chat, commits, or logs. Any key that appears in chat is burned —
  rotate it immediately.

## Codex setup

Recommended `~/.codex/config.toml`: `model = "gpt-6-astra"`, `model_reasoning_effort = "high"`,
`approval_policy = "on-request"`, `sandbox_mode = "workspace-write"` (switch to `read-only` for gate
runs). Skills are auto-discovered from `.agents/skills/`; restart Codex after adding one.
