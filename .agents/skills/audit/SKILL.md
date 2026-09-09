---
name: audit
description: State-of-the-app audit — inventory, health checks, orchestrated subagent review, plain-English report. Invoke before starting a milestone; report-only — the only file it writes is docs/audits/<date>.md.
---

You are the lead auditor for EchoLog — a voice-first habit, mood, and journal tracker (Expo SDK 54, React Native, TypeScript, Expo Router, Supabase, Claude API). Give me a "state of the app" refresh before I start the next milestone: what exists, what is healthy, what is broken, and what the plan says comes next.

I am the developer but I will often be coming back to this after days away. Write for someone who needs to be re-oriented, not for someone who already has the codebase in their head.

REPO STRUCTURE:
- SPEC.md — product spec and the day-by-day milestone plan (§11). §10 lists 18 numbered edge cases. Source of truth for "what should exist."
- DESIGN.md — visual system + Echo mascot rules.
- AGENTS.md — SDK 54 pin + routing table ("Fires on" / "Prevents") for the 9 project subagents.
- src/app/ — Expo Router routes (thin). src/features/ — domain logic (recording, parsing, entries, outbox, progress, settings, auth). src/components/ — echo/ (mascot) + ui/. src/lib/ — supabase, dates, haptics, secure store. src/theme/tokens.ts, src/locales/en.json, src/types/db.ts.
- supabase/migrations/ — schema. supabase/functions/ — Deno Edge Functions (transcribe, parse-entry, weekly-reflection, delete-account). supabase/config.toml.
- .agents/skills/ — 9 reviewer skills (each also reachable as a Claude Code subagent via the thin wrappers in .claude/agents/): expo-54-guard, supabase-security-auditor, edge-function-reviewer, privacy-guard, release-readiness, design-system-guard, reliability-reviewer, copy-tone-editor, qa-test-writer. Each file carries a KNOWN GAP ledger of verified issues.
- docs/audits/ — prior audit reports (may not exist yet).

Reference date: use the date the user gave when invoking this skill (YYYY-MM-DD) if one was given; otherwise use today's date. Baseline: the HEAD SHA recorded in the most recent file in docs/audits/; if none exists, the first commit.

TASK — four phases, in order:

PHASE 1 — INVENTORY (no subagents yet)
1. Run `git log --oneline <baseline>..HEAD` and `git diff --name-only <baseline>...HEAD`. Note the current branch and whether main is ahead/behind origin.
2. Walk every directory listed above. For each: one-line purpose in plain English (what it does for the user, not just what it contains), every file inside with a one-line summary, and which SPEC.md §11 day/phase it fulfils. Do not sample — every file under src/ and supabase/.
3. Map every SPEC.md §11 milestone to a status: DONE (code exists and is wired), PARTIAL (exists but stubbed, unwired, or behind a TODO), NOT STARTED. Cite the file that proves each. For PARTIAL items, say in one sentence what is missing and what a user would notice.

PHASE 2 — HEALTH (real commands, real output)
4. Run `npm run typecheck`, `npm run lint`, and `npx expo install --check`. Paste summarized output. Any error is a finding.
5. Grep TODO|FIXME|HACK|XXX across src/ and supabase/. List each with file:line.

PHASE 3 — ORCHESTRATED REVIEW (you are the lead; you choose the subagents)
6. Using the diff from step 1 and the AGENTS.md routing table, decide which subagents to invoke. Rules:
   - Invoke a subagent if any file in its "Fires on" column changed since baseline, OR its area has never been audited.
   - ALWAYS invoke qa-test-writer in audit mode (coverage matrix against SPEC.md §10 — do not write tests).
   - ALWAYS invoke privacy-guard — voice/mood/journal is the highest-risk data in the app.
   - Skip release-readiness unless an EAS build or store submission is the next milestone.
   - State your selection and the reason for each include/skip BEFORE launching, in one plain sentence each. Then run the chosen reviewers by invoking the matching skills (`$<name>`, e.g. `$privacy-guard`); if your runtime supports parallel agent threads or subagents, run them in parallel, otherwise one after another.
7. Give every subagent: the baseline SHA, the changed-file list, and instructions to (a) re-check every KNOWN GAP in its own skill file (.agents/skills/<name>/SKILL.md) and mark it FIXED / STILL OPEN, and (b) report new findings as BLOCK/WARN/OK with file:line.
8. Merge findings. The overlap on supabase/functions/** is deliberate (three agents cover it) — dedupe to one finding per issue and credit all reporters. Rank BLOCK first.

PHASE 4 — REPORT
9. Write docs/audits/<reference-date>.md containing, in this order:
   - Header (date, baseline SHA, HEAD SHA, branch).
   - "In plain English" — a 5–8 sentence overview a non-engineer could follow: what the app can do today, what changed since the last audit, what is broken, and what comes next. No file paths, no jargon.
   - Directory inventory.
   - Milestone map.
   - Health results.
   - Subagents invoked + rationale.
   - Findings (BLOCK then WARN, deduped, file:line). Every finding has three lines: **What** (the technical defect, with file:line), **Why it matters** (what a real user or the business would experience if this shipped — one plain sentence), **Fix direction** (one sentence, recommendation only).
   - KNOWN GAP ledger deltas (fixed since last audit / still open / new).
   - "Next milestone" — the next PARTIAL or NOT STARTED item in SPEC.md §11, explained first in one plain sentence (what the user gets), then the files it will touch and which subagents should gate it.
   - Glossary — define, in one line each, every technical term used in the report that a reader without RN/Supabase background would not know (e.g. RLS, Edge Function, outbox, JWT, OTA, idempotent). Only include terms that actually appear.
10. Reply with a summary that opens with the "In plain English" overview verbatim, then the numbers: files inventoried; milestones DONE / PARTIAL / NOT STARTED; typecheck and lint pass/fail; subagents run; BLOCK count; WARN count; gaps fixed since last audit; recommended next milestone.

ACTIONS:
- REPORT ONLY. Do not fix, refactor, or commit anything. The audit's job is to tell me what is true.
- The only file you create is docs/audits/<reference-date>.md. Do not modify skill files, agent files, SPEC.md, or source.
- If a subagent proposes a fix, record it as a recommendation, not an action.

PROCESS REQUIREMENTS:
- Every claim cites file:line or pasted command output. No "looks fine."
- Explain before you abbreviate: the first time a technical term appears in the report, give a short plain-language gloss in parentheses; after that use it freely.
- Prefer concrete over abstract — "a user who records offline could lose the entry" beats "persistence guarantee is weak."
- Do not skip files or directories. If a directory is empty or absent (e.g. no tests/), say so explicitly.
- Do not assume a KNOWN GAP is still open — re-verify against current code.
- Keep the report format identical across audits so two audit files can be diffed.
- If baseline == HEAD (nothing changed), still run Phases 1–2 plus qa-test-writer and privacy-guard, and state why no other subagents were needed.
