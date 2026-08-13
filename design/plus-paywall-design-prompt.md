# Prompt — EchoLog Plus paywall & onboarding flow (paste into Claude Design with DESIGN.md attached)

You are extending **EchoLog**, a voice-first journaling app. Attached is `DESIGN.md`, the product design system (PDS) — every color, radius, type, motion, copy-tone, and Echo rule in it is binding. These new screens join an existing 13-artboard set; match them exactly (390×844 artboards, night "stage" surfaces for full-bleed moments, cream paper for in-app surfaces).

## Context: the subscription model these screens serve

Free forever: capturing (voice and typing), reviewing, saving, full history, privacy — the core loop is never paywalled. What's metered: **AI understanding** (transcription + habit extraction), because each one costs real money. Free includes a monthly allowance of AI-understood entries; **EchoLog Plus** is unlimited understanding plus insight features (weekly reflections, mood trends, longer recordings). Values: no ads ever, words never sold, no guilt, no fake urgency, no countdown timers. Echo (the faceless orb) may be present but never begs.

## The 5 artboards to design

1. **Onboarding question 1 of 2** — "what brings you here?" with 3–4 warm, selectable answer cards (e.g. "i want to actually stick with journaling" / "keeping track of habits without the homework" / "understanding my moods better" / "all of it, honestly"). Night stage, Echo small and calm, progress dots. Single-select, auto-advances.
2. **Onboarding question 2 of 2** — "how does logging usually go for you?" with answers like "i start strong then fall off" / "typing feels like homework" / "i've never really tried" / "i'm pretty consistent already". Same pattern.
3. **The Plus screen** (shown once at the end of onboarding — dismissible with a clear, non-shameful "maybe later"; also reachable from settings). Key mechanic: **the headline mirrors the user's question-1 answer** (design the template slot, e.g. answer "i start strong then fall off" → headline "let's make this the time it sticks."). Below: 3–4 benefit lines in EchoLog voice (lowercase-friendly, ≤15 words, no exclamation marks) covering unlimited listening, weekly reflections from echo, mood trends over time; a plan toggle — annual framed as its monthly equivalent ("$4.17/mo, billed yearly") preselected, monthly beside it; "start 7 days free" pill CTA; a one-line values note ("no ads. your words are never sold."); quiet "maybe later" text link. No testimonials yet (placeholder slot for later social proof is fine).
4. **The gentle cap moment** — an in-flow sheet that appears when a free user's monthly AI allowance runs out, at the moment they finish a recording. It must feel like information, not punishment: their words are SAFE (the transcript saves as a journal entry no matter what). Copy direction: "echo's listening time is used up for the month — your words are saved either way." Actions: "save as journal" (primary path, always works), "go unlimited" (secondary), "not now". Absolutely no red, no lock icons, no dimmed-out content.
5. **Settings plan card + "why we charge" sheet** — the settings row showing current plan (free with usage shown gently as "14 of 30 entries understood this month", or plus with renewal date + manage/restore), and a small sheet explaining the model in plain warm language: capture is free forever, understanding costs us real compute, subscriptions pay for it and for the people building this, no ads ever.

## Rules

- Copy voice per the PDS: sentence case / lowercase-friendly, zero exclamation marks, zero emoji, no therapy-speak, no guilt ("you're missing out" is forbidden).
- Echo has no face and never speaks in first person.
- The paywall must remain fully understandable and dismissible — hard paywalls are off-brand.
- Deliver as one self-contained HTML file, same conventions as the existing artboard set (system font stand-ins, CSS only, labeled artboards on a dark canvas), with a short PDS self-audit comment at the top.
