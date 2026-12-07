# 13 · Error Dashboard

| | |
|---|---|
| Habit | All; the Sunday 15-minute review |
| Phase | 4 (March), with a minimal version in Phase 1 |
| Route | `/progress` |
| Effort | 1 weekend (minimal list view in Phase 1: ½ evening) |
| Depends on | `errors`, `metrics`, `sessions`, habit records, uPlot |

## Purpose

One place that answers "am I getting better, and what should I fix next?". It charts errors per 100 words by type over time from Daftar, Fluency Mirror, Debrief and Sara, runs the **Sunday review** (pick next week's top 3 fixes, check each habit's streak), holds the monthly self-test results against the pass marks, and sends the progress summary to Persian 1000's Sunday job.

## Screens

1. **Overview**
   - Headline tiles with 30-day sparklines: speech errors/100 words, written errors/100 words, words/min (benchmark), English words/min, active phrases, known words, listening WER, lookups/100.
   - This week's focus (3 error types) and how each is trending.
   - Habit grid: 8 habits × last 28 days, with streaks and "never miss twice" warnings (two misses in a row turns the row pomegranate).
   - Month-to-date API cost.
2. **Errors**
   - Stacked area chart: errors per 100 words by type family per week, toggle speech / writing / both.
   - Table by type: count this week, last week, 4-week trend, retired count, example (latest wrong → right).
   - **Recurring**: same `right` form wrong ≥ 3 times in 14 days → listed with all contexts and a "drill this" button (creates or boosts the fix card; verb ones go to Verb Ladder's Error replay).
   - Filter by source tool, severity, date range; tap an error to open its session (audio plays from the timestamp).
3. **Sunday review** (wizard, ~15 minutes, prompted on Sunday mornings)
   1. Last week in numbers (vs the week before).
   2. Top error types suggested by `score = rate × severity × recurrence`; learner picks 3 → `settings.weeklyFocus`. These are injected into every analysing prompt and Session Prep for the week.
   3. Habit streak check; pick one habit to protect this week.
   4. Disputed corrections (from Daftar/Debrief "I think this was right") to review with the friend.
   5. **Send progress to the Sunday job** (mastery summary + top errors + mined phrases; see scheduler.md).
4. **Tests**: monthly self-test history: each test's metrics vs pass marks, recordings playable side by side with the baseline (12 Dec 2026). If a pass mark is missed, show the plan's rule: repeat the last two weeks of the phase with the top 3 error types before moving on.

## Logic

- Errors per 100 words by type and week = errors of that type in channel ÷ learner words in that channel's sessions that week × 100. Learner words per session come from `sessions.wordCount`.
- Weekly buckets start Monday, Europe/London.
- Charts: uPlot, lazy-loaded; data aggregated in a Web Worker for speed when > 10k errors.

## Data

Reads everything; writes `settings.weeklyFocus`, `sessions` (tool `dashboard`, mode `sunday-review`) and the progress issue link.

## Metric it moves

`speech.errorsPer100` and `write.errorsPer100` (target < 3 by June) — the dashboard makes them visible; it's also where the learner checks every other tool's metric.

## Acceptance criteria

1. Phase 1 minimal version: a list of the last 50 errors with type filter and counts by type (before charts exist).
2. Per-type, per-week rates are unit-tested on a fixture database with known answers.
3. Sunday review sets `weeklyFocus`, and the next Daftar/Debrief request includes it (asserted by intercepting the request body).
4. Recurring-error detection lists forms wrong ≥ 3 times in 14 days and can create a drill in one tap.
5. Self-test view shows pass/fail per mark per phase and plays the baseline and latest recordings.
6. Dashboard renders in < 500 ms with 5,000 errors and 20,000 metric rows on an iPhone 12.
