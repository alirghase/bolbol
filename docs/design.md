# Bolbol design system

This is the visual brief for every screen of Bolbol (the portal in `lab/`) and the reference for any future restyle of Persian 1000. Read it before you write UI. If a screen needs something this file doesn't cover, add it here in the same PR.

**Use it as a prompt.** When you build or restyle UI, work as a world-class product designer would: you are designing a calm, premium daily companion for one adult learner, used one-handed on an iPhone, several times a day, for years. The bar is the best language and wellbeing apps (the focus of Things, the warmth of Headspace's onboarding, the clarity of Linear, the "one obvious next step" of Duolingo without its noise). Every decision below serves three words: **calm, warm, Persian**.

## 1. Principles

1. **Persian is the hero.** The most beautiful thing on any screen should be Persian text, set large in Vazirmatn with room to breathe. English is the quiet supporting voice.
2. **One thing per screen.** Each screen has one primary action, styled as the only filled button. Everything else is secondary (tonal) or a plain row.
3. **Quiet surfaces, one accent.** Warm paper background, white cards, ink text and a single turquoise accent (*firuze*, the colour of Isfahan's tiles). Saffron, pistachio and pomegranate are status colours, never decoration; the one exception is the four mode tints (§6).
4. **Fewer boxes.** Group with space and type, not borders. Lists are rows inside one card, not a stack of cards. No borders thicker than 1px.
5. **Honest emptiness.** An empty metric says what will fill it ("Do one ladder to see your speed"), never "– s".
6. **No emoji in chrome.** Icons are the line icons in `src/ui/Icon.tsx` (24px grid, 1.75 stroke, round caps). Emoji may appear inside learner content, never as UI.

## 2. Typography

| Role | Font | Size / line height | Weight |
|---|---|---|---|
| Latin UI | **Inter** (variable, `@fontsource-variable/inter`) | | |
| Persian | **Vazirmatn** (variable, `@fontsource-variable/vazirmatn`) | Persian runs are set 1.12× the surrounding Latin size, line height 1.9 | |
| Display (screen title) | Inter | 30 / 36, tracking −0.02em | 700 |
| Title (card heading) | Inter | 17 / 24, tracking −0.01em | 650 |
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
| `--bg` | `#F6F3EE` warm paper | `#111214` | page |
| `--surface` | `#FFFFFF` | `#1A1B1E` | cards, sheets, nav |
| `--surface-2` | `#EFEBE4` | `#24262A` | tonal buttons, inputs, segmented controls, empty cells |
| `--ink` | `#1D1B18` | `#F1EDE6` | primary text |
| `--ink-2` | `#5F5A52` | `#A7A39C` | secondary text |
| `--ink-3` | `#948D82` | `#77746E` | captions, placeholders, chevrons |
| `--hairline` | `#E7E1D7` | `#2C2E33` | 1px dividers |
| `--accent` | `#0F6E66` firuze | `#5BC5B6` | primary buttons, active tab, links, Persian labels |
| `--accent-soft` | `#E1F0ED` | `#173532` | selected states, icon wells |
| `--on-accent` | `#FFFFFF` | `#08201D` | text on accent |
| `--success` (pistachio) | `#4E8A33` | `#8FCB6C` | done ticks, improvements |
| `--warning` (saffron) | `#B7791F` | `#E8B45A` | streak flame, budget warning |
| `--danger` (pomegranate) | `#B23A48` | `#F08A94` | errors, wrong answers, destructive buttons |

Contrast: body text ≥ 7:1, secondary ≥ 4.5:1 on both `--bg` and `--surface`. The accent passes 4.5:1 for text on white and as a button fill with white text.

## 4. Space, shape, depth

- **Spacing scale (px):** 4, 8, 12, 16, 20, 24, 32, 40. Screen side padding 20. Gap between cards 12; between sections 28.
- **Radius:** cards 20, buttons and inputs 14, chips 999, icon wells 12.
- **Depth:** cards sit on `--bg` with `--shadow-1` (a 1px hairline ring plus a soft 1–2px drop). Floating things (bottom bar, sheets) use `--shadow-2`. Nothing else casts a shadow. Dark mode uses the ring only.
- **Touch targets:** ≥ 44×44. Primary buttons are 52 tall.

## 5. Layout and shell

- Width 390 is the design size (iPhone 13–16); max content width 560, centred.
- **Header:** no coloured band. Large display title on the page background, the Persian name beside it in the accent colour, a 40px round settings button at the inline end. On tool screens a "‹ Back" text button sits above the title. The header scrolls away; nothing sticks at the top.
- **Bottom bar:** translucent surface (`backdrop-filter: blur(20px) saturate(1.6)`) with a hairline top border, three items with 24px line icons and 11px labels. The active item is accent-coloured with a soft pill behind the icon. Content gets enough bottom padding to scroll clear of it.
- Safe areas: honour `env(safe-area-inset-*)` at the top and bottom.

## 6. Components

| Component | Class | Spec |
|---|---|---|
| Card | `.card` | `--surface`, radius 20, padding 20, `--shadow-1`. Heading: Title style. |
| Mode tile | `.mode.mode-<id>` | The four modes on Today (Phrases, Sentence mining, Verbs, Speaking), a 2×2 grid. Each mode owns one tint: firuze, saffron, lapis (`--lapis-tone`), pomegranate. Tile = soft tint fill, 40px icon well in the full tint, the Persian name in the tint at 22px, English name, one-line purpose. A mode with nothing built says *Soon*. Mode tints appear only on their tile and that mode's screens. |
| Hero card | `.card.hero` | Accent fill, `--on-accent` text, radius 24. One per screen at most (Today's *Up next*). |
| Primary button | `.btn` | Accent fill, 52 tall, radius 14, 16/600 label. Press: scale 0.98, 120ms. No 3D bottom shadow. |
| Secondary button | `.btn.ghost` | `--surface-2` fill, ink label. |
| Destructive | `.btn.danger` | `--danger` fill. Only for irreversible actions. |
| List row | `.habit`, `.tool` rows | 56+ tall, 1px hairline between rows (not after the last), leading 40px icon well or tick, trailing chevron. |
| Tick | `.tick` | 28px circle, 1.5px `--hairline` ring; done = `--success` fill with a white check, animated pop 180ms. |
| Pill | `.pill` | 12/600, 4×10 padding, soft tint of its status colour. |
| Segmented control | `.seg` | `--surface-2` track, selected segment is `--surface` with `--shadow-1`. |
| Input | `input`, `textarea`, `select` | `--surface-2` fill, no border, radius 14, 16px text (prevents iOS zoom), focus ring 2px `--accent`. |
| Stat | `.stat` | Caption label, 28px tabular number, unit in `--ink-3`, optional sparkline in accent. |
| Banner | `.banner` / `.error-box` | Soft status tint, radius 14, 14px text, leading icon. |
| Section title | `.section-title` | Caption style, `--ink-3`, 28px above and 8px below. |

## 7. Iconography

Line icons only, from `src/ui/Icon.tsx`: 24px viewBox, `stroke="currentColor"`, stroke width 1.75, round joins and caps, no fills. Icons inherit colour; in rows they sit in a 40px `--accent-soft` well tinted `--accent`. Add a new icon by drawing it on the same grid; don't import icon packs.

## 8. Motion

- Durations: 120ms (press), 180ms (state change), 240ms (screen enter). Easing `cubic-bezier(0.2, 0.8, 0.2, 1)`.
- Screen enter: content fades up 6px. Tick: scale 0.8 → 1 with the colour fill. Ring: stroke animates to its new value.
- Nothing loops, bounces or moves on its own. `prefers-reduced-motion` turns all of it off.

## 9. Persian and RTL

- Every Persian run goes through `<FaText>` (`dir="rtl"`, `lang="fa"`, Vazirmatn). Mixed lines use `dir="auto"` and `<bdi>`.
- Use CSS logical properties only (`margin-inline-start`, `inset-inline-end`, `padding-block`). Chevrons that mean "forward" flip in RTL contexts (`:dir(rtl)` mirror).
- Persian is never truncated with an ellipsis mid-word; let it wrap.
- Finglish sits under the Persian in `--ink-3`, italic off, 14px, behind its toggle.
- Spoken vs formal register chips: spoken = accent-soft, formal = surface-2 with ink-2 text.

## 10. Dark mode

Automatic via `color-scheme: light dark` and `light-dark()`. Dark is not inverted light: the background is near-black with a hint of blue-grey, cards are one step lighter, the accent is lighter and less saturated, shadows are replaced by the hairline ring. Check every screen in both.

## 11. Checklist before merging UI

1. Screenshot every changed screen at 390×844, light and dark (`deviceScaleFactor: 2`), and look at them.
2. Only one filled button per screen; no emoji in chrome; no border thicker than 1px.
3. Persian is larger than the English around it and uses Vazirmatn.
4. No horizontal scroll; nothing hidden under the bottom bar.
5. Keyboard focus is visible; touch targets ≥ 44px; reduced motion respected.
