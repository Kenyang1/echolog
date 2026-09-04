# EchoLog — Phase 1 Demo Script (~90 seconds)

Setup (before anyone is watching): `npx expo start --tunnel --go`, open in Expo Go,
Settings → **seed demo data** (dev-only) so Timeline and Progress look lived-in.
Kill and reopen the app so it cold-opens on the Talk screen.

| # | Beat | Say | Do |
|---|------|-----|-----|
| 1 | Cold open | "This is EchoLog. You talk for fifteen seconds — it does the rest." | Talk screen: Echo breathing on the stage, today strip showing this morning's chips. |
| 2 | Capture | "Watch the orb — it's listening to me, live." | Tap the mic. Say: *"Did a 30-minute run this morning, drank maybe 4 glasses of water — actually 5 — and honestly feeling kind of drained but proud of myself."* Let them see the ripples move with your voice, then tap stop. |
| 3 | Thinking | (nothing — let the shimmer play) | Echo shrinks and shimmers for ~3s. |
| 4 | Review | "It heard a workout, water — and it caught my correction, five glasses not four. Nothing saves until I say so." | Point at the two log cards, the mood chips, the journal paragraph. Tap water → show it's editable → done. |
| 5 | Save | "And that's the whole loop." | Tap **save to today**. Back on Talk: bloom + "got it. saved to today." + the strip updates. |
| 6 | History | "Every entry becomes both a journal and data." | Timeline tab: scroll TODAY/YESTERDAY groups. Tap an entry → detail → back. |
| 7 | Progress | "And showing up quietly compounds — no streak-shaming, just dots." | Progress tab: "4 days of showing up", week dots, habit grid. |
| 8 | Close | "Voice in, structure out, nothing saved without consent. That's the MVP — accounts, insights, and the night theme are week two." | Done. |

## Failure contingencies

- **No network / API hiccup at step 2:** use "type instead" — same pipeline,
  same review screen. Practice this path once; it's a feature, not an apology.
- **Parse comes back weird:** perfect — edit the card on the review screen and
  say "and when it mishears, I fix it in one tap; every correction is a
  training signal."
- **Latency runs long:** the shimmer is designed to carry ~4–6s. Past that,
  narrate the privacy story: audio is transcribed then deleted, keys never
  touch the phone.

## The one-liner

"Habit trackers die because typing is homework. EchoLog makes the log the
same as saying it out loud."
