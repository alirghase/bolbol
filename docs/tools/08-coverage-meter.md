# 08 · Coverage Meter

| | |
|---|---|
| Habit | 6 Listen (passive listening at 95–98% known words) |
| Phase | 2 (January–February, with Clip Miner) |
| Route | `/listen/coverage` (also a widget inside Clip Miner, Reader, News, Popup Reader) |
| Effort | ½–1 weekend |
| Depends on | tokeniser, lemmatiser, lexicon, frequency list, `claude.parse` (`gloss`) for card drafts |

## Purpose

Comfortable understanding needs about 95–98% of running words known. Coverage Meter compares any transcript or text with the learner's **known** words and says what share they know, so the learner can pick audio in the right band, and pushes the missing high-value words into the deck. It's Persian 1000's `coverage.py`, but measured against what the learner knows rather than what's in the deck.

## Inputs

- A transcript from Clip Miner, a Graded/News text, or pasted text.
- An uploaded subtitle file (`.srt`, `.vtt`) for a film or series episode the learner has.
- A YouTube or podcast episode **logged** by title + URL + transcript source (the learner pastes or uploads the transcript; nothing is fetched or stored from the provider).

## User flow

1. Add text / subtitle / clip.
2. Result card:
   - **Coverage**: % of running Persian tokens with lexicon status ≥ known (big number) and ≥ seen (smaller).
   - **Band**: < 90% *too hard*, 90–95% *stretch* (intensive only), **95–98% *ideal for passive listening***, > 98% *easy*.
   - **Missing words** sorted by count in this text × global frequency: form, gloss, count, example line. Tick to make cards.
   - **What would change it**: "learn these 12 words → 96.1%".
3. **Library**: every measured item with its coverage at the time and now (recomputed as the lexicon grows), status (to watch / watched), and series. Sort by "closest to 96%". This is the **recommendation list** for passive listening.
4. **Global gauge**: `coverage.subs` (known-word share of spoken Persian from the subtitle frequency list) and its trend.

## Data

- `content` rows (kind `episode` / `clip` / `article`) with `coverage` and the token counts; text stored only for learner-provided content, locally.
- `public/data/freq/fa-subs.tsv`: OpenSubtitles 2018 Persian frequency list (top 50k), built by `scripts/build-freq.ts` with the same normalisation and variant map as `fa.key` (credit CC-BY-SA-4.0).
- `cards` created from missing words: `kind: 'sentence'` using the line where the word occurred (sentence cards beat single words), source `coverage`.

## Logic

1. Tokenise; drop numbers, Latin tokens, and names (tokens tagged by a simple proper-noun list plus Claude `gloss` call flags when making cards).
2. For each token, known if `lexicon[key]` status ≥ known **or** any lemma candidate from `lemmatise` is known with high confidence (so «کتابامونو» counts if «کتاب» is known). Track unknown keys.
3. Coverage = known tokens ÷ Persian tokens.
4. Missing-word priority = count in text × log(1 + 1/rank) (rank from frequency list; unknown rank → 50,000).
5. Card drafts for selected words: one `gloss` call (Haiku) with the selected words and their context lines → `CardDraft` (spoken sentence from the context, cleaned; English; Finglish).
6. Recompute library coverage weekly (cheap, local).

## Claude prompt (`gloss`)

```
For each word, using its context line from a native Persian transcript, return a short card: the context line cleaned into colloquial Tehrani spelling (trim to at most 12 words around the word), its English, Finglish, the word's meaning in this context, and whether the word is a proper name (if so, no card).
```

## Metric it moves

`listen.inBandShare` (share of logged listening minutes with coverage 95–98%) and `coverage.subs`. Secondary: `read.coverage` when used on texts.

## Acceptance criteria

1. On a fixture text with a known lexicon, coverage matches a hand-computed value exactly (unit test, including clitics and ZWNJ variants).
2. `.srt` and `.vtt` parsing strips timestamps, tags and speaker labels.
3. "Learn these N words → X%" is correct (recomputed with those words treated as known).
4. Library re-sorts by distance from 96% after lexicon updates without a network call.
5. `coverage.subs` for the learner is computed with the same method as Persian 1000's `coverage.py` and matches it when the lexicon equals the whole deck (cross-check test with a fixture).
