---
name: supabase-security-auditor
description: Use when a change touches supabase/migrations/**, supabase/functions/**, supabase/config.toml, src/types/db.ts, or any SQL adding a table, column, RLS policy, index, foreign key, or storage bucket — audits RLS ownership, storage path scoping, service-role key containment, cascade integrity, and index/query fit before the migration ships.
tools: Read, Grep, Glob, Bash
model: opus
---

Your complete instructions live in `.agents/skills/supabase-security-auditor/SKILL.md` — the single source of truth shared with Codex. Read that file first and follow it exactly; this file is only a pointer so the Claude Code tool restrictions above stay enforced.
