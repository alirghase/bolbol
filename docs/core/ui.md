# UI and design system

## Look

Carry over Persian 1000's look so the two feel like one product: **pomegranate, saffron, pistachio and lapis**, chunky rounded buttons, Nunito for Latin text. Add **Vazirmatn** (OFL) for Persian text, self-hosted. Light and dark themes via CSS custom properties in `src/ui/theme.css`.

| Token | Use |
|---|---|
| `--pomegranate` | errors, "Again", recording |
| `--saffron` | highlights, phrases of the day, streaks |
| `--pistachio` | correct, known, "Good" |
| `--lapis` | primary actions, links, charts |
| `--ink`, `--paper`, `--muted` | text and surfaces |

## Right-to-left

- App chrome is English (LTR). Persian content is RTL. Each Persian block is wrapped in `<FaText>` which sets `dir="rtl" lang="fa"` and the Persian font stack.
- Mixed lines (English notes with Persian words, transcripts with English fallbacks) use `dir="auto"` per line and `<bdi>` around embedded runs.
- CSS uses logical properties only (`padding-inline-start`, `inset-inline-end`, `text-align: start`), so components work in either direction. Lint rule bans physical `left/right` margins and paddings.
- Icons that imply direction (next/back arrows, progress) flip inside RTL contexts.
- Persian digits in display (`toFaDigits`) only for Persian content; stored numbers are ASCII.
- Font sizes: Persian runs at 1.15× the Latin size for the same visual weight; line height 1.9 for Persian paragraphs (diacritics and ezafe marks need room).

## Shared components (`src/ui/`)

| Component | What it does |
|---|---|
| `<FaText>` | RTL wrapper; optional `tap` mode that makes each token a `<WordChip>` |
| `<WordChip>` | Tappable word: colour by lexicon status (unknown / seen / known / active); tap opens the gloss sheet (Popup Reader core) |
| `<GlossSheet>` | Bottom sheet: word, vowels (Finglish), gloss, lemma, ezafe note, example from the deck, "save sentence" |
| `<Recorder>` | Record / pause / stop, level meter, timer, mark moment, upload alternative |
| `<AudioPlayer>` | Play, loop A–B, speed 0.6–1.5×, ±2 s skip, segment mode |
| `<Diff>` | Word- or character-level diff of two Persian strings (insertions pistachio, deletions pomegranate strikethrough), RTL-correct |
| `<CardReview>` | Accept / edit / reject list for proposed cards and errors, "accept all" |
| `<ErrorPill>` | Error type chip with colour per family (verb, ezafe/ra, register, lexical, orthography, pronunciation) |
| `<MetricTile>` + `<Spark>` | Big number with a 30-day sparkline (uPlot) |
| `<KeyGate>` | Wraps a tool; if a required key is missing, shows why and links to Settings |
| `<CostBadge>` | Estimated cost of the action before it runs ("≈ $0.12") |

## Navigation

Bottom tab bar (thumb-reachable), five tabs:

1. **Today**: the habit checklist for the day (8 habits with minimums), phrases of the day, due reviews count, the next suggested action by time of day (morning: reviews; evening: Daftar).
2. **Study**: reviews (FSRS queue), Verb Ladder, Dictation.
3. **Speak**: Session Prep, Debrief, Sara, Fluency Mirror, Shadow Coach.
4. **Listen & Read**: Clip Miner, Coverage Meter, Graded Listening, Graded Reader, News, Popup Reader, Majid.
5. **Progress**: Error Dashboard, metrics, monthly self-test, Sunday review, Settings.

Daftar is reachable from Today (evening) and Speak/Write. Register Switcher is a utility in Listen & Read and inside Daftar.

## PWA

- `vite-plugin-pwa`, `registerType: 'prompt'` (show "update available"), manifest with Persian 1000-style icon, `display: standalone`, `start_url: './'` (relative).
- Add-to-Home-Screen instructions for iPhone on first visit (Safari → Share → Add to Home Screen), as in Persian 1000.
- Haptics (`navigator.vibrate`) where supported on grade buttons.

## Accessibility

- All controls have labels; Persian text has `lang="fa"` so screen readers switch voice.
- Colour is never the only signal (error pills have icons and text).
- Keyboard: space = reveal, 1–4 = grade, R = replay audio, on desktop.
- Respect `prefers-reduced-motion`.
