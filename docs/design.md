# Bolbol design system

This is the visual brief for every screen of Bolbol (the portal in `lab/`) and the reference for any future restyle of Persian 1000. Read it before you write UI. If a screen needs something this file doesn't cover, add it here in the same PR.

**Use it as a prompt.** When you build or restyle UI, work as a world-class product designer would: you are designing a cozy, homely daily companion for one adult learner, used one-handed on an iPhone, several times a day, for years. The bar is the best language and wellbeing apps (the focus of Things, the warmth of Headspace's onboarding, the clarity of Linear, the "one obvious next step" of Duolingo without its noise). Every decision below serves three words: **cozy, warm, Persian**. It should feel like a warm room in a Persian home (cream walls, tile work, a bird at the window), not a dashboard.

## 1. Principles

1. **Persian is the hero.** The most beautiful thing on any screen should be Persian text, set large in Vazirmatn with room to breathe. English is the quiet supporting voice.
2. **One thing per screen.** Each screen has one primary action, styled as the only filled button. Everything else is secondary (tonal) or a plain row.
3. **Warm surfaces, one accent.** Cream paper background, warm off-white cards, brown-black ink, ink text and a single turquoise accent (*firuze*, the colour of Isfahan's tiles). Saffron, pistachio and pomegranate are status colours, never decoration; the one exception is the four mode tints (§6).
4. **Fewer boxes.** Group with space and type, not borders. Lists are rows inside one card, not a stack of cards. No borders thicker than 1px.
5. **Honest emptiness.** An empty metric says what will fill it ("Do one ladder to see your speed"), never "– s".
6. **Homely, not decorated.** One mascot (the bolbol), one faint girih pattern, soft serif headings. Nothing else is ornament.
7. **No emoji in chrome.** Icons are the line icons in `src/ui/Icon.tsx` (24px grid, 1.75 stroke, round caps). Emoji may appear inside learner content, never as UI.

## 2. Typography

| Role | Font | Size / line height | Weight |
|---|---|---|---|
| Latin UI | **Inter** (variable, `@fontsource-variable/inter`) | | |
| Latin display | **Fraunces** (variable, `@fontsource-variable/fraunces/soft.css`, `SOFT` 100): a soft, rounded serif for warmth | | |
| Persian | **Vazirmatn** (variable, `@fontsource-variable/vazirmatn`) | Persian runs are set 1.12× the surrounding Latin size, line height 1.9 | |
| Display (screen title) | Fraunces | 34 / 39 (40 on desktop), tracking −0.02em | 600 |
| Section title, card `h2`, mode name, Today headline, stat number | Fraunces | 18–21 / 1.25 | 600 |
| Title (card `h3`, row name) | Inter | 17 / 24, tracking −0.01em | 600 |
| Body | Inter | 16 / 24 | 450 |
| Secondary | Inter | 14 / 20, colour `--ink-2` | 450 |
| Caption / overline | Inter | 12 / 16, tracking 0.06em, uppercase | 600 |
| Persian hero (a phrase, a verb form) | Vazirmatn | 32–40 / 1.6 | 600 |
| Persian label next to a title | Vazirmatn | same size as the title, colour `--accent` | 500 |
| Numbers (stats, timers) | Inter, `font-variant-numeric: tabular-nums` | 28 / 32 | 650 |

Rules: never more than three sizes on one card. Never bold body copy for emphasis; use `--ink` against `--ink-2`. Line length for English copy ≤ 60 characters.

## 3. Colour

Tokens live in `src/ui/theme.css`; use `light-dark()` so dark mode is automatic. Components use the **semantic** tokens; the older named tokens (`--lapis`, `--pistachio`…) remain as aliases.

| Token | Light | Dark | Use |
|---|---|---|---|
| `--bg` | `#F6EFE4` cream | `#1A1613` warm charcoal | page, with a top glow (`--bg-glow`) and the girih pattern |
| `--surface` | `#FFFCF7` | `#241E1A` | cards, sheets, nav dock |
| `--surface-2` | `#F1E8DA` | `#2F2722` | tonal buttons, inputs, segmented controls, empty cells |
| `--ink` | `#2D241E` | `#F2E9DC` | primary text |
| `--ink-2` | `#6E6055` | `#BCAE9F` | secondary text |
| `--ink-3` | `#9D8E80` | `#8A7C6F` | captions, placeholders, chevrons |
| `--hairline` | `#EBE0CF` | `#382F29` | 1px dividers |
| `--accent` | `#1D756B` firuze | `#74C7B8` | primary buttons, active tab, links, Persian labels |
| `--accent-soft` | `#E0EEE8` | `#1F3532` | selected states, icon wells, Up next |
| `--on-accent` | `#FFFFFF` | `#10231F` | text on accent |
| `--success` (pistachio) | `#4F8A36` | `#94C977` | done ticks, improvements |
| `--warning` (saffron) | `#B47A26` | `#E6B462` | streak flame, budget warning |
| `--danger` (pomegranate) | `#B2453F` | `#EF958C` | errors, wrong answers, destructive buttons |
| `--m-phrases`, `--m-mining`, `--m-verbs`, `--m-speaking` | sage, apricot, lavender, rose washes | deep warm versions | mode tiles only |

Contrast: body text ≥ 7:1, secondary ≥ 4.5:1 on both `--bg` and `--surface`. The accent passes 4.5:1 for text on white and as a button fill with white text.

## 4. Space, shape, depth

- **Spacing scale (px):** 4, 8, 12, 16, 20, 24, 32, 40. Screen side padding 20. Gap between cards 12; between sections 28.
- **Radius:** cards 24, mode tiles 28, buttons and inputs 16, small buttons, chips, segmented controls and the nav dock 999, icon wells 14–16. Round is cozy.
- **Depth:** shadows are warm (brown-tinted, never grey). Cards use `--shadow-1`: a 1px ring, a 1–2px drop and a long faint blur. Floating things (nav dock, hero) use `--shadow-2`. Primary buttons carry a soft accent glow.
- **Touch targets:** ≥ 44×44. Primary buttons are 52 tall.

## 5. Layout and shell

- Width 390 is the design size (iPhone 13–16). Single-flow screens max out at 720, centred.
- **Desktop (≥ 900px):** Today is `main.wide` (1040 max): the four modes in one row, then two columns, Today and phrases on the left, habits on the right. Never a thin column in a void; the cream background, glow and pattern fill the rest.
- **Header:** no coloured band. On Today the bolbol (`ui/Bird.tsx`) perches before the title. Large Fraunces title on the page background, the Persian name beside it in the accent colour, a 44px round settings button at the inline end. On tool screens a "‹ Back" text button sits above the title. The header scrolls away; nothing sticks at the top.
- **Nav dock:** a floating pill, 12px above the bottom edge, max 380 wide, translucent surface with blur and `--shadow-2`. Three items with icon and label side by side; the active one sits in an accent-soft pill. Content gets enough bottom padding to scroll clear of it.
- Safe areas: honour `env(safe-area-inset-*)` at the top and bottom.

## 6. Components

| Component | Class | Spec |
|---|---|---|
| Card | `.card` | `--surface`, radius 24, padding 22, `--shadow-1`. |
| Mode tile | `.mode.mode-<id>` (`pages/Modes.tsx`) | The four modes on Today (Phrases, Sentence mining, Verbs, Speaking): 2×2 on phone, one row on desktop. Each is a soft wash (`--m-*`) with a faint girih pattern fading from the top corner. Top row: a 48px white icon pebble in the mode's tint, and the Persian name in the tint. Bottom: the English name in Fraunces and a one-line purpose. A mode with nothing built shows a *Soon* chip. Hover lifts 3px and tilts the icon. |
| Hero card | `.card.hero` | Accent fill, `--on-accent` text, radius 28. One per screen at most. |
| Up next | `.up-next` | An accent-soft band inside Today's card: overline, habit name, and small Done + Start buttons. |
| Primary button | `.btn` | Accent fill, 52 tall, radius 16, 16/600 label, soft accent glow. Hover lifts 1px; press scales to 0.97. `.btn.sm` is a 40px pill. |
| Secondary button | `.btn.ghost` | `--surface-2` fill, ink label. |
| Destructive | `.btn.danger` | `--danger` fill. Only for irreversible actions. |
| List row | `.habit`, `.tool` rows | 56+ tall, 1px hairline between rows (not after the last), leading 40px icon well or tick, trailing chevron. |
| Tick | `.tick` | 30px circle; done = `--success` fill with a white check and a springy pop (0.7 → 1.12 → 1, 360ms). |
| Pill | `.pill` | 12/600, 4×10 padding, soft tint of its status colour. |
| Segmented control | `.seg` | `--surface-2` track, selected segment is `--surface` with `--shadow-1`. |
| Input | `input`, `textarea`, `select` | `--surface-2` fill, no border, radius 14, 16px text (prevents iOS zoom), focus ring 2px `--accent`. |
| Stat | `.stat` | Caption label, 28px tabular number, unit in `--ink-3`, optional sparkline in accent. |
| Celebration | `.celebrate` (`ui/Celebrate.tsx`) | A milestone reached: a sheet rising from the bottom on phone (centred on desktop) over a blurred page, radius 28, `--shadow-2`. The bolbol in a 96px accent-soft circle, a one-time burst of ten saffron and firuze sparks, an overline with the family, «آفرین!» large in the accent, the milestone in 24/600, one warm line, an optional pass-mark pill and *Next:*. One primary *Lovely* button (Escape and a tap outside also close it). One at a time. |
| Milestone row | `.ms-row` (`pages/Milestones.tsx`) | Icon well, family name, "Now … · next: …", an 8px `--success` progress bar, and green check chips for steps reached. |
| Banner | `.banner` / `.error-box` | Soft status tint, radius 14, 14px text, leading icon. |
| Section title | `.section-title` | Fraunces 19/600 in `--ink`; an optional `.faint` Inter aside after it. |

## 7. Iconography, mascot and pattern

Line icons only, from `src/ui/Icon.tsx`: 24px viewBox, `stroke="currentColor"`, stroke width 1.75, round joins and caps, no fills. Icons inherit colour; in rows they sit in a 40px `--accent-soft` well tinted `--accent`. Add a new icon by drawing it on the same grid; don't import icon packs.

- **The bolbol** (`ui/Bird.tsx`): a white-eared bulbul on a branch, flat shapes, colours from `--bird-*` tokens. It appears on Today's header, and in two quiet places: the milestone celebration and the Milestones screen's summary. Don't add more illustrations without updating this file.
- **Girih pattern** (`--girih`, an inline SVG of two crossed squares and a circle, from Persian tile work): used as a CSS mask so it takes any colour. On the page at 112px in `--pattern` (4.5% brown on cream); on mode tiles at 64px in 10% of the tint, faded by a gradient. Never stronger than this: it should be felt, not seen.

## 8. Motion

- Easing `cubic-bezier(0.22, 1, 0.36, 1)` (a soft ease-out) everywhere. Durations: 160ms (press), 200–260ms (hover, state), 420ms (screen enter), 600ms (ring, bird perching).
- Screen enter: content fades up 10px. Mode tiles and tool rows lift on hover; chevrons nudge forward. Tick pops. The bolbol perches in once when Today opens. Opened `<details>` contents fade up.
- A milestone celebration rises in (520ms) and its sparks burst outward once (900ms). Nothing else celebrates.
- Nothing loops or moves on its own. `prefers-reduced-motion` turns all of it off.

## 9. Persian and RTL

- Every Persian run goes through `<FaText>` (`dir="rtl"`, `lang="fa"`, Vazirmatn). Mixed lines use `dir="auto"` and `<bdi>`.
- Use CSS logical properties only (`margin-inline-start`, `inset-inline-end`, `padding-block`). Chevrons that mean "forward" flip in RTL contexts (`:dir(rtl)` mirror).
- Persian is never truncated with an ellipsis mid-word; let it wrap.
- Finglish sits under the Persian in `--ink-3`, italic off, 14px, behind its toggle.
- Spoken vs formal register chips: spoken = accent-soft, formal = surface-2 with ink-2 text.

## 10. Appearance and dark mode

Light (cream) is the default. Settings → Appearance offers Light, Dark or Auto (follow the device); the choice lives in `localStorage` (`bolbol.appearance`, `ui/appearance.ts`), sets `data-theme` on `<html>` before first paint, and Persian 1000 reads the same key. All colours use `light-dark()`, so a theme is only a `color-scheme` switch. Dark is warm, not cold: brown-charcoal background, cards one step lighter, cream text, a lighter firuze, deep warm mode washes. Check every screen in both.

## 11. Checklist before merging UI

1. Screenshot every changed screen at 390×844 and at 1440×900, light and dark (`deviceScaleFactor: 2`), and look at them. Ask: does it feel cozy?
2. Only one filled button per screen; no emoji in chrome; no border thicker than 1px.
3. Persian is larger than the English around it and uses Vazirmatn.
4. No horizontal scroll; nothing hidden under the bottom bar.
5. Keyboard focus is visible; touch targets ≥ 44px; reduced motion respected.
