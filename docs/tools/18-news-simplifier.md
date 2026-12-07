# 18 · News Simplifier

| | |
|---|---|
| Habit | 8 Read (one news paragraph a day in Months 3–4; one full article a day in Months 5–6) |
| Phase | 5 (April–May) |
| Route | `/read/news` |
| Effort | 1 weekend |
| Depends on | batch job (GitHub Action or scheduled Claude Code task), Graded Reader validator, Popup Reader, Register Switcher |

## Purpose

Move the learner from graded stories to real news. A daily job picks the day's top BBC Persian stories and has Claude write **original** short explainers about each at A2 and B1, with a glossary and comprehension questions, linking to the original. The learner reads the simple version, then the original on the BBC site (with the Popup Reader extension), and measures how much of the real text they now know.

## Pipeline (daily, 06:00 Europe/London)

1. **Fetch** the BBC Persian RSS feed (titles, short descriptions, links, dates). Feed URL configured in `jobs/news/config.json`; verify it at build time.
2. **Pick** 3 stories: skip duplicates of the last 7 days and topics the learner muted (e.g. war, sport); prefer variety (one Iran, one world, one science/culture).
3. **Write** with Claude (`generate`, Opus): for each story, using only the RSS title and description plus general knowledge (not the article body), an A2 version (~80 words, very short sentences, formal written register with the most common words), a B1 version (~150 words), a 10-word glossary (word → English, Finglish), 3 questions with answers, and a spoken Tehrani "how you'd tell a friend" summary in 2 sentences (for the read-aloud-Tehranised step).
4. **Validate** against the level profiles (A2: Persian 1000 deck + top 2,000 frequency words; B1: top 5,000): coverage ≥ 95%, else one revision.
5. **Publish** `public/data/news/YYYY-MM-DD.json` (commit to `main` via the Action, or to a `data` branch served by Pages) with the BBC link and attribution line for each story. Never the article text.

Runs as a GitHub Action with the owner's Anthropic key as a repository secret (cost ≈ 3 stories × 2 levels/day ≈ a few cents/day), or as a scheduled Claude Code task committing the file (no API cost). Choose one in decisions.md (D-08).

## In the app

1. **Today's news**: 3 cards with title, level toggle (A2/B1), coverage on the learner's lexicon.
2. **Read** in `<FaText tap>` (glossary words pre-highlighted); listen (TTS); answer the questions.
3. **Tehrani retell**: read the 2-sentence spoken summary aloud, then record your own retell (optional, goes to Fluency Mirror as a free monologue).
4. **Go to the original**: button opens the BBC article (new tab). In Months 5–6 the habit is to read the full original with the Popup Reader extension; a "how did it go" prompt records time taken and lookups (from the extension) for the Phase 4 test: read a BBC article in under 10 minutes with 5 or fewer lookups.
5. **Paste mode** (personal, never published): paste any article's text → simplified locally with the same prompt, kept on the device.

## Claude prompt (`generate`)

```
Write original simplified news for a learner of Persian, based only on the headline and summary given. Do not copy sentences from the summary; write new ones. Stick to facts stated in the headline and summary; don't add details you are not sure of. If the summary is too thin to write 80 words honestly, write less.
For each story: A2 (~80 words, sentences ≤ 10 words, standard written Persian with the most common words), B1 (~150 words), a glossary of up to 10 harder words (English, Finglish), 3 comprehension questions with answers, and a 2-sentence spoken Tehrani retelling.
```

```ts
z.object({ stories: z.array(z.object({ id: z.string(), a2: z.string(), b1: z.string(),
  glossary: z.array(z.object({ fa: z.string(), en: z.string(), tr: z.string() })).max(10),
  questions: z.array(z.object({ q: z.string(), a: z.string() })).length(3),
  spoken: z.string() })) })
```

## Data

`public/data/news/*.json` (shared), `content` (kind `news`, `url`), `sessions` (tool `news`), `metrics` (`read.coverage` of the learner on the simplified and, when pasted, the original; `news.originalMinutes`, `news.originalLookups`).

## Metric it moves

Known-word share of real BBC lead paragraphs (Phase 3 test: 90%), and the Phase 4 test (full article in < 10 minutes, ≤ 5 lookups).

## Acceptance criteria

1. The job is idempotent per date, never commits article bodies, and every story has the BBC link and attribution.
2. A2/B1 texts meet the coverage threshold on the level profiles (validator in CI).
3. Prompt eval: on 10 fixture headline+summary pairs, no invented numbers, names or dates absent from the input (rubric check).
4. Paste mode never sends pasted text anywhere except the learner's own Claude call, and never stores it in `public/`.
5. Muted topics are respected; three stories per day with varied sections.
