# Scheduler and the knowledge ladder (`src/core/srs/`)

## Why change from Persian 1000's scheduler

Persian 1000 uses fixed intervals (1, 3, 7, 16, 35, 90, 180 days). That's fine for one deck, but Bolbol adds cards from a dozen sources with very different difficulty (an error fix you made yesterday vs a phrase you've known since childhood). FSRS estimates per-card stability and difficulty, cuts reviews for easy heritage-known material, and can be fitted to the learner's own history after a few weeks.

## FSRS setup

- Library: `ts-fsrs` (v6.x, MIT), FSRS-6 algorithm.
- Parameters: `request_retention: 0.9`, `maximum_interval: 365`, `enable_fuzz: true`, `enable_short_term: true`, learning steps `1m, 10m`, relearning `10m`.
- Store the `ts-fsrs` `Card` in `cards.fsrs` (dates as epoch ms) and every grading in `reviews`.
- **Optimise monthly**: after ≥ 1,000 reviews, Settings → "Tune scheduler" fits personal weights from `reviews`. Use the FSRS optimizer package if a browser build is available; otherwise run it in a Claude Code batch job on an exported review log and paste the weights back. Keep the previous weights to roll back.

## Daily queue

`srs.queue(now)` builds the study session:

1. **Due reviews**, oldest due first, capped at 200.
2. **New cards** up to `settings.dailyNew` (default 20), interleaved 1:1 between two pools, as Persian 1000 does with its core set:
   - **Personal pool** (priority): cards from Debrief, Daftar, Mirror, Sara, Clip Miner, Majid, Reader — the learner's own gaps. `kind: 'fix'` cards first.
   - **Seed pool**: Persian 1000 base, weekly batches, then core set, in their original order.
3. Phrases of the day (Use-It) are shown first, flagged, if they're due.

Review modes (per card kind):

| Kind | Front | Back | How graded |
|---|---|---|---|
| `phrase` | English | Persian (spoken) + audio; formal underneath if present | Say it aloud, reveal, self-grade |
| `fix` | Context sentence with a gap where the error was, plus English | Corrected sentence; your original crossed out | Say it aloud, self-grade |
| `verb-form` | Cue (e.g. "we / past / رفتن") | Form + audio | Verb Ladder only |
| `sentence` (mined from listening/reading) | Persian audio (or text if no audio) | Persian text + English | Listening card: did you understand it? |
| `word` | Persian word in a sentence | Gloss + vowels | Rarely used; Popup Reader saves sentences, not words |

The review screen measures **time to reveal** (`reviews.elapsedMs`). Median time-to-reveal on Good/Easy cards is the "retrieval speed" metric (see metrics.md): the plan's real target is pulling a phrase out in under a second.

## The knowledge ladder

FSRS says whether you **remember** a card. The plan cares whether you can **use** it. So every card also has a ladder status:

```
new ──first review──▶ seen ──stability ≥ 7d & last rating ≥ Good──▶ recognised
                                                                     │
                       Use-It detects ≥ 3 real uses in ≥ 2 contexts   ▼
                                                                   active ──(fix cards) error not repeated
                                                                     │      in 3 correct uses──▶ retired
```

- `recognised` cards are the candidates for **phrases of the day**.
- `active` cards keep their FSRS schedule but with `request_retention: 0.85` (they get practised in real life).
- `retired` applies only to `kind: 'fix'`: the card is suspended once the error type/form has been produced correctly 3 times since it was made (detected by Debrief/Daftar/Mirror/Sara). This is the plan's "retire it after 3 correct uses".
- If a retired fix's error reappears, the card is un-suspended and reset to relearning.

The same ladder drives `lexicon.status` for words: `seen` / `known` / `active` (see data-model.md).

## Importing Persian 1000

On first open (and from Settings → "Re-import from Persian 1000"):

1. Load phrases from `public/data/p1000/` (base, weeks, core, applying `fixes.json`: overrides and `{remove: true}`).
2. Read `localStorage['p1000-progress']` (same origin). Its `cards` map is `id → [box, due, lapses]`, where `box` indexes `INT = [0,1,3,7,16,35,90,180]`.
3. Map each to an FSRS card:
   - `stability = INT[box]` days (minimum 0.5), `difficulty = clamp(5 + lapses, 1, 10)`, `state = box ≥ 1 ? Review : Learning`, `due = due`, `reps = box`, `lapses = lapses`, `last_review = due − INT[box] days`.
   - Ladder: `box ≥ 3` → `recognised`; `box ≥ 1` → `seen`.
4. Mark the import time; later imports only add new phrase IDs (weekly batches) and never overwrite Bolbol review state.
5. If localStorage is absent (other device, or a different user on the public site), import phrases only.

Unit tests: a fixture `p1000-progress` with 20 cards maps to the expected FSRS states; `fixes.json` removals are honoured; reimport is idempotent.

## Sending progress to the Sunday job

`srs.masterySummary()` produces Persian 1000's mastery format (themes mastered/in progress/not started at 80% known, most-missed phrases, known word count) plus:

- `topErrors`: last 7 days' top 5 error types with 2 examples each;
- `mined`: up to 30 phrases mined this week (fa/en), so the batch can build on them;
- `phrasesOfDayUnused`: recognised phrases that never got used.

Sent the same way Persian 1000 does (GitHub issue labelled `progress` on the persian-1000 repo, opened by a link, no token in the app).
