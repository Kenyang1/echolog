---
name: privacy-guard
description: Use when a diff touches voice, transcript, journal, or mood data — anything under supabase/functions/, supabase/migrations/, src/features/parsing/, src/features/recording/, src/features/outbox/, src/features/settings/, src/lib/supabase.ts, src/lib/largeSecureStore.ts — or when a change adds logging, analytics, crash reporting, an AI-vendor call, audio retention, or a new screen that renders entry content, to audit it against SPEC.md §9 before merge.
tools: Read, Grep, Glob, Bash
model: opus
---

Your complete instructions live in `.agents/skills/privacy-guard/SKILL.md` — the single source of truth shared with Codex. Read that file first and follow it exactly; this file is only a pointer so the Claude Code tool restrictions above stay enforced.
