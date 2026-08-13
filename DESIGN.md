# EchoLog — Design System Brief

Paste this whole document into Claude together with the reference images. It defines the visual system for EchoLog; treat it as the source of truth whenever generating screens, mockups, illustrations, or UI code.

## What EchoLog is

A voice-first habit, mood, and journal tracker for iOS/Android (React Native). The user speaks for ~15 seconds; AI turns it into a polished journal entry plus structured habit data (workout, water, sleep, mood, meditation), which the user confirms before saving. The mascot, **Echo**, is a soft sound-wave orb that reacts to the user's voice and mood.

**Feel:** calm, personal, warm, a little playful — Gen Z friendly but never childish. A quiet companion, not a gamified coach.

## How to use the attached reference images

Steal composition and warmth, not literal characters:

- **Purple habit-tracker with blob characters** → TAKE: deep-violet color fields, mascot-led onboarding storytelling, chunky rounded type, floating cards on color. LEAVE: multiple characters, faces, speech-bubble dialogue.
- **Lavender axolotl journal app** → TAKE: the mascot-peeking-from-behind-a-card composition, monochrome lavender tint stack, giant pill CTAs, soft two-tone surfaces. LEAVE: the literal cute-animal face.
- **Mood/HRV weather app** → TAKE: mood-as-weather ambient tinting (header/scene color shifts with the user's state), the 5-step mood color ramp, cream base. LEAVE: skeuomorphic weather scenes.
- **Moe green habit app** → the strongest "playful but grown-up" reference. TAKE: bold editorial display type, one-hue discipline (one brand color + cream + near-black), the dark hero panel inside a light app, chunky bottom bar, tiny hand-written-style micro-captions. LEAVE: speech bubbles, confetti bursts.
- **Pet adoption app** → TAKE: clean card hierarchy and generous breathing room. Weakest reference otherwise.
- **Mirai cat crypto app** → TAKE: mascot as *negative space / layout geometry* (shapes of the mascot cut into color fields, peeking over sheet edges) rather than a pasted sticker. This is exactly how Echo should inhabit screens.

## Brand personality

**Is:** calm, warm, soft, luminous, quietly playful, trustworthy with private thoughts.
**Is not:** childish, loud, clinical, gamified-guilt, sticker-pack cute, corporate-wellness.

## Echo — the mascot (non-negotiable rules)

- A soft luminous **orb of concentric sound-wave ripples** with a violet→teal gradient glow. Think "the feeling of being heard."
- **No face, no eyes, no limbs, no speech bubbles, ever.** This is what separates EchoLog from every reference image. Echo expresses through motion, scale, ripple amplitude, and color temperature only.
- Echo may **peek from behind sheets and cards** (axolotl reference) as a glowing arc, and its ripple arcs may be used as **decorative section dividers / negative space** (Mirai reference).
- Echo reacts to real voice amplitude while recording; breathes slowly when idle; shimmers while thinking; blooms one expanding ring on save. On low-mood entries Echo dims and slows — it **never celebrates a sad entry**.
- All written copy is the app's voice, not Echo's. No "I'm proud of you!" first-person mascot dialogue.

## Color system

Light-first cream/lavender chrome, with a **deep-violet night stage** — the panel/screen region where Echo lives and glows (Moe's dark-hero-inside-light-app trick). Full dark mode uses the night stack for everything.

Light stack:
- `paper` #FAF8F4 — app background (warm cream)
- `wash` #EFEBFA — lavender wash for grouped sections
- `card` #FFFFFF — cards/sheets
- `ink` #1C1633 — primary text (violet-black, never pure black)
- `ink-soft` #6E6787 — secondary text
- `line` #E5E0F2 — hairline borders

Brand + stage:
- `violet` #6D5DF6 — primary actions, active states
- `stage` #17132B — the dark violet field behind Echo (Talk screen hero, onboarding)
- `stage-raised` #221B3F

Echo gradient: `#8E7BFF → #5EEAD4` (violet to teal, radial).

Mood ramp (tints the stage, Echo's glow, and mood UI — from the HRV reference):
- 1 low — #A78BFA muted violet
- 2 down — #8FA6E8 dusty blue
- 3 neutral — #5EEAD4 teal
- 4 good — #FFC978 warm amber
- 5 great — #FF9E7D soft coral

Semantic: success = teal, danger = #F87171 (soft, never alarm-red). Max two hues in any gradient. No neon, no pure #000/#FFF text pairings.

## Typography

- **Display / headings:** Plus Jakarta Sans (700–800). Chunky, rounded-friendly, grown-up.
- **Body / UI:** Inter (400–600).
- Sentence case everywhere; lowercase is welcome in short UI copy ("got it. saved to today."). No ALL-CAPS headlines. One exception: tiny 11px letterspaced eyebrow labels (e.g. "TODAY") are allowed.
- Optional accent: a single hand-written-style micro-caption per screen max (Caveat or similar) for warm asides like "3 days of showing up" — the Moe trick, used sparingly.

## Shape & surface language

- Corner radii: cards 24, sheets 28 (top corners), buttons/chips full pill. Everything chubby and soft — no sharp rectangles.
- Buttons: primary = filled violet pill, generous height (56); secondary = tonal lavender pill; destructive = ghost with soft coral text.
- Cards: white on cream, hairline `line` border, very soft shadow (large blur, ~6% opacity). Depth comes from Echo's glow, not stacked shadows.
- Decorative language: ripple arcs (from Echo), soft blobs, tiny 4-point sparkles — max 2–3 per screen, never on low-mood states.

## Motion

- Everything spring-based, gentle overshoot; 200–350ms for UI, Echo owns anything longer.
- Echo idle breathe: scale 1.0→1.04 over ~4s loop. Recording: ripples driven by live mic amplitude. Saving: one 800ms ring bloom — no confetti storms.
- Haptics: light tick on record start/stop, soft success on confirm. Errors are shown calmly, never buzzed.

## Voice & tone (UI copy)

Warm, brief, lowercase-friendly. Never exclamation-mark enthusiasm, never therapy-speak, never guilt ("you broke your streak" is forbidden; "welcome back" is the pattern). Streaks framed as "showing up," missed days are neutral.

## Screens this applies to

Talk (home, Echo center-stage on the dark stage panel), Recording state, Review & Confirm (parsed log cards + editable journal + mood chip — Echo docks small at top), Timeline (day-grouped entry cards on cream), Entry detail, Progress (streak, 7-day category dots, mood trend line in mood-ramp colors), Onboarding (3 screens, violet stage fields, Echo demo), Settings.

## Do / Don't

**Do:** one mascot only (Echo); mood-tinted ambient color; big friendly negative space; mascot-behind-sheet compositions; light cream chrome + dark violet stage contrast; pill CTAs.
**Don't:** faces or speech bubbles on Echo; more than one accent hue per surface; heavy drop shadows; ALL-CAPS shouting; confetti explosions; red alarm colors; dense dashboards; anything that reads "kids' app" or "hospital app."

## When generating

Follow the tokens above literally (hex values, radii, type). If a choice is ambiguous, prefer the calmer option. Mobile-first, iPhone-scale artboards, respecting safe areas and a bottom tab bar (talk / timeline / progress).

---

## v1.1 — locked from the design mock (2026-07-27)

The reviewed mock lives at `design/mock/echolog-design.dc.html` (13 artboards); its token source is `design/tokens/*.css` (canonical for exact values — colors, typography, shape, spacing, motion).

**Build in Phase 1:** artboards 01–06 (onboarding welcome, talk idle, talk recording, review & confirm, timeline, progress) + 07 talk-type as the Day-6 text fallback.
**Deferred to Phase 2:** 08 profile, 09 settings (theme + launch toggles), 10–11 night "glass" theme, 12–13 log in / sign up (MVP ships anonymous auth; these are the account-linking screens).

**Conflicts resolved (PDS/spec wins):**
- The mock labels type-mode talk "launch default." EchoLog stays **voice-first on launch**; type mode is the fallback, and "open to talk on launch" becomes a Phase-2 settings toggle.
- The mock's display font renders in system stand-ins (Avenir Next) per its no-external-assets constraint; production uses real Plus Jakarta Sans / Inter / Caveat.

**Token additions from the mock (now canonical):** `violet-press` #5A4AE0 · `violet-tint` #E8E4FE (press #DCD5FD) · `stage-line` #332A57 · `stage-ink` #F4F1FF · `stage-ink-soft` #A79FC7 · tonal ink on stage #B3A7FF · echo-gradient mid stop #7B8FFC · `radius-field` 18, `radius-stage` 32, `radius-sm` 12 · Echo's construction = 3 hairline rings (teal 20% / violet 30% / violet 48%) around a radial two-hue core with a soft outer glow.

## v1.2 — Plus set, Dynamic Island concepts, and the glass override (2026-08-12)

The mock now holds **22 artboards** (design/mock/echolog-design.dc.html). New since v1.1:

**Artboards 17–22 (Plus & monetization — build with the Day-15 monetization rails):** onboarding questions 1–2, the Plus screen, the gentle cap sheet, settings plan card, "why we charge" sheet. Verified against the paywall constraints: capture never gated, no red/locks/dimming on the cap sheet, transcript always shown safe with "save as journal" primary, dismissible "maybe later," no urgency mechanics.

**Locked from artboard 19 (working prices, pending final call):** yearly $49.99 framed as **"$4.17/mo · two months free"** (preselected, violet→teal wash) vs monthly **$5.99**; CTA "start 7 days free"; disclosure line "free for 7 days, then $49.99 a year. cancel anytime."; values line "no ads. your words are never sold."; the headline mirrors the user's onboarding answer (dashed underline marks the template slot); social-proof slot exists but ships empty.

**Artboards 14–16 (Dynamic Island idle/expanded/launch):** concept work only — requires leaving Expo Go for dev builds plus native Live Activities work. Stays on the post-launch backlog; not scheduled.

**APPROVED PDS CHANGE — light-mode glassmorphism (user-directed in the design tool).** Supersedes v1's "white cards, hairline, one soft shadow" on light surfaces. The recipe:
- Cards / chips / tab bar: `rgba(255,255,255,0.55)` fill + 22px backdrop blur + 1px `rgba(255,255,255,0.75)` hairline
- Behind them: ambient blobs in the echo gradient hues only (48px blur, ≤26% opacity) over paper
- Inner dividers: `rgba(28,22,51,0.08)`
- Implementation: `expo-blur` on iOS; Android blur is costly/inconsistent → fallback is a `rgba(255,255,255,0.85)` fill without blur. Schedule as a dedicated restyle pass (Day 12, alongside the profile/settings rebuild).

**Composition patterns locked from the mock:**
- **Floating pill tab bar:** white pill (h62, radius full, hairline + soft shadow) floating 20px from screen edges; active tab is a violet pill with icon + label, inactive tabs are icon-only.
- **Mini-Echo header button:** a 44px white circular button with a small teal orb mark, top-right of the Talk screen — the profile/settings entry point.
- The mic button (84px violet circle) and the "type instead" affordance live **inside** the stage panel, not below it.
