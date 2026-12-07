# Decisions, assumptions and open questions

Add a row whenever a dependency, provider, model default or data format changes. Newest last.

## Decisions

| ID | Decision | Why | Alternatives considered |
|---|---|---|---|
| D-01 | **Persian only.** No language-agnostic core, no `langs/` folder, no French. Persian logic (register, RTL, ZWNJ, ezafe, Finglish, colloquial verbs) is first-class in `core/fa`. | The learner wants this project focused on Persian. Abstraction for a second language would slow every build and blur Persian-specific behaviour. When French comes (July 2027 at the earliest), it gets its own project that can copy what worked. | Language-pack abstraction from the original plan (`langs/fa`, `langs/fr`): dropped. |
| D-02 | **Build inside the existing `persian-1000` repository, renamed `bolbol`** (Dec 2026). Persian 1000 stays at the root as a no-build app with its Sunday job; the portal and tools live in `lab/` and deploy to `/bolbol/lab/`. *Revised 7 Dec 2026; the specs first proposed a separate `farsi-lab` repo.* | The learner chose one repository and one name for the whole "everything app". Keeping Persian 1000 untouched at the root protects the working app and Sunday job; `lab/` gives the tools a typed, tested build. Same repo removes the sync script and lock file. | New `farsi-lab` repo importing Persian 1000 data (original spec); rewriting Persian 1000 as tabs of the new app. |
| D-03 | **Bolbol owns scheduling (FSRS)** after a one-time import of Persian 1000 progress; Persian 1000 keeps producing weekly phrases. | Cards come from many sources with different difficulty; FSRS handles that and supports per-learner tuning. One source of truth for review state. | Keep Persian 1000's fixed intervals; sync two schedulers (fragile). |
| D-04 | **Static, local-first PWA with bring-your-own-key.** No backend of ours. | Free to host, private by default, easy to share. | Server with accounts: cost, privacy and maintenance for a one-learner project. |
| D-05 | **Transcription provider chosen by a bake-off** (Phase 1, P1-06), behind a `Transcriber` interface. Starting assumption: local bridge (faster-whisper) for long sessions at home, Azure fast transcription for word timestamps + diarisation on the go, OpenAI `gpt-transcribe` for short clips. | Persian colloquial ASR quality is the biggest risk; OpenAI's `whisper-1` (word timestamps) and diarise model are deprecated and shut down on 26 Feb 2027, mid-plan. | Single provider. Results to be recorded here. The test tool shipped 7 Dec 2026 (Speak → Transcription test); OpenAI's model is `gpt-transcribe` (text only, no word times). Azure `fa-IR` support for fast transcription and browser CORS are unverified until the first run. |
| D-06 | **Claude model routing**: Opus 5.5 for corrections, generation and Sara; Haiku 5.5 for extraction and glosses. Overridable in Settings; changes need an eval run. | Quality where it matters, low cost for volume. | All-Opus (≈ 2× cost); all-Haiku (weaker corrections). |
| D-07 | **Batch content via scheduled Claude Code tasks** where possible (verb tables, graded library, possibly news), live calls only for the learner's own input. | Batch output is shared and runs on the Claude plan, not the API key. | Everything live via API. |
| D-08 | News Simplifier runs as **(open)**: GitHub Action with a repo secret, or a scheduled Claude Code task. | Decide in Phase 5 based on reliability of scheduled tasks. | |
| D-09 | **Preact + signals** over React. | Smaller bundle for a phone PWA; same JSX. | React 19. |
| D-10 | Fix cards retire after **3 correct uses**; phrases become `active` after **3 real uses in ≥ 2 contexts**. | Plan's rules ("retire after 3 correct uses"; "known once you've said it"). | |
| D-11 | Plan extras folded in: **Chat Coach** → Sara Voice text mode; **Voice-note Pipeline** → Clip Miner source; **4-3-2** → Fluency Mirror mode. | Avoids near-duplicate tools. | Separate tools. |
| D-12 | **Budget Bolbol against the Max plan's $100/month API credit**, cycle 26th → 25th, with envelopes per tool family, a 70% warning and a 90% pause on non-essential calls. | The credit is already paid for; using it for higher-quality corrections beats saving tokens, but the daily habits must never be blocked by a runaway batch job or eval. | Calendar-month budget; a low soft cap ($15). |
| D-13 | **Relative base and hash routes** (`#/speak`, `#/tool/debrief`) instead of `preact-iso` path routes with `base: '/farsi-lab/'`. | The portal lives in a sub-folder of Pages and the repo was renamed mid-build; hash routes need no 404 fallback and survive any rename. | `preact-iso` with an absolute base and a `404.html` redirect. |
| D-14 | **Own `repair()` rules for mechanical fixes** (ZWNJ after می/نمی, before ها/ام, Persian punctuation) instead of Virastar for now. | Covers the spec's listed cases with golden tests and no dependency; Virastar can replace it if Daftar's evals show gaps. | Virastar 0.22 as a dependency. |
| D-15 | **TypeScript 5.9**, not 7. | TS 7 (the new native compiler) is newer than the Vite and Vitest type tooling used here; 5.9 type-checks cleanly. Revisit in Phase 3. | TS 7.0. |
| D-16 | **ts-fsrs v6** (installed 6.0.1). Its `DefaultScheduler()` is async and defaults to the FSRS-7 model; the scheduler brick will pin the model version explicitly and record it here. | The spec assumed FSRS-6 with the v5-style API. | ts-fsrs 5.x. |
| D-17 | **Name: Bolbol (بلبل, nightingale)** for the repo and the portal. | Chosen by the learner, 7 Dec 2026. | `farsi-lab`, `persian-learning`. |
| D-18 | **Audio blobs in IndexedDB** (Dexie v2 `audio` table) instead of OPFS chunks for now. | One storage API, works in Safari and in tests; a 30-minute call is ~7 MB. OPFS chunking comes back if in-app recording of long calls needs crash safety. | OPFS from day one. |
| D-19 | **Inline SVG sparklines** instead of uPlot for tool screens. | A few lines of code, no dependency; uPlot stays planned for the Error Dashboard's full charts. | uPlot everywhere. |
| D-20 | **`@anthropic-ai/sdk` 1.17** loaded on first use (separate chunk), `client.beta.messages.parse` + `betaZodOutputFormat`; Opus routes send `fallbacks: 'default'` with the `server-side-fallback-2026-07-01` beta. | Keeps the initial bundle small; fallbacks retry rare false-positive refusals on another model inside the same call. | Plain `messages.parse` without fallbacks. |
| D-21 | **Minimal app: three tabs (Today, Practice, Me).** Today shows the 8 habits as a ring, a never-miss-twice streak and one *Up next* card that opens the right tool; Practice shows only working tools, with the rest folded under *Coming next*. | The learner asked for "a minimalistic app that works for me", after the common pattern in language apps: one obvious next step (Duolingo's path, Anki's due count), one idea per screen (Babbel). 18 tools on show, most unbuilt, was noise. | Five tabs listing every tool with its phase. |
| D-22 | **Conversation Debrief doesn't record calls.** Inputs: a pasted text chat (the friend's messages only with their OK) and a retelling of a call in the learner's own voice or typed. Recorded-call support stays in the code for old sessions only. | The friend sessions are text chats and video calls, and the learner doesn't want them recorded: that's practice between friends. A retelling straight after the call catches the gaps ("I wanted to say…") without recording anyone else. | Recording or uploading calls (the spec's original flow). |
| D-23 | **Visual system in `docs/design.md`: calm, warm, Persian.** Warm paper background, white cards, one turquoise (*firuze*) accent, line icons drawn in `ui/Icon.tsx`, no emoji in chrome. Fonts: **Inter** for Latin UI and **Vazirmatn** for Persian, both as variable fonts (`@fontsource-variable/inter`, `@fontsource-variable/vazirmatn`), replacing Nunito and the static Vazirmatn weights. Persian 1000 takes the same tokens and fonts. | The learner found the first look (red band, thick borders, emoji icons, 3D buttons) poor enough not to use. One written system keeps every new tool consistent. Variable fonts give every weight in one file per script and only download the subsets a page uses. | Keep the bazaar palette; a UI kit (shadcn, Material) which would mean React or heavy CSS. |
| D-24 | **Today opens on four modes: Phrases, Sentence mining, Verbs, Speaking.** Each is a tile that opens its first built tool (`pages/Modes.tsx`); the ring, streak and *Up next* move into one card below. Refines D-21. | The learner asked for distinct modes that each feel like their own little game, rather than a habit list. | A fifth tab per mode; keeping *Up next* as the hero. |
| D-25 | **Four game-like modes: Phrases, Sentence mining, Verbs, Speaking.** Sentence mining is a new text-first tool (`mine`, spec 19), built ahead of Clip Miner. Persian 1000's glossary counts as known words when picking sentences. Mined sentences get their own FSRS review (`core/srs/review.ts`). Speaking is Fluency Mirror, brought forward from Phase 2. | The learner asked for separate modes, each its own small game. Text mining needs no transcriber, so it works today with Majid transcripts, posts and chats. A heritage speaker understands the everyday core far better than they say it, so mining aims past it; without that, day one finds nothing to mine. | Waiting for Clip Miner (needs audio and a transcriber); treating only reviewed phrases as known (flags almost every word on day one). |
| D-26 | **Cozy, homely look (refines D-23).** Cream light theme by default with an Appearance setting (Light, Dark, Auto); warm brown-charcoal dark; **Fraunces** (`@fontsource-variable/fraunces`, soft axis) for headings; a bolbol mascot and a faint girih pattern; pastel mode tiles; a floating nav dock; a two-column desktop layout. | The learner found the D-23 look ugly on a desktop in dark mode (a thin column in a black void, cold flat tiles) and asked for it to be homely, cozy and smoother. | Keeping device-following dark as the default; an illustration set or a UI kit. |
| D-30 | **Milestones and phone notifications through ntfy.** Milestones are computed on the device from the tables and Persian 1000's saved progress, and celebrated in the app. Phone notifications go through the free ntfy app on a random 20-character topic: milestone messages say only "you reached a milestone" unless the learner turns on *Say which milestone*; the evening nudge is a message scheduled on ntfy.sh (`delay`, fixed `sequence_id`), replaced or cancelled every time Bolbol syncs, so it only arrives if nothing is ticked. Two are queued (tonight or tomorrow, and the evening after) so it still arrives if the app isn't opened for a day. No new dependency. | Bolbol has no server, and an iPhone home-screen app can't schedule a notification for later: Web Push needs a server to send it, and the Notification Triggers API was abandoned. ntfy's scheduled messages give an evening nudge with no server of ours and nothing about the learner's progress leaving the phone. | Web Push with VAPID (needs a sending server that would have to know when you studied); local notifications only (can't fire when the app is closed); a GitHub Action cron (can't see on-device progress). Trade-off: needs the ntfy app, and ntfy.sh sees the topic, message times and text. |

## Dependencies

| Package | Version at spec time | Licence | Purpose |
|---|---|---|---|
| `preact`, `@preact/signals` | 11.3, 2.11 | MIT | UI |
| `vite`, `vite-plugin-pwa`, `workbox-window` | 8.4, 2.0 | MIT | Build, PWA |
| `@fontsource/nunito`, `@fontsource/vazirmatn` | 5.3 | OFL-1.1 | Self-hosted fonts |
| `vitest`, `happy-dom`, `fake-indexeddb` | 5.1, 21, 6.2 | MIT / MIT / Apache-2.0 | Tests |
| `dexie` | 4.4 | Apache-2.0 | IndexedDB |
| `ts-fsrs` | 6.0 (see D-16) | MIT | Scheduling |
| `zod` | latest | MIT | Validation |
| `@anthropic-ai/sdk` | latest | MIT | Claude |
| `diff-match-patch` | 1.0.5 | Apache-2.0 | Character diffs |
| `uplot` | 1.6 | MIT | Charts |
| `microsoft-cognitiveservices-speech-sdk` | latest | MIT | Azure TTS/STT (if REST isn't enough) |
| bridge: `faster-whisper`, `fastapi`, `pyannote.audio` (optional) | latest | MIT / MIT / MIT (models have their own terms) | Local transcription |

## Assumptions (change any that are wrong)

1. Bolbol lives in the renamed `persian-1000` repo (`bolbol`), with the portal in `lab/` (D-02).
2. One learner first; public sharing from June, per tool, once its metric moved.
3. API calls are paid from the Claude Max plan's **US$100/month API credit**, linked to the learner's individual Console organisation (renews on the 26th). Expected spend at full daily use ≈ $15–30 a cycle, leaving headroom for quality, batch generation and evals. Transcription and TTS are separate (Azure/OpenAI free tiers or pay-as-you-go).
4. Azure Speech free tier (F0) for TTS (0.5 M characters/month) and 5 hours/month of STT; pay-as-you-go beyond.
5. The friend agrees to recorded sessions (consent screen in Debrief) and can review Verb Ladder tables and a 100-pair register corpus (≈ 2 hours total in December).
6. Phone: iPhone (Safari PWA). In-app recording stops when the screen locks on iOS, so long friend calls are recorded by another app and uploaded.
7. UK time zone for all day boundaries and schedules.

## Open questions

| # | Question | Default until answered |
|---|---|---|
| Q-1 | How are friend sessions held: in person, phone, WhatsApp call, video? Determines the recording path. | Upload an audio file (works for all three) |
| Q-2 | Is the Mac available daily to run the local bridge? | Use Azure for word timestamps; bridge optional |
| Q-3 | ~~Repo name and whether it's public from day one.~~ Answered: `bolbol` (D-17), public (it already was). | MIT licence still to add |
| Q-4 | Does the friend want a "friend view" of each Debrief? | Not in v1 |
