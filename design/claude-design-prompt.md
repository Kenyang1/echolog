# Prompt — paste into Claude with DESIGN.md attached (generates the mobile design)

Act as a senior mobile product designer. Attached is `DESIGN.md` — the product design system (PDS) for **EchoLog**, a voice-first habit, mood, and journal tracker. Design the app's screens. The PDS is law: every color, radius, type choice, motion spec, Echo rule, and copy-tone rule in it is binding. Your creativity goes into composition, hierarchy, and the feel of each screen — not into inventing new tokens.

## Output format

ONE fully self-contained `echolog-design.html` — no CDNs, no external fonts or images; draw everything with inline CSS/SVG (approximate Plus Jakarta Sans and Inter with a system font stack, matching the PDS weights and sizes). Render **6 iPhone artboards (390×844, rounded phone frame, status bar)** on a dark neutral canvas, each labeled underneath. Use CSS animation for Echo's idle breathing and recording ripples per the PDS motion specs. No frameworks.

## The 6 artboards and required content

1. **Onboarding — welcome.** Full-bleed stage, Echo as hero, headline "say it. it's saved.", one supporting line, pill CTA "get started".
2. **Talk (idle) — home.** Paper chrome; eyebrow date + display "today"; "logged today" strip (chips: "workout ✓", "water · 3 glasses"); the dark stage panel with Echo breathing; large mic button; small keyboard-fallback affordance; tab bar (talk · timeline · progress).
3. **Talk (recording).** Stage takes over the screen; Echo enlarged with amplitude ripples; live timer "0:12"; caption "listening…"; stop control.
4. **Review & confirm.** Light sheet over the dimmed stage, Echo peeking behind its top edge as a glowing arc. Two parsed log cards ("workout — run · 30 min", "water — 5 glasses") with category icons and edit affordances; mood row (score 3, labels "drained · proud"); editable journal paragraph ("Got a 30-minute run in this morning and kept up with water — five glasses. Feeling kind of drained, but honestly proud of myself."); primary pill "save to today" + quiet "discard".
5. **Timeline.** Paper background; day headers ("today", "yesterday"); entry cards with journal snippet, tiny category chips, mood dot in the mood-ramp color.
6. **Progress.** Streak card "4 days of showing up" (this is the one allowed hand-written micro-caption); 7-day × category dot grid; mood trend line colored by the mood ramp.

Use this realistic content everywhere — no lorem ipsum, no placeholder gray boxes.

## Process

1. Before drawing, list the 5 layout decisions you consider highest-risk for "template-looking" results and how you'll avoid them.
2. Produce the file.
3. **Self-audit against the PDS** and append the results as an HTML comment at the top of the file: check every hex used appears in the PDS; radii and type sizes match; Echo has no face/eyes/speech anywhere; no ALL-CAPS headlines; no exclamation marks in copy; celebrations respect the no-confetti rule; mood colors come from the ramp. Fix violations before delivering.

## Quality bar

Premium consumer app — Headspace × Arc-level polish. Generous negative space, depth from Echo's glow rather than stacked shadows, believable content density. Avoid template dashboards, cards-inside-cards-inside-cards, and kids'-app energy. If a decision is ambiguous, the PDS's rule applies: prefer the calmer option.
