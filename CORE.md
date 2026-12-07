# The core set: chasing the words people actually say

`core.json` adds **754 everyday phrases** to the deck. Each was written around one or more of the most frequent words in spoken Persian that no phrase in the deck used yet. With it, the deck covers **78.5% of all words in real spoken Persian**, up from 66%.

## How "80%" is measured (and what it isn't)

There is no free corpus of "the most common Persian sentences", and sentences are too varied to count that way: even the commonest full sentence is a tiny share of speech. What can be measured is **word coverage**: the share of all the words people say that you know.

- **Source:** the [OpenSubtitles 2018 Persian frequency list](https://github.com/hermitdave/FrequencyWords) (CC-BY-SA-4.0). It counts the words in millions of lines of film and TV subtitles. Subtitles are the best free stand-in for everyday speech, and the Persian ones are mostly colloquial (رو، اون، یه، آره، باشه are all in the top 50).
- **Method:** `tools/coverage.py` splits every deck phrase (spoken and formal form) into word forms and adds up how many of the subtitle words they account for.
- **Result:**

  | | Before | With core set |
  |---|---|---|
  | Share of all spoken words covered | 66.0% | **78.5%** |
  | Top 100 words (41.5% of speech) | 96 | 100 |
  | Top 500 words (63.5% of speech) | 396 | 480 |
  | Top 2,000 words (80.7% of speech) | 908 | 1,647 |

- **Why not exactly 80%:** the 2,000 most frequent words make up 80.7% of speech. The deck now covers 95% of that band. The 353 words it skips are mostly dubbed-film vocabulary (پلیس، اسلحه، لعنتی), foreign names and written-only words (توسط، بسیار), which add up to 4% of subtitle speech but very little of real Tehrani conversation. So for everyday talk, the deck is at or past the 80% mark.
- **Caveats:** it counts word forms, not meanings, so «شیر» (milk / lion / tap) counts once. Knowing a word in one phrase isn't the same as knowing it everywhere. And research suggests you need about **95–98% word coverage** to follow conversation comfortably, so 80% is the base camp, not the summit. The weekly batches keep climbing from here.

Run `python3 tools/coverage.py --missing 100` at any time to see the current figure and the next 100 words to target.

## How it fits the app

The app loads `core.json` after the first 1,000. New cards now **alternate**: one from your regular queue (the first 1,000 and the weekly batches), then one from the core set. So the core set doesn't hold up the weekly phrases, and at 20 new cards a day (10 of them core) it takes about 11 weeks.

Each core phrase has the usual fields plus:

- `tr`: Finglish, for checking vowels (`nemidoonam chi kaar konam`). The app doesn't show it; it's in the exports.
- `words`: the high-frequency words the phrase was written to teach.
- `rank`: the frequency rank of its most common target word. The set is ordered by this, so the most useful phrases come first.

## Exports

- `exports/core.csv`: the core set, with spoken form, formal form, Finglish, English, theme, note, target words and frequency rank. Opens in Excel, Numbers or Google Sheets.
- `exports/anki-all.tsv`: the whole deck (2,054 phrases) for Anki. In Anki, choose *File → Import*. The file's header sets the tab separator and columns (English, Persian, Formal, Finglish, Note, Id, Tags), so map them to a note type with those fields. Tags mark each phrase as `base`, `week` or `core`, plus its theme.

Rebuild both with `python3 tools/build_core.py` after editing `phrases/core.json`.

## The polyglot method behind it

What experienced polyglots and the research on second-language learning tend to agree on, and how this repo uses it:

1. **Frequency first.** Learn the words and chunks that carry most of the language before anything else. That's this coverage tool and the core set.
2. **Learn in sentences and chunks, not single words.** «حوصله‌م سر رفته» is easier to say in real time than four separate words. Every card here is a phrase.
3. **Spaced repetition for memory.** The app's 1, 3, 7, 16, 35, 90 and 180-day intervals.
4. **Lots of comprehensible input.** Listening to things you mostly understand: Majid's lessons, then Persian YouTube, podcasts and series with Persian subtitles. As coverage rises, more of it becomes comprehensible.
5. **Speak early, every day.** Daily chats with a friend, and saying every card out loud in the app.
6. **Sentence mining.** When you hear a useful sentence you didn't know, add it as a card. Every new language starts with frequency and grows from your own input.

## Reusing it for French

`tools/coverage.py` only needs a frequency list and a deck. FrequencyWords has the same OpenSubtitles list for French (`content/2018/fr/fr_full.txt`), so the same loop works: measure coverage, list the most frequent missing words, write phrases around them, repeat.
