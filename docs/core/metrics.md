# Metrics (`src/core/metrics/`)

Every tool reports at least one number so the learner can see whether it works ("measure before you share"). Definitions are fixed here so the Error Dashboard can chart them together. All values go to the `metrics` table with a `MetricName`.

## Speaking fluency (from word timestamps of the learner's speech)

Computed by `fluency.compute(transcript, speakerLabel)` on learner segments only.

| Name | Definition | Notes |
|---|---|---|
| `speech.wpm` | Persian words ÷ speaking time in minutes | Speaking time = first word start → last word end of the learner's turns, minus the partner's turns. Pass marks in the plan use words per minute (60 → 80 → 100) |
| `speech.spm` | Syllables per minute | Syllables counted from Finglish (one per vowel group: a, aa, e, i, o, oo, ey, ow). Finglish comes from the cleanup call. Optional; wpm is the headline |
| `speech.pausesPerMin` | Silent pauses ≥ 250 ms *between learner words within a turn* per minute | Pauses at turn boundaries excluded |
| `speech.longPausesPerMin` | Pauses ≥ 2 s per minute | Monthly self-test uses > 2 s; Phase 1 pass mark is "no pause over 5 s" → also store `speech.maxPauseSec` |
| `speech.mlr` | Mean length of run: mean number of words between pauses ≥ 250 ms | Also store syllable MLR when Finglish is available |
| `speech.filledPerMin` | Filled pauses per minute: «اِ»، «اِم»، «چیزه»، «اوم»، and English "um/uh" | Detected from tokens; «یعنی» counted only when Claude marks it as a filler |
| `speech.englishPerMin` | Latin-script (English) words per minute | From transcript tokens with `isLatin` plus words Claude marks as English fallbacks |
| `speech.errorsPer100` | Errors ÷ learner words × 100 | Errors from the analysing call; severity ≥ 2 only for the headline; all severities also stored |
| `speech.errorsPerMin` | Errors per minute of speaking time | The plan's pass marks ("under 4 errors a minute") |
| `speech.distinctVerbs` | Distinct verb lemmas used | From the lemmatiser |
| `speech.rareShare` | Share of content words outside the top 1,000 by frequency rank | Lexical range |
| `speech.talkShare` | Learner speaking time ÷ total speaking time | Debrief only; aim > 50% |

## Retrieval

| Name | Definition |
|---|---|
| `recall.medianMs` | Median time-to-reveal on cards graded Good/Easy in a day (spoken recall speed) |
| `verbs.medianMs` | Median answer time in Verb Ladder per tense (tag `tense`) |
| `verbs.accuracy` | Share correct in Verb Ladder per tense |

## Listening

| Name | Definition |
|---|---|
| `listen.wer` | Word error rate of the learner's typed transcription of a native clip vs the reference: (S + D + I) ÷ reference words, on `fa.key` tokens. Target < 40% in month 1, < 10% by month 6 |
| `listen.missType` | Counts per tag: unknown word / missed sound / speed (learner tags each miss) |
| `listen.comprehension` | Self-rating 1–5 per episode, or % correct on generated questions |
| `listen.maxSpeed` | Fastest playback rate the learner marks as "still followable" |
| `listen.inBandShare` | Share of logged listening minutes whose coverage is 95–98% |
| `listen.nativeShare` | Share of listening minutes that were native (not generated) audio |

## Reading

| Name | Definition |
|---|---|
| `read.wordsPerWeek` | Words read in finished texts |
| `read.wpm` | Words ÷ active reading time (time with the page visible, capped at 2 min per idle stretch) |
| `read.lookupsPer100` | Word taps ÷ words read × 100. Target 15 → under 3 |
| `read.coverage` | Known-word share of a text at the time it was opened |

## Writing

| Name | Definition |
|---|---|
| `write.errorsPer100` | Daftar errors (excluding mechanical fixes) ÷ words × 100. Target < 3 by June |
| `write.mechanicalPer100` | Virastar fixes ÷ words × 100 (ZWNJ, letters, punctuation) |
| `write.wordsPerWeek` | Words written in Daftar |
| `write.recallScore` | Similarity of the from-memory rewrite to the corrected text (1 − normalised edit distance) |
| `dictation.cer` | Character error rate in Dictation Trainer: edit distance ÷ reference characters, on `normalise`d text with ZWNJ kept |
| `typing.cpm` | Persian characters per minute in Dictation Trainer |

## Use and coverage

| Name | Definition |
|---|---|
| `use.activePhrases` | Cards with ladder `active` |
| `use.dailyHits` | Phrases of the day used (0–3) |
| `vocab.known` | Lexicon rows with status ≥ known |
| `vocab.active` | Lexicon rows with status active |
| `coverage.subs` | Known-word share of the OpenSubtitles frequency list, weighted by frequency (same method as Persian 1000's `coverage.py`, but with *known* words instead of deck words) |

## Habits

`habit.<n>.done` (0/1 per day) for the 8 habits, set automatically where a tool can tell (a review session, a Debrief, a Daftar entry...) and by a tap otherwise. Streaks are computed, not stored.

## Monthly self-test

Stored as a `sessions` row with `tool: 'mirror'`, `mode: 'self-test'` and these metrics tagged `test: 'baseline' | 'p1' | 'p2' | 'p3' | 'p4'`: `speech.wpm`, `speech.errorsPerMin`, `speech.maxPauseSec`, `listen.comprehension`, `test.friendRating` (1–5, entered by hand), `test.passed` (0/1 per pass mark in the plan).
