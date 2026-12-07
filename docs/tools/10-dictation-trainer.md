# 10 · Dictation Trainer

| | |
|---|---|
| Habit | 7 Write (5 minutes of dictation); also listening's reduced-form dictation |
| Phase | 3 (February) |
| Route | `/study/dictation` |
| Effort | ½–1 weekend |
| Depends on | TTS (cached), `<Diff>` (character level), normaliser, cards. **No AI at runtime.** |

## Purpose

Dictation trains exactly the things an Arabic-script reader gets wrong when writing Persian: homophone letters (ز/ذ/ض/ظ, س/ص/ث, ت/ط, ه/ح, ق/غ, ا/ع), half-spaces, colloquial spellings, and the endings you don't hear clearly. It costs almost nothing to run: audio is cached TTS or the learner's mined clips.

## Modes

| Mode | Source | What you type |
|---|---|---|
| **Sentences** | Known cards (`recognised`/`active`) | The whole sentence |
| **New sentences** | Graded Reader / News sentences just above level | The whole sentence |
| **Reduced forms** | Clip Miner segments and Graded Listening with endings and function words gapped (می‌___م، کتاب___، ___ رو) | Only the gaps |
| **Homophone drill** | Words from the learner's `orthography.homophone` errors and a list of common confusables | The word |
| **Typing** | Any of the above, timed | Speed focus (`typing.cpm`) |

## User flow

1. Pick mode (default: Sentences, 5 items).
2. Audio plays (auto, 1.0×; replay button; 0.8× button). Number of plays is recorded.
3. Type in Persian (keyboard hint if Latin detected; Shift+Space = ZWNJ reminder for desktop).
4. **Check**: character-level diff (`diff-match-patch` on normalised strings, with ZWNJ kept), plus a word-level view. Error classes coloured: homophone letter, ZWNJ/space, missing/extra letter, wrong word.
5. Each item scores CER; the set ends with CER, characters/minute, and the top error class.
6. Words misspelt twice become homophone-drill items; sentences with > 20% CER are scheduled again tomorrow.

## Logic

- Normalisation before diff: `normalise` (letters, digits) but **not** ZWNJ removal; ZWNJ errors are a class of their own.
- Error classification (deterministic): for each substitution in the diff, check if `{expected, typed}` is a pair in `homophones.json` (ز ذ ض ظ / س ص ث / ت ط / ه ح / ق غ / ا ع ء / و ؤ); a missing/extra U+200C or space = ZWNJ; else letter/word.
- Spoken vs formal: the expected text is whatever register the card has; for spoken cards, accept common chat spellings via the variant map (میخوام is accepted for می‌خوام with a ZWNJ note, not an error).
- Reduced-form gaps: choose tokens with suffixes/clitics or function words (رو، که، یه، ـه، ـم) via the tokeniser.

## Data

`sessions` (tool `dictation`), `metrics` (`dictation.cer`, `typing.cpm`), `errors` (channel `writing`, `orthography.*`), `cards` (homophone items as `kind: 'word'`, source `dictation`).

## Metric it moves

`dictation.cer` (weekly median, trending down) and `typing.cpm`.

## Acceptance criteria

1. Works fully offline with cached TTS; no Claude or ASR calls.
2. CER and classification unit-tested on 30 fixture pairs including each homophone group and ZWNJ cases.
3. Chat spellings from the variant map are accepted with a note, not counted as errors.
4. Reduced-form mode gaps only suffix/clitic/function tokens and shows the full sentence after checking.
5. `dictation.cer` and `typing.cpm` are charted on the tool's home.
