# CLAUDE.md — Bolbol

Instructions for Claude Code working in this repository. Read this first, then the spec for whatever you are building. For any UI work, also read **`docs/design.md`** (the visual system and design brief) and follow it.

## What this is

This repository holds two apps that together make **Bolbol (بلبل)**, one learner's Persian "everything app", built brick by brick:

| Part | Where | Served at | What |
|---|---|---|---|
| **Phrase deck** (was Persian 1000) | repo root: `index.html`, `base.json`, `core.json`, `weeks/`, `glossary.json`, `sw.js` | `https://alirghase.github.io/bolbol/phrases/` | The original no-build, single-file phrase screen with its Sunday job, now Bolbol's Phrases tool (not installable on its own). Keep it no-build and working; the Sunday job commits `weeks/wNNN.json` here. |
| **Bolbol portal** (the tools) | `lab/` (Vite + Preact + TS) | `https://alirghase.github.io/bolbol/` (the one installable app; `/bolbol/lab/` redirects here) | The portal with 5 tabs and the 18 tools from `docs/tools/`, added one per PR |

The repository was called `persian-1000` until December 2026 (decisions.md, D-02). Everything below about `src/`, `public/`, `scripts/` and `pnpm` means inside `lab/`.

Bolbol is a Persian-only learning PWA for one learner (a heritage speaker in the UK) that will later be shared with other learners. Every tool captures the learner's Persian, has Claude check it, and turns the result into cards and error-log rows. The product specs are in `docs/`; the tool specs are in `docs/tools/`. **The specs are the source of truth.** If code and spec disagree, raise it; don't silently pick one.

- Persian only. Never add a language abstraction (`langs/`, `i18n` for target language, `Language` interfaces). Persian logic lives in `src/core/fa/` and is imported directly. UI chrome is English.
- Single user, local-first. All data lives in the browser (IndexedDB + OPFS) and works offline. The one backend is the learner's own Supabase project for sync between devices (`docs/core/sync.md`, D-38): it holds a copy of the records, never audio or keys. Other network calls are to Claude, the speech providers, and static data files.
- New Dexie tables that hold learning data go in `SYNC_TABLES` (`core/db/outbox.ts`); blobs and device-only data never do.
- Bring your own key. The learner pastes their Anthropic, OpenAI and Azure keys in Settings. Keys stay on the device. The Anthropic key belongs to the learner's Console org, which the Max plan funds with US$100/month of API credit.

## Stack

| Concern | Choice |
|---|---|
| Language | TypeScript 5.9, `strict: true`, no `any` without a comment saying why |
| UI | Preact + `@preact/signals`; hash routes in `src/ui/router.ts` (D-13) |
| Build | Vite, `vite-plugin-pwa` (Workbox) |
| Styling | Plain CSS with custom properties in `src/ui/theme.css`, following `docs/design.md`; line icons from `src/ui/Icon.tsx`, never emoji in chrome; CSS logical properties only (`margin-inline-start`, never `margin-left`) |
| Storage | Dexie (IndexedDB) for records; OPFS for audio blobs |
| Scheduling | `ts-fsrs` v6 (D-16) |
| Validation | `zod` for every external payload: Claude replies, imported JSON, provider responses |
| Claude | `@anthropic-ai/sdk` in the browser (`dangerouslyAllowBrowser: true`, BYOK), structured outputs via `messages.parse` + `zodOutputFormat` |
| Speech | Transcriber interface with three providers (local bridge, OpenAI, Azure); Azure neural TTS with cache; Web Speech fallback |
| Persian text | Own normaliser, tokeniser and mechanical `repair()` in `src/core/fa/` (D-14) |
| Charts | uPlot (small, fast) |
| Tests | Vitest (unit), Playwright (e2e, Chromium), prompt evals in `evals/` |
| Package manager | pnpm |
| Local bridge (optional) | Python 3.11, FastAPI, faster-whisper, in `bridge/` |

Check current docs (Context7 or the package README) before using any library API you haven't already seen in this repo.

## Commands

```bash
cd lab
pnpm i
pnpm dev              # Vite dev server
pnpm build            # type-check + production build to lab/dist/
pnpm test             # Vitest
pnpm eval <tool>      # run prompt evals for a tool against the real API (costs money; ask first)
cd bridge && uv run uvicorn bridge.main:app --port 8765   # optional local transcription
```

## Layout

```
lab/src/
  core/
    fa/          normalise, tokenise, lemmatise, register rules, finglish, verbs, taxonomy
    db/          Dexie schema, migrations, repositories
    srs/         FSRS wrapper, knowledge ladder, p1000 import
    claude/      client, model routing, prompt cache, schemas, cost log
    speech/      recorder, transcribers, diarisation, tts, audio store
    metrics/     fluency + error metrics, time series
    privacy/     redaction, consent records
  tools/<slug>/  one folder per tool: index.tsx, logic.ts, prompts.ts, schema.ts, *.test.ts
  ui/            shared components (FaText, WordChip, Recorder, Diff, CardReview, Chart)
  app.tsx        shell, nav, routes
  tools/registry.ts  every tool, its tab and status ('ready' | 'next' | 'planned')
lab/bridge/      optional Python transcription server
lab/evals/<slug>/  prompt fixtures + expected outputs
lab/public/data/ verbs.json, topics.json, graded/ (generated content)
docs/            specs (repo root)
.github/workflows/pages.yml  builds lab/ to the site root, Persian 1000 to phrases/, old-lab/ to lab/
```

Persian 1000's data is in the same repo, so there is no sync step: the deploy copies the root files to `phrases/`, and Bolbol fetches them from `phrases/base.json`, `phrases/weeks/…`, `phrases/glossary.json` at runtime.

A tool may import from `core/` and `ui/`, never from another tool. If two tools need the same thing, move it to `core/` or `ui/`.

## Persian rules (non-negotiable)

1. **Letters:** Persian ی (U+06CC) and ک (U+06A9) everywhere, never Arabic ي/ك. Run all input through `fa.normalise()` before storing or comparing.
2. **ZWNJ (U+200C):** after می/نمی, before ها/های, before ام/ای/ایم/اید/اند suffixes where standard (می‌رم، کتاب‌ها، خسته‌ام). Store text with ZWNJ; compare with `fa.key()` which strips ZWNJ and diacritics (that's also how `glossary.json` keys are built).
3. **Register is data, not style.** Every Persian string the learner sees is tagged `spoken` (Tehrani colloquial, as written in chats: می‌خوام، نمی‌دونم، اینو) or `formal` (می‌خواهم، نمی‌دانم، این را). Default to spoken. Never "correct" colloquial forms into formal ones unless the tool asks for formal.
4. **Rendering:** wrap Persian in `<FaText>` (sets `dir="rtl"`, `lang="fa"`, Vazirmatn font). Mixed lines use `dir="auto"` and `<bdi>`. Use Persian punctuation «؟ ، ؛ « »» in Persian text and Persian digits only when displaying, never in stored data.
5. **Finglish** is a learner aid for vowels (e.g. `nemidoonam`), following the Persian 1000 `tr` convention. Never show it by default; behind a toggle.
6. **Learner speech is verbatim.** When cleaning a transcript of the learner's own speech, never fix their grammar. Cleanup may only fix spelling of what was said. Errors are reported separately.

## Claude API conventions

- All calls go through `src/core/claude/client.ts`. Tools never construct `Anthropic` themselves.
- Model routing lives in `src/core/claude/models.ts`. Defaults: `claude-opus-5-5` for corrections and generation; `claude-haiku-5-5` for extraction, glossing and classification. Never hard-code a model ID in a tool.
- Every call that returns data uses structured outputs (`messages.parse` + a zod schema in the tool's `schema.ts`). No regex-parsing of prose.
- Shared Persian system prompt (`core/claude/persian-pack.md`, ~3–5k tokens) goes first with `cache_control`, then the tool's system prompt, then volatile content. Never put dates or IDs above the cache breakpoint.
- Opus 5.5: don't send `thinking: {type: "disabled"}` or `budget_tokens` (400). Control depth with `output_config.effort`; set it explicitly per route. No assistant prefill. No forced `tool_choice`.
- Check `stop_reason` before reading content; handle `refusal` and `max_tokens`.
- Log every call's usage and estimated cost to the `apiLog` table. Show running cost in Settings.
- **Budget:** API calls are paid from the Max plan's US$100/month API credit (renews on the 26th). Respect the envelopes and the 70% warning / 90% pause rules in `docs/core/claude.md` → Budget; the daily-habit tools (Debrief, Daftar, Sara) are never blocked by budget.
- Redact names (`core/privacy/redact.ts`) before any transcript leaves the device.

## How to work

- Build one tool per branch/PR. Each tool spec ends with **Acceptance criteria**; turn each into a test (unit, e2e or eval) before calling the tool done.
- Persian text logic gets golden tests (`src/core/fa/__fixtures__/`). When fixing a normaliser/tokeniser bug, add the failing case first.
- Prompt changes need an eval run on the tool's fixtures (`pnpm eval <tool>`). Ask the learner before running evals; they cost money. Record results in `evals/<tool>/RESULTS.md`.
- Don't add dependencies without a line in `docs/decisions.md`.
- Never commit API keys, recordings or real transcripts. `evals/` fixtures must be synthetic or explicitly consented.
- Keep the UI usable one-handed on an iPhone in Safari. Test at 390×844, light and dark, and run the checklist at the end of `docs/design.md` before calling UI done.
- Commit messages: imperative, explain why. One logical change per commit.

## Definition of done for a tool

1. All acceptance criteria in its spec pass.
2. It writes its metric to the `metrics` table and shows it on its own screen.
3. It writes errors to `errors` and new cards to `cards` through the core repositories, with `source` set.
4. Works offline for everything except the network calls, and fails gracefully (clear message, retry) when a key is missing or a call fails.
5. Its section in `docs/roadmap.md` is ticked and any deviations are noted in the spec.
6. Its entry in `lab/src/tools/registry.ts` is set to `status: 'ready'` with a route.
