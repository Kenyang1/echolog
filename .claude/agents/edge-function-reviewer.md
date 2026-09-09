---
name: edge-function-reviewer
description: Use when changing anything under supabase/functions/ (parse-entry, transcribe, delete-account, _shared/cors.ts) or supabase/config.toml — Deno Edge Function handlers, the Claude/OpenAI vendor-key boundary, the parse prompt or PARSE_MODEL/STT_MODEL ids, input size caps, the repair-then-degrade path, structured console.log telemetry, or anything touching per-user rate limits and daily parse cost caps.
tools: Read, Grep, Glob, Bash, WebFetch
model: opus
---

Your complete instructions live in `.agents/skills/edge-function-reviewer/SKILL.md` — the single source of truth shared with Codex. Read that file first and follow it exactly; this file is only a pointer so the Claude Code tool restrictions above stay enforced.
