# Prompt 1 — paste into Codex (generates the mock)

Act as a senior mobile product designer with elite visual taste. Design a high-fidelity mock of **EchoLog**, a voice-first habit, mood, and journal tracker for iOS. I will hand your mock to another tool to implement, so composition and polish matter more than code quality.

## Output format

ONE fully self-contained `mockup.html` — no CDNs, no external fonts or images (system font stack is fine; draw everything with CSS/SVG). Render **6 iPhone artboards (390×844, rounded frame, status bar)** side by side on a dark neutral canvas, each labeled underneath. Subtle CSS animation is welcome (the mascot's breathing loop); no frameworks.

## The product in one line

The user talks for ~15 seconds; AI turns it into a polished journal entry plus structured habit logs (workout, water, sleep, mood, meditation) that the user confirms before saving.

## Non-negotiable rules (everything else is your creative call)

1. **Echo, the mascot, is a soft luminous orb of concentric sound-wave ripples** with a violet→teal radial glow. **No face, no eyes, no limbs, no speech bubbles.** It expresses only through scale, ripple amplitude, motion, and color temperature. It may peek from behind sheets as a glowing arc, and its ripple arcs may appear as decorative geometry.
2. Palette direction (refine freely within it): warm cream chrome `#FAF8F4`, lavender wash `#EFEBFA`, violet-black ink `#1C1633`, primary violet `#6D5DF6`, and a **deep-violet "stage" `#17132B`** — the dark panel where Echo lives and glows inside the otherwise light app. Orb gradient `#8E7BFF → #5EEAD4`. Mood ramp for mood UI: violet `#A78BFA` → dusty blue `#8FA6E8` → teal `#5EEAD4` → amber `#FFC978` → coral `#FF9E7D`.
3. Tone: calm, warm, Gen Z friendly, **never childish**. Copy is lowercase-friendly, no exclamation marks, no guilt ("welcome back", never "you broke your streak"). No ALL-CAPS headlines (tiny letterspaced eyebrow labels are fine). No confetti explosions, no alarm-red.
4. Bottom tab bar on main screens: **talk · timeline · progress**.

## The 6 artboards and what each must contain

1. **Onboarding — welcome.** Full-bleed violet stage, Echo as hero, headline "say it. it's saved.", one supporting line, pill CTA "get started".
2. **Talk (idle) — the home screen.** Cream chrome; eyebrow date + big "today"; a "logged today" strip (e.g. chips: "workout ✓", "water · 3 glasses"); a dark stage panel with Echo breathing; a large mic button; a small keyboard-fallback icon.
3. **Talk (recording).** The stage takes over; Echo enlarged with amplitude ripples; live timer "0:12"; caption "listening…"; a stop control.
4. **Review & confirm.** A light sheet sliding over the dimmed stage, Echo peeking behind its top edge. Contents: two parsed log cards ("workout — run · 30 min", "water — 5 glasses") with category icons and edit affordances; a mood row (score 3, labels "drained · proud"); an editable journal paragraph ("Got a 30-minute run in this morning and kept up with water — five glasses. Feeling kind of drained, but honestly proud of myself."); primary pill "save to today" + quiet "discard".
5. **Timeline.** Cream; day headers ("today", "yesterday"); entry cards with a journal snippet, tiny category chips, and a mood dot in the mood-ramp color.
6. **Progress.** Streak card "4 days of showing up" (one hand-written-style micro-caption allowed); a 7-day × category dot grid; a mood trend line colored by the mood ramp.

## Quality bar

Premium consumer app (think Headspace × Arc × Airbnb polish), soft chubby radii (cards ~24, pills), generous negative space, depth from the orb's glow rather than heavy shadows. Avoid: template dashboards, cards-inside-cards-inside-cards, kids'-app energy, clinical wellness gray. Surprise me with composition — the constraints above are the only fence.

---

# Prompt 2 — paste into Claude afterwards (recreates it under the PDS)

Attached: screenshots of a design mock for EchoLog, plus `DESIGN.md`, the product design system. Recreate the mock's screens faithfully — same layouts, compositions, hierarchy, and ideas — but conform **strictly** to DESIGN.md tokens (colors, radii, type, motion, copy tone, Echo rules). Wherever the mock conflicts with DESIGN.md, **DESIGN.md wins**; keep the mock's composition and drop its styling. Flag each conflict you resolved in a short list at the end.
