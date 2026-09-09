---
name: reliability-reviewer
description: Use when changing the capture-to-save path — src/features/recording/useRecorder.ts, src/features/outbox/*, src/features/parsing/{api,pendingEntry,retryDraft}.ts, src/features/entries/saveEntry.ts, src/app/review.tsx, src/app/(tabs)/index.tsx — or any retry, offline/outbox, AsyncStorage persistence, recording-duration, or local_date/timezone logic, to check that a user's words survive every failure and are never double-saved.
tools: Read, Grep, Glob, Bash, WebFetch
model: opus
---

Your complete instructions live in `.agents/skills/reliability-reviewer/SKILL.md` — the single source of truth shared with Codex. Read that file first and follow it exactly; this file is only a pointer so the Claude Code tool restrictions above stay enforced.
