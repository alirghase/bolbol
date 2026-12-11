# Architecture

## Shape

Bolbol is a static, local-first PWA. There is no server of ours in the main path; the only backend is an optional sync store (the learner's Supabase project, `docs/core/sync.md`).

```
┌──────────────────────────── Browser (PWA) ─────────────────────────────┐
│  Tools (screens)                                                      │
│   Debrief · Verb Ladder · Daftar · Use-It · Mirror · Prep · Clip ...   │
│        │                 │                  │                          │
│  ┌─────▼─────────────────▼──────────────────▼────────────────────────┐ │
│  │ Shared core                                                       │ │
│  │  fa/       normalise · tokenise · lemmatise · register · verbs    │ │
│  │  srs/      FSRS · knowledge ladder · p1000 import                 │ │
│  │  claude/   client · model routing · cache · schemas · cost log    │ │
│  │  speech/   recorder · transcribers · diarise · TTS · audio store  │ │
│  │  metrics/  fluency · errors · time series                         │ │
│  │  privacy/  redaction · consent                                    │ │
│  │  db/       Dexie (IndexedDB) + OPFS for audio                     │ │
│  └───────────────────────────────────────────────────────────────────┘ │
└───────┬───────────────┬──────────────────┬──────────────┬──────────────┘
        │ BYOK HTTPS     │ BYOK HTTPS        │ localhost     │ static fetch
        ▼                ▼                   ▼               ▼
  Anthropic API    OpenAI / Azure       bridge/ (optional   GitHub Pages:
  (Claude)         speech               faster-whisper on   app + data
                                        the learner's Mac)  (p1000, verbs,
                                                            graded, news)
```

Two kinds of AI work, on purpose:

| Kind | Where it runs | Paid by | Examples |
|---|---|---|---|
| **Live** (needs the learner's own input, right now) | Browser → Claude API with the learner's key | Max plan's $100/month API credit | Debrief, Daftar, Fluency Mirror fixes, Sara, Popup glosses |
| **Batch** (same for everyone, can wait) | Scheduled Claude Code task (like Persian 1000's Sunday job) or a GitHub Action, committing JSON to `public/data/` | Claude plan (Claude Code), or the same API credit via a repo-secret key | Verb tables, graded story library, News Simplifier, pre-rendered Graded Listening audio |

Batch content is shared by every user of the public site at no per-user cost. Live calls are BYOK.

## Hosting

- `.github/workflows/pages.yml` runs on every push to `main`: it tests and builds `lab/`, copies Persian 1000's root files into the site, puts `lab/dist/` at `lab/`, and deploys with GitHub Pages (source: GitHub Actions).
- Persian 1000 stays at `https://alirghase.github.io/bolbol/`; the Bolbol portal is at `https://alirghase.github.io/bolbol/lab/`.
- Same origin and same site, so Bolbol can read Persian 1000's `localStorage['p1000-progress']` directly to import review history (see [core/scheduler.md](core/scheduler.md)), and fetch its JSON from `../`.
- `lab/vite.config.ts` sets a relative `base: './'` and routes are hash-based (`#/speak`), so nothing depends on the repository name (D-13).
- Persian 1000's service worker (root scope) skips `lab/`; Bolbol's service worker (scope `lab/`) precaches the app shell. Audio from Azure is cached in IndexedDB, not the SW cache.

## Folder layout

```
bolbol/            (repo root: Persian 1000 files live here too, see CLAUDE.md)
├─ CLAUDE.md
├─ README.md
├─ docs/                     specs (this folder)
├─ lab/src/
│  ├─ app.tsx                shell, bottom nav, routes, settings
│  ├─ core/
│  │  ├─ fa/                 Persian text layer      → docs/core/persian.md
│  │  ├─ db/                 Dexie schema + repos    → docs/core/data-model.md
│  │  ├─ srs/                FSRS + knowledge ladder → docs/core/scheduler.md
│  │  ├─ claude/             Claude client           → docs/core/claude.md
│  │  ├─ speech/             ASR + TTS               → docs/core/speech.md
│  │  ├─ metrics/            definitions             → docs/core/metrics.md
│  │  └─ privacy/            redaction + consent     → docs/core/privacy-and-sharing.md
│  ├─ ui/                    shared components       → docs/core/ui.md
│  └─ tools/
│     ├─ debrief/  verb-ladder/  daftar/  use-it/  mirror/  prep/
│     ├─ clip-miner/  coverage/  reader/  dictation/  sara/  shadow/
│     └─ dashboard/  popup-reader/  listening/  majid/  register/  news/
├─ lab/public/data/
│  ├─ verbs.json             Verb Ladder tables (generated + reviewed)
│  ├─ topics.json            monologue topics, role-play scenarios, weekday themes
│  ├─ freq/fa-subs.tsv       OpenSubtitles 2018 Persian frequency list (CC-BY-SA-4.0)
│  ├─ graded/                graded stories + dialogues (batch)
│  └─ news/                  simplified news (batch, daily)
├─ lab/scripts/                  sync-p1000.ts, build-verbs.ts, build-freq.ts, eval.ts
├─ lab/jobs/                     batch generators run by Claude Code tasks or Actions
├─ lab/bridge/                   optional local transcription server (Python)
├─ lab/evals/<tool>/             prompt fixtures, expected outputs, RESULTS.md
└─ lab/extension/                Popup Reader browser extension (Phase 4)
```

## Module contracts

Each core module exposes a small typed API. Tools only use these.

```ts
// core/fa
normalise(s: string): string            // Arabic letters → Persian, unify spaces/ZWNJ, strip tatweel
key(s: string): string                  // normalise + strip ZWNJ + strip harakat (lookup key)
tokenise(s: string): Token[]            // {text, key, start, end, isPersian, isLatin}
lemmatise(tok: Token): Lemma[]          // candidate lemmas with suffix/prefix analysis
gloss(key: string): GlossEntry | null   // glossary.json + learner lexicon
register.toFormal(s) / toSpoken(s): RegisterResult   // rules engine, Register Switcher
verbs.conjugate(verbId, form): Conjugation
finglish.fromFa(s) (Claude-assisted, cached)

// core/db  (Dexie repositories)
cards.add/update/get/query, lexicon.*, errors.*, sessions.*, transcripts.*, metrics.*, usage.*, apiLog.*

// core/srs
srs.due(now), srs.grade(cardId, rating), srs.introduceNew(n), ladder.status(cardId|wordKey)

// core/claude
claude.parse<T>({route, system, input, schema, cacheKey?}): Promise<{data: T, usage}>
claude.stream({route, system, messages}): AsyncIterable<string>   // Sara

// core/speech
recorder.start()/stop(): Promise<AudioRef>
transcribe(audio, {diarise, words, hint}): Promise<Transcript>
tts.speak(text, {voice, rate}) / tts.render(text, opts): Promise<AudioRef>

// core/metrics
fluency.compute(transcript, speaker): FluencyMetrics
errors.ratePer100(errors, wordCount): number
metrics.record(name, value, {tool, sessionId})
```

## The capture → analyse → store pipeline

Every producing tool (Debrief, Mirror, Daftar, Sara, Clip Miner, Shadow) follows the same pipeline, implemented once in `core/pipeline.ts`:

1. **Capture**: audio (`Recorder`, or file upload) or text. Audio goes to OPFS; a `sessions` row is created with status `captured`.
2. **Transcribe** (audio only): provider chosen in Settings → `transcripts` row with segments, speakers and word timestamps. Status `transcribed`.
3. **Redact**: replace configured names and any detected phone numbers or emails with placeholders before anything leaves the device. Keep the mapping locally to restore them in the UI.
4. **Analyse**: one Claude call per tool with that tool's schema. Status `analysed`.
5. **Review**: the learner sees proposed errors and cards and can accept, edit or reject each. Nothing enters the deck without a tap (bulk "accept all" is fine).
6. **Store**: accepted cards → `cards` (FSRS new); errors → `errors`; metrics → `metrics`; Use-It detections → `usage`. Status `done`.

Each step is resumable: if the tab closes after step 2, reopening the session continues from step 3 without paying for transcription again.

## Persian 1000 integration

- Same repository (D-02), so there is no sync script or lock file: Bolbol fetches `../base.json`, `../core.json`, `../weeks/index.json`, `../weeks/*.json`, `../weeks/fixes.json` and `../glossary.json` from the deployed site. Each Sunday batch is live in Bolbol as soon as the job's commit deploys.
- Bolbol treats these as read-only seed content. Phrase IDs (`0-0004`, `c-0001`, `3-0042`) are kept as card IDs so progress and reports line up.
- Review state: Bolbol owns scheduling from the day it is first opened. It imports Persian 1000's review history once (same origin) and maps it into FSRS (see scheduler.md). After that the learner reviews in Bolbol; Persian 1000 remains usable but no longer the source of truth. See D-03 in decisions.md.
- Sunday job: Bolbol writes the same `mastery/latest` progress summary Persian 1000 sends (themes, missed phrases, known words), **plus** the top error types and mined phrases, so the Sunday batch targets real errors. It opens the same `progress` GitHub issue.

## Offline and failure behaviour

- Everything except Claude/ASR/TTS calls works offline: reviews, Verb Ladder (self-graded), Dictation Trainer on cached audio, reading cached stories, dashboards.
- Captures made offline queue in `sessions` with status `captured` and process when back online (a banner shows the queue).
- Missing key → the tool shows a one-line explanation and a link to Settings; never a stack trace.
- Every network call has a timeout, two retries for 429/5xx (the SDK already retries), and a visible "retry" button after that.

## Performance budgets

| Item | Budget |
|---|---|
| Initial JS (gzipped) | < 200 KB excluding the Anthropic SDK chunk (lazy-loaded) |
| Time to interactive on iPhone 12, 4G | < 2.5 s |
| Review screen next-card latency | < 50 ms |
| Sara Voice: end of learner speech → first audio of reply | < 3.5 s (p50) |
| Daftar: submit → corrections shown | < 15 s for 8 sentences |
| Debrief: 25-minute recording → review screen | < 4 min with OpenAI/Azure ASR |

## Notes for a second language later (not built)

Bolbol stays Persian-only (CLAUDE.md). The learner plans French after Persian, so these choices keep a future fork cheap without adding any language abstraction now:

- **Already language-neutral, copy as is:** `core/db` (tables, repositories, export), `core/srs` (FSRS wrapper), `core/claude` (client, routing, budget, cost log), `core/speech` (recorder, transcriber interface, TTS cache), `core/metrics`, `core/milestones`, `core/notify`, the UI shell and design system.
- **Persian by design, rewrite per language:** `core/fa/` (normaliser, tokeniser, verbs, register), `core/claude/persian-pack.md`, every tool's `prompts.ts`, the error taxonomy's language-specific types (ezafe, ZWNJ, taarof), `lab/public/data/`.
- **Data, not code:** the personal plan (`core/plan/plan.ts`: placement results, weeks, daily hour) and the focus errors (`core/plan/focus.ts`) are plain data a second app would replace wholesale. Keep them that way: no Persian logic inside plan rendering.
- **The method transfers whole:** placement exam → focused weekly structure → daily hour (memorise, converse + debrief, listen, write, drill) → errors counted against the exam. That loop, not the code, is the reusable part.
- **When the time comes:** fork the repo (or copy `lab/` beside it) and swap the Persian folders, rather than abstracting this one.
