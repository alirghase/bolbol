# 04 · Use-It Tracker

| | |
|---|---|
| Habit | 3 Use (pick 3 phrases each morning; use each in a chat, a text and the journal) |
| Phase | 1 (Dec, week 4, with Daftar) |
| Route | Today tab card + `/today/use-it` |
| Effort | Part of the Daftar weekend |
| Depends on | knowledge ladder, lemmatiser, verbs engine, `claude.parse` (`extract`) for borderline matches |

## Purpose

Recognising a phrase isn't knowing it. A phrase only counts as known once you've **said or written it for real**. The tracker picks 3 phrases of the day, shows them where you'll see them, and detects when you actually use them in Debrief, Daftar, Sara and Fluency Mirror. After 3 real uses in at least 2 different contexts, a card becomes `active`.

## User flow

1. **Morning** (on first open of the day, or the Today tab): "Today's 3" card with each phrase, its English and audio. Buttons: *Swap* (pick another), *Hear*, *Copy* (to paste into a chat).
2. **During the day**: phrases are pinned at the top of Session Prep and Daftar, and passed to Sara (she'll create chances to use them).
3. **Detection**: when Debrief, Daftar, Sara or Mirror finishes, each phrase used is ticked automatically, with the evidence line.
4. **Manual tick**: "I used it" → where (text to a friend / family call / other) and optionally paste the message. Manual ticks count, but only one per phrase per day.
5. **Evening**: Today card shows 0–3 used; unused phrases roll over (max once) or return to the pool.
6. **Progress**: active phrases count, list of active phrases with where they were used.

## Selection

`useIt.pickToday()` at 04:00 Europe/London (or first open):

1. Candidates: cards with ladder `recognised`, `useCount < 3`, not suspended, kind `phrase` or `fix`.
2. Score = 0.4 × usefulness (p1000 core `rank` or lexicon frequency of its words, normalised) + 0.3 × personal (from Debrief/Daftar/Sara/Clip Miner/Majid > seed) + 0.2 × theme fit (today's weekday theme from the plan: Mon past-tense recap, Tue role-play theme, Wed opinions, Thu storytelling) + 0.1 × recency of learning.
3. Pick top 3 with diversity: no two from the same `cat`, at most one `fix`.
4. Bad-day minimum: the habit counts as done with 1 of 3 used.

## Detection — `useIt.detect(text, cards, ctx)`

Lives in `core/srs/useit.ts` because four tools use it.

1. Tokenise and lemmatise the learner's text (learner lines only, after cleanup).
2. For each phrase, build a **pattern**: its content-word lemmas in order, with verbs as verb IDs (so «دلم می‌خواد برم» matches «دلم می‌خواست بریم»), allowing up to 2 inserted tokens between pattern words and any clitics.
3. Score = matched lemmas ÷ pattern lemmas, with order bonus.
   - ≥ 0.9 → used (auto).
   - 0.6–0.9 → **borderline**: batch all borderline cases into one `extract` call (Haiku) asking whether the learner used the phrase (same meaning, any conjugation) and whether correctly.
   - < 0.6 → not used.
4. Each use stores `{cardId, where, evidence (the line), sessionId, auto: true, correct}`. An incorrect use counts as an attempt but not toward `active`; it creates a fix suggestion.

### Borderline prompt (`extract`)

```
For each item, decide whether the learner's line uses the target phrase: same meaning and the same key words, any person, tense or clitic. Then decide whether it was used correctly in spoken Tehrani.
```

```ts
z.object({ items: z.array(z.object({ i: z.number(), used: z.boolean(), correct: z.boolean(), note: z.string().optional() })) })
```

## Data

- `usage` rows per day; `cards.useCount`, `cards.lastUsedAt`, `cards.ladder`; `lexicon.produceCount`.
- Promotion: `useCount ≥ 3` and uses span ≥ 2 distinct `where` values → `active`.

## Metric it moves

`use.activePhrases` (cumulative) and `use.dailyHits` (0–3). Plan target for Phase 1: a 300-phrase active core by end of Month 2.

## Deviations (7 Dec 2026)

- No lemmatiser yet: detection compares content words with clitics allowed (کتابمو ↔ کتاب) and maps every verb form to its verb with the Verb Ladder engine, so «دلم می‌خواد برم» matches «دلم می‌خواست بریم». 39 of 40 fixtures are decided outside the borderline band, all correctly.
- Candidates: Bolbol phrase/fix cards plus Persian 1000 phrases you've passed at least twice in its review (read from this browser). On a device with no Persian 1000 progress, the core set's most useful phrases. A picked Persian 1000 phrase gets a card row `p1000-<id>` so its uses can be counted (P1-05 will use the same ids).
- Score: usefulness (core rank), personal (from Debrief/Daftar/Sara) and recency; the weekday theme fit isn't used yet. Diversity also avoids two phrases sharing a content word.
- Unused phrases don't roll over yet; each day picks afresh.
- Sara and Mirror don't exist yet; they will call `detectAndRecord` when they're built.
- "Same three on every device" holds per device: there's no sync.

## Acceptance criteria

1. Today's 3 are stable for the day (same three on every device open) and respect the diversity rules.
2. Detection unit tests: 40 fixture pairs (phrase, learner line) covering conjugation changes, clitics, inserted words, and near-misses; ≥ 95% agreement with labels on the non-borderline band.
3. Borderline cases are batched into one Claude call per session, never one call per phrase.
4. Debrief, Daftar, Sara and Mirror all call `useIt.detect` and the Today card updates without a reload.
5. A card becomes `active` only after 3 correct uses in ≥ 2 contexts; manual ticks limited to one per phrase per day.
6. `use.activePhrases` and `use.dailyHits` are recorded daily and charted on the tracker page.
