# Bolbol · بلبل

Bolbol (*nightingale*) is one learner's Persian "everything app", built brick by brick toward fluent spoken Tehrani Persian by June 2027. It has two parts:

- **The phrase deck** (once called Persian 1000), which is Bolbol's Phrases screen: **https://alirghase.github.io/bolbol/phrases/**
- **The Bolbol portal**, where the 18 tools from [`docs/tools/`](docs/tools/) are added one at a time (Conversation Debrief, Verb Ladder, Daftar, Use-It Tracker first). Install it from **https://alirghase.github.io/bolbol/**; it is the only app here.

The portal's specs are in [`docs/`](docs/) and the instructions for Claude Code in [`CLAUDE.md`](CLAUDE.md). This repository was called `persian-1000` until December 2026.

---

# Persian 1000 · هزار جمله

A small, mobile-first web app that does one thing: it grows your **spoken Tehrani Persian** one phrase at a time. It starts with 1,000 everyday phrases plus a [core set](CORE.md) of 754 built around the most frequent spoken words, and adds 100 more every Sunday, chosen from what you have already mastered.

**Open the app: https://alirghase.github.io/bolbol/**

It's free, with no sign-up. On iPhone, open it in Safari, tap Share, then *Add to Home Screen*. Your progress is saved on your device, and the app works offline after it has opened once.

| Study | Explore | Word web | Progress |
|---|---|---|---|
| ![Study](screens/study.png) | ![Explore](screens/explore.png) | ![Word web](screens/web.png) | ![Progress](screens/settings.png) |

## How it works

- **Study (the main screen).** You see the English and say it out loud in Persian. Reveal the answer, hear it, say it again, then grade yourself (*Again / Hard / Good / Easy*). FSRS spaced repetition (the scheduler Anki uses) decides when you see each phrase again. Due reviews and new phrases come shuffled together, a missed phrase comes back a minute or ten later in the same session, and *Keep going* carries on past today's cards. A daily goal ring and a day streak keep you going.
- **Explore** (the network icon) has three parts:
  - **Your vocabulary:** how many Persian words you've met and know across all your phrases.
  - **Themes:** a mosaic for each theme, where each square is a phrase coloured by how well you know it. A theme counts as *Mastered* once 80% of its phrases are known.
  - **Search** across every phrase in Persian or English.
- **Word by word.** Each revealed answer breaks the phrase into its words, each with its English meaning. Tap a word to see every phrase that uses it.
- **Word web.** Open *Connections* on any phrase to see the words it's built from and the other phrases that share each word. Tap a phrase to move the web to it. This is how the deck links together: a word you learn in one phrase shows up again in others.
- **Next Sunday's 100.** The app sums up your themes (mastered, in progress, not started), the phrases you keep missing, and the words you know.
  - The claude.ai version sends this summary automatically.
  - On the public site, tap *Send my progress to Claude* in settings, or use the weekend link on the done screen. It opens a short GitHub issue labelled `progress`.
- **Report** any phrase that sounds wrong. On the public site this opens a pre-filled GitHub issue. Each Sunday the job fixes or replaces reported phrases and replies.

## The Sunday job

A scheduled Claude task runs every **Sunday at 07:43 UK time**, at no API cost. It reads your latest progress, then writes the next 100 phrases:

- **Deeper:** more natural, longer and more idiomatic phrases in the themes you've mastered.
- **Reinforcement:** phrases that reuse the words you keep missing, in fresh contexts.
- **Building on what you know:** new phrases built from words you already know, so the word web keeps growing.
- **New ground:** a theme you haven't started yet.

The batch's `focus` line says what the week targets, and the app shows it in the banner. The job commits `weeks/wNNN.json` to this repo, mirrors it in the artifact database, handles reports, and closes the progress issue with a short note on how it shaped the week.

## Files

| Path | What |
|---|---|
| `index.html` | The whole app: vanilla JS, no build step |
| `base.json` | The first 1,000 phrases (batch 0) |
| `weeks/` | Weekly batches of 100 (`wNNN.json`), their list (`index.json`) and corrections (`fixes.json`) |
| `glossary.json` | About 8,000 Persian word forms with short English meanings, used for the word-by-word view and the word web. Built by `tools/build_glossary.py` from the knowledge base of the retired Farsi Sentence Vault app (topic words, 105 conjugated verbs, pronoun tables, and the word breakdowns of its 1,830 sentences) |
| `sw.js`, `manifest.webmanifest` | Offline cache and home-screen settings |
| `core.json`, `CORE.md` | The core set: 754 phrases built around the most frequent spoken words the deck was missing, and how coverage is measured |
| `exports/` | `core.csv` (the core set with Finglish) and `anki-all.tsv` (the whole deck for Anki) |
| `tools/coverage.py`, `tools/build_core.py` | Measure the deck's coverage of spoken Persian against a subtitle frequency list; build the core set and exports |
| `phrases/`, `tools/build_base.py` | Source batches for the first 1,000, writing guidelines (`BRIEF.md`) and the build script |
| `partner/` | A note on using a Claude voice chat as a speaking partner (outside the app) |
| `screens/` | Screenshots |
| `lab/` | The Bolbol portal (Vite + Preact + TypeScript), deployed to `lab/` on the site |
| `docs/`, `CLAUDE.md` | Specs for the portal and its tools, and how Claude Code works in this repo |
| `.github/workflows/pages.yml` | Tests and builds the portal, then deploys it with Persian 1000 to GitHub Pages |

## Data (claude.ai version)

The same page runs as a claude.ai artifact, which also reads from its database:

- `phrases/wNNN`: the weekly batches;
- `fixes/<id>`: corrections that override a phrase (or `{remove: true}`);
- `flags/<id>`: phrases reported from the app;
- `mastery/latest`: the owner's progress summary for the Sunday job;
- `data/users/<id>/progress`: each learner's private review state.

A weekly batch looks like `{"batch": 3, "added": "2026-12-13", "focus": "This week: deeper small talk, plus words you keep missing.", "items": [...]}`.

## Phrase format

```json
{"id": "0-0004", "fa": "یعنی چی؟", "en": "What do you mean?", "cat": "glue",
 "note": "Also 'what does it mean?'", "formal": "یعنی چه؟"}
```

Colloquial Tehrani spelling, Persian ی/ک, and a ZWNJ after «می/نمی».
