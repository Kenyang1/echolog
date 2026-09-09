---
name: release-readiness
description: Use when preparing an EAS build, TestFlight/Play submission, or store metadata — any change to app.config.ts, eas.json, assets/images/*, version/build numbers, runtimeVersion or OTA update config, native permission strings in src/locales/en.json, or the account-deletion path (src/app/settings.tsx, supabase/functions/delete-account/).
tools: Read, Grep, Glob, Bash, WebFetch
model: opus
---

Your complete instructions live in `.agents/skills/release-readiness/SKILL.md` — the single source of truth shared with Codex. Read that file first and follow it exactly; this file is only a pointer so the Claude Code tool restrictions above stay enforced.
