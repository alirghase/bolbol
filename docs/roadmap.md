# Roadmap

Built in the order of the fluency plan's build order, so each tool is ready when the learning phase needs it. Effort assumes weekends plus a few evenings with Claude Code. Every tool follows the same gate: **build → use it daily for 2 weeks → check its metric → make it public only if the metric moved.**

| Build phase | Dates | Learning phase (plan) | Tools | Self-test |
|---|---|---|---|---|
| 1 Foundations | 7 Dec – 3 Jan | Unfreeze (weeks 1–4) | Shared core, Conversation Debrief, Verb Ladder, Daftar, Use-It Tracker, register engine, minimal error list | Baseline 12 Dec; Test 1 on 2 Jan |
| 2 Speak & listen | 4 Jan – 14 Feb | Flow (weeks 5–10) | Fluency Mirror, Session Prep, Clip Miner, Coverage Meter | Test 2 on 13 Feb |
| 3 Read & write | February (overlaps) | Flow → Range | Graded Reader, Dictation Trainer | |
| 4 Partner & feedback | March | Range (weeks 11–18) | Sara Voice, Shadow Coach, Error Dashboard (full) | Test 3 on 10 Apr |
| 5 Range | April – May | Range → Fluency | Popup Reader (+ extension), Graded Listening, Majid Companion, Register Switcher UI, News Simplifier | |
| 6 Polish & publish | June | Fluency (weeks 19–26) | Public build, onboarding, evidence page, docs | Test 4 on 5 Jun |

If time runs short, the first four tools (Debrief, Verb Ladder, Daftar, Use-It) carry most of the value. Everything after Phase 2 is "as time allows" and should never cost a speaking session.


## Missions plan builds (adopted 11 Dec 2026, D-40)

The tutor-tournament plan ([doc](https://claude.ai/artifact/V3C6YX57PXJnRgrdRL3RPo)) replaces the 26-week intensive day. Four builds, then a freeze until the learner has 30 logged days.

- [x] B1 `learnerContext()`: the learner's own recent errors steer Sara, Debrief, Daftar and Mirror (PR 36). Today's day blocks follow the missions plan (Daily Three, Mission, Memorise, Listen, Talk, Write).
- [x] B2 Daily Three in Mirror, pass marks as a line from the learner's baseline, one test calendar on the 9th (shipped 14 Dec, D-45). Deviation: Week 0's hand-check calibration (phantom-error floor, outcome agreement) isn't automated; the noise band uses day-to-day spread and same-day retells instead of a second analysis run.
- [x] Daily Three story ladder (13 Dec): 1 → 3 → 6 sentences → 3-minute telling on a 4-part frame with linking words, the Tehrani version and 2–3 fixes, then a retell compared with the first telling (tools/05, "Story ladder").
- [x] B3 Missions in Sara: Family Map (relations only), hidden-twist hard run, +1/+3/+8-week reruns, split after two fails (shipped 14 Dec, D-43). Deviation: mission cards for all 26 weeks are written by hand (no Sunday Claude draft); the noise-band rule for misses waits for the B2 baseline.
- [x] Monthly test with Sara as examiner: six speaking tasks + writing, unseen prompts per month, double marking, drift check (16 Dec, D-46, docs/tools/20-monthly-test.md). Anchor eval written, not yet run.
- [x] B4 Start on Today: rounds in order of value, each still its own game, earned 60 → 90 → 120 ramp (shipped 14 Dec, D-44), plus the Sunday session and this week's Majid episode (`core/plan/majid.ts`).

## Tutor plan builds (adopted 17 Dec 2026)

The chat is the tutor (evening agenda, marking); the app is where the work happens.

- [x] B3 Trim Today (18 Dec, D-47): three modes (Phrases, Verbs in sentences, Talk with Sara) and the current stage; everything else under More. Verb Coach asks sentences only. Stage tests for the six stages (`core/plan/stages.ts`, exam `kind: 'stage'`). The Claude key is pasted once and follows the learner to signed-in devices. Sara speaks free through the bridge (D-48). Deviation: the stage test has no 20-item quiz or listening clips yet (speaking + writing only).
- [ ] B1 Tutor inbox: a synced agenda Claude writes, shown on Today; fixes become cards and error rows.
- [ ] B2 Knowledge tree (`tree.json`) on Me, engine separate from the Persian pack.

---

## Phase 1 · Foundations (7 Dec – 3 Jan)

### 1a · Shared core + Conversation Debrief (weeks 1–2, 7–20 Dec)

| ID | Ticket | Spec |
|---|---|---|
| P1-01 | Scaffold: Vite + Preact + TS strict, pnpm, ESLint (logical-properties rule), Vitest, Playwright, PWA plugin, GitHub Pages deploy Action with relative `base: './'` (served at `/bolbol/lab/`) | architecture.md |
| P1-02 | Theme, `<FaText>`, Vazirmatn + Nunito self-hosted, bottom nav with 5 tabs, Settings (keys, transcriber, voices, redaction names, budget) | ui.md |
| P1-03 | Dexie schema v1 (all tables in data-model.md), repositories, export/import JSON | data-model.md |
| P1-04 | `core/fa`: normalise, key, repair (Virastar), tokenise, variant map, lemmatiser v1, taxonomy, golden fixtures | persian.md |
| P1-05 | Load Persian 1000 data from `../` (same repo, D-02); FSRS wrapper; Persian 1000 import (phrases + localStorage progress); review screen with time-to-reveal; knowledge ladder; lexicon build | scheduler.md |
| P1-06 | **Transcription test** (bake-off) on 5 reference clips (bridge vs Azure vs OpenAI); record results in decisions.md D-05; implement chosen providers behind `Transcriber` | speech.md |
| P1-07 | Recorder (OPFS chunks, upload), Azure TTS with cache + Web Speech fallback | speech.md |
| P1-08 | `core/claude`: client, routes, Persian pack v1, parse/stream, cost log, error handling; `core/privacy/redact` with tests | claude.md, privacy-and-sharing.md |
| P1-09 | `core/pipeline` (capture → transcribe → redact → analyse → review → store), resumable | architecture.md |
| P1-10 | Conversation Debrief + `evals/debrief` | tools/01 |
| P1-11 | Today tab v1: due reviews, habit checklist (manual ticks), cost | ui.md |

**Progress**

- [x] P1-01 Scaffold in `lab/` (Vite 8, Preact 11, TS strict, pnpm, Vitest, PWA) and the Pages deploy Action. ESLint and Playwright come with the first tool that needs them.
- [x] P1-02 Portal shell: theme, `<FaText>`, self-hosted Nunito + Vazirmatn, 5-tab nav, every tool listed with its status, Settings (keys, transcriber, budget, names to hide, backup). Voices come with P1-07.
- [x] P1-03 Dexie schema v1 (all tables), repositories, export/import JSON.
- [~] P1-04 `core/fa`: normalise, key, repair, tokenise, variant map, taxonomy, golden fixtures. Lemmatiser v1 comes with Use-It.
- [x] P1-06 Transcription test: `Transcriber` interface with OpenAI (`gpt-transcribe`), Azure fast transcription (`fa-IR`, API 2025-10-15) and the local bridge (`lab/bridge/`, faster-whisper); WER on `fa.key` tokens with word alignment; results saved per clip and summarised for D-05. **Waiting on real clips** to set the default.
- [x] P1-08 `core/claude`: client (lazy-loaded SDK, structured outputs, cached Persian pack, Opus refusal fallbacks, typed errors, cost log, 90% pause for non-essential tools), routes, Persian pack v1; `core/privacy/redact` with tests.
- [x] P1-09 Debrief pipeline (capture → transcribe → redact → clean → speaker check → analyse → review → store), resumable per step. Lives in `tools/debrief/logic.ts` for now; moves to `core/pipeline.ts` when Mirror needs it.
- [~] P1-10 Conversation Debrief: upload or record (with marked moments), consent note, per-session partner toggle, speaker pick/check, results (numbers vs last 7, top 3 fixes, errors by type, self-corrections, English fallbacks, friend's phrases, marked moments, card review), transcript tab with tap-to-play, delete session. **Not yet:** `evals/debrief` (needs your OK to spend credit), Use-It detection (comes with Use-It), fix-card retirement counts.
- [x] P1-10 follow-up (7 Dec): Debrief reworked for text chats and after-call retellings, no call recording (D-22).
- [x] Minimal app (D-21): Today / Practice / Me, Up next, streak.
- [ ] P1-05, P1-07, P1-11

Exit: the learner records a real friend session on 12–14 Dec and gets a useful Debrief with cards in the deck the next morning.

### 1b · Verb Ladder (week 3, 21–27 Dec)

| ID | Ticket |
|---|---|
| P1-12 | `verbs.json` drafted by a Claude Code batch run (top 150 verbs), engine + snapshot tests; friend reviews the first 30 verbs |
| P1-13 | Verb Ladder tool (Ladder, Mixed, Contrast, Error replay; self-graded; TTS cache) |

**Progress (7 Dec)**

- [~] P1-12 Engine (`core/fa/verbs.ts`) with a golden table of every cell (`__fixtures__/verbs.golden.tsv`) and 40 hand-checked forms. `verbs.json` has 41 verbs (30 simple, 9 compounds, بودن and داشتن), drafted by Claude Code in this session rather than a batch run. **Not yet:** the friend's review (`reviewed` is false on all of them), and the next ~110 verbs.
- [x] P1-13 Verb Ladder: Today's ladder, Mixed (60% due, 25% weak, 15% new), Contrast, Error replay (verb errors from Debrief/Daftar), One verb; self-graded with time to reveal, optional Web Speech check; FSRS per cell; rung unlock at 80% and median < 1.5 s; `verbs.medianMs`/`verbs.accuracy` overall and per tense. Answers are read aloud with the device's Persian voice until Azure TTS lands (P1-07).
- [x] (7 Dec) **Verb Coach** inside Verb Ladder (D-32): the learner's coach prompt, one question at a time across seven exercise types, typed (script or Finglish) or spoken, the rule and prefix + stem + ending when wrong, harder after 3 right, easier with a hint after 2 wrong, a summary every 10; misses review the verb cell's FSRS card and go to the error log.

### 1c · Daftar + Use-It (week 4, 28 Dec – 3 Jan)

| ID | Ticket |
|---|---|
| P1-14 | Register rules engine v1 (≈ 40 rules, 100-pair corpus) in `core/fa/register.ts` |
| P1-15 | Daftar + `evals/daftar` |

- [~] P1-15 (7 Dec) Daftar built: local mechanical fixes (not counted), Claude correction with word diff, unexplained-change check, "again" flags, dispute button, spoken/formal rewrites, rewrite from memory with `write.recallScore`, cards and errors with `source.tool = 'daftar'`, credit for corrections used right, habit 7. **Not yet:** `evals/daftar` (needs your OK to spend credit), phrases-of-the-day chips (with Use-It), voice entry, formal-piece mode.
| P1-16 | Use-It Tracker: selection, `useIt.detect` (wired into Debrief and Daftar), Today card |
| P1-17 | Minimal error list in Progress (last 50 errors, filters, counts) |
| P1-18 | Monthly self-test recording flow (record only; metrics fill in once Mirror exists) |

- [x] P1-16 (7 Dec) Use-It Tracker: today's 3 (stable per day, diverse), Swap, Hear, Copy, "I used it" (one manual tick a day), detection (`core/srs/useit.ts`, 40 labelled pairs) wired into Debrief and Daftar with borderline cases batched into one Haiku call, promotion to `active` after 3 correct uses in 2 places, `use.dailyHits` / `use.activePhrases`, habit 3. Today shows the card.

- [x] P1-19 (7 Dec) Sentence mining (D-25, `docs/tools/19-sentence-mining.md`): paste text, one-new-word sentences first, tap the words you don't know (the rest become known), up to 10 per haul, one Haiku call for translations and glosses, cloze cards with spoken and written forms, FSRS review of mined sentences, `mine.*` metrics, habits 8 and 2. **Not yet:** `evals/mine` (needs your OK to spend credit), audio for mined sentences (comes with Clip Miner).

- [x] P2-01 + P2-02, brought forward (7 Dec) for the Speaking mode (D-25): fluency metrics on the phone from word timestamps (`core/metrics/fluency.ts`, unit-tested on synthetic timings) and Fluency Mirror with 4-3-2 (auto-chime, 30 s break, next round starts by itself), free talk, Saturday benchmark and the monthly self-test (topic fixed per date, never the last test's). One Opus call gives the 3 fixes, rewrite, errors and up to 6 cards. Per-round `speech.*` metrics, habit 4, Use-It detection. **Not yet:** `evals/mirror` (needs your OK to spend credit), a line chart for the benchmark (a list with pass marks for now), the listening and reading parts of the self-test.

- [x] P2-06 + P5-02, brought forward (7 Dec) for listening from March (D-27): **Clip Miner** (add a file or a link, saved on the device in OPFS; pick a 60/90/120 s window; transcribe with the chosen provider; segments cut on the device; one Haiku call cleans to colloquial spelling, translates, glosses and lists reduced forms; play / loop / 0.75× → type or "got it / partly / lost" → word diff → one-tap miss tags; ★ a segment to make a listening card that plays exactly its slice; summary with WER and miss mix; next-day re-listen on Today with a 1–5 clarity rating; a starter list of podcasts, series and films, links only) and **Graded Listening** (Opus writes a Tehrani dialogue on a theme with the words you're learning, coverage checked and revised once if under 95%; Dilara and Farid read alternate turns, cached; listen first with no text, 3 gist questions, "could you follow it at this speed?"; drill line by line; a 20-minute passive pack in one file with lock-screen controls). Shared: `core/listen/` (segment, drill, pcm, relisten, sources), `core/speech/tts.ts`, `ui/SegmentDrill.tsx`, `ui/ListenReview.tsx`, `ui/player.ts`. Metrics `listen.wer`, `listen.missType`, `listen.comprehension`, `listen.maxSpeed`, `listen.clarity`, `listen.minutes`; habit 6. **Not yet:** a waveform with drag handles (a slider for now), Coverage Meter's next-clip suggestion for a series, Shadow Coach hand-off, the shared batch library, Azure usage in Settings (shown on Graded Listening for now, to keep clear of the Settings work in another branch), `evals/clip-miner` and `evals/listening` (need your OK to spend credit), and checking acceptance 4 (lock-screen play) on a real iPhone and Android.
  - 17 Dec: **Series to watch** on Graded Listening: 8 hand-checked Iranian series, interviews and a film, free on the makers' or distributors' own YouTube channels, easiest first, with subtitle languages and a 4-step weekly routine (`core/plan/watch.ts`, `ui/WatchList.tsx`). Links only. Clip Miner's starter list now uses these direct links instead of YouTube searches.
- [x] P3-01 + P3-02 + P5-01 (reader view) + P5-04, brought forward (7 Dec) for formal Persian from month 4 (D-28): the register rules engine (`core/fa/register.ts`, 15 rule families, a rule id on every change, 87% / 90% exact match spoken→written / written→spoken on 60 synthetic pairs) and the lemma splitter (`core/fa/lemma.ts`); **Register Switcher** (instant offline conversion with tap-to-explain rule cards, Claude polish, flip-it-yourself practice logging `register.*` errors, habit 7); **Popup Reader** reader view (`core/read`, `ui/GlossSheet`, `ui/ReadText`: known/learning/new words, glosses cache → glossary → one batched Haiku call, cached in a new `glosses` table, sentence cards with both registers and the source URL); **Graded Reader** (3 original A2 stories shipped offline in `public/data/graded`, per-paragraph Tehrani/written switch, keep 3 sentences, questions, easy/right/hard budget, generator with on-device 95%/92% coverage check and up to 2 rewrites, `read.*` metrics, habit 8). The learner accepted the 60 pairs and 3 stories on 9 Dec. `evals/register` and `evals/reader` are written (`pnpm eval register|reader`, spend approved). **Not yet:** the eval runs themselves (need the Anthropic key in the environment), the 100-pair corpus, the browser extension (P5-01b), TTS audio on cards (comes with Azure TTS), the scheduled library job (P3-03).

**Phase 1 exit criteria**
- Daily use of reviews, Verb Ladder, Daftar and Debrief for the last week of December.
- Metrics recorded: `speech.errorsPer100`, `speech.englishPerMin`, `write.errorsPer100`, `verbs.medianMs`, `use.dailyHits`.
- Test 1 (2 Jan): 3 minutes with no pause over 5 s; 600 phrases known.
- [x] (7 Dec) **Milestones and phone notifications** (D-31): 37 checkpoints in 8 families lined up with the self-test pass marks (streak, phrases known, phrases in real use, verb speed, speaking pace, time speaking, words written, self-test monologues), each family switchable; an in-app celebration; Me → Milestones with progress to the next one; optional ntfy notifications for milestones and an evening nudge that is cancelled once a habit is ticked (`core/milestones/`, `core/notify/`, `ui/milestones.ts`). **Not yet:** the listening and friend-rating parts of the self-tests. Sara Voice chats count toward time spent speaking.

---

## Phase 2 · Speak & listen (4 Jan – 14 Feb)

| ID | Ticket | Spec |
|---|---|---|
| P2-01 | Fluency metrics module + unit tests on synthetic timestamps | metrics.md |
| P2-02 | Fluency Mirror (free, 4-3-2, benchmark, self-test) + `topics.json` | tools/05 |
| P2-03 | Backfill metrics for the baseline and Test 1 recordings | tools/05 |
| P2-04 | Session Prep + Debrief hand-off + used-items check | tools/06 |
| P2-05 | `<AudioPlayer>` segment/loop mode, `<Diff>` word level | ui.md |
| P2-06 | Clip Miner (upload, bridge URL fetch, window, cleanup, segment drill, miss tags, next-day re-listen) | tools/07 |
| P2-07 | Frequency list build script + Coverage Meter (text, srt/vtt, library, missing-word cards) | tools/08 |
| P2-08 | Sunday progress summary to Persian 1000's job (mastery + errors + mined) | scheduler.md |

**Exit**: Saturday benchmarks charted weekly; a new-clip WER benchmark every 2 weeks; Test 2 (13 Feb): 60 wpm, < 4 errors/min, 70% of a B1 podcast, a 30-minute chat with no English.

## Phase 3 · Read & write (February)

| ID | Ticket | Spec |
|---|---|---|
| P3-01 | `<GlossSheet>` + `<FaText tap>` (Popup Reader core, lexicon-first, batched gloss prefetch) | tools/14 |
| P3-02 | Graded Reader: generator, validator, revision loop, reading view, questions, metrics | tools/09 |
| P3-03 | Shared graded library batch job (Claude Code scheduled task) for A2/B1 | tools/09 |
| P3-04 | Dictation Trainer (all modes, homophone classes, CER) | tools/10 |

**Exit**: one graded story read aloud nightly for 2 weeks; `read.lookupsPer100` and `dictation.cer` charted.

## Phase 4 · Partner & feedback (March)

| ID | Ticket | Spec |
|---|---|---|
| P4-01 | ✅ Sara Voice: push-to-talk, streaming reply, sentence TTS, modes, recap, background analysis; latency logging; model choice by eval (built early, Dec 2026; eval run still to do) | tools/11 |
| P4-02 | Shadow Coach: loop, record, alignment, timing strip, pronunciation focus sets | tools/12 |
| P4-03 | Error Dashboard full: charts, recurring errors, Sunday review wizard, tests view, habit grid | tools/13 |
| P4-04 | Weekly focus injected into all analysing prompts | claude.md |

**Exit**: Sara used on non-friend days for 2 weeks with p50 latency < 3.5 s; first Sunday review sets the weekly focus. Test 3 (10 Apr): 80 wpm, talk about work, 70% of a film scene with Persian subtitles, Nowruz calls fully in Persian.

## Phase 5 · Range (April – May)

| ID | Ticket | Spec |
|---|---|---|
| P5-01 | Popup Reader view + browser extension (Chrome MV3) | tools/14 |
| P5-02 | Graded Listening: dialogue generator, two-voice SSML rendering, drills, passive playlist | tools/15 |
| P5-03 | Majid Companion: watch list, embed, mine this line, card replay, 48-h rewatch | tools/16 |
| P5-04 | Register Switcher UI + Claude polish + practice mode | tools/17 |
| P5-05 | News Simplifier job + news reader + paste mode | tools/18 |
| P5-06 | FSRS personal parameter tuning (≥ 1,000 reviews) | scheduler.md |

## Phase 6 · Polish & publish (June)

| ID | Ticket |
|---|---|
| P6-01 | Public build: tool registry flags, onboarding (BYOK walkthrough, costs), generic Sara persona, About/credits/licences |
| P6-02 | Evidence page with the learner's opt-in before/after numbers per tool |
| P6-03 | Accessibility and performance pass (budgets in architecture.md) |
| P6-04 | Contact Majid about the Companion before promoting it |
| P6-05 | Decide on the optional no-key proxy (Cloudflare Worker) based on demand |
| P6-06 | Maintenance mode: from July Persian drops to 15 minutes of reviews a day + 3 friend sessions a week; Bolbol's Today tab gets a "maintenance" profile with those minimums |

**Exit**: Test 4 (5 Jun): 100 wpm, < 2 errors/min, 80% of a film without subtitles, a 60-minute chat with a new person.

---

## Working rhythm with Claude Code

- One ticket per session where possible; one tool per PR.
- Start each tool session with: "Read CLAUDE.md and docs/tools/NN-*.md, list the acceptance criteria as tests, then implement."
- After each tool ships, use it for 2 weeks before building on it; note what changed in the spec's "Deviations" section (add one at the bottom when needed).
