# 19 · Sentence mining

| | |
|---|---|
| Habit | 8 Read (one paragraph counts); reviews count towards 2 Memorise |
| Phase | 1 (added 7 Dec, decisions.md D-25) |
| Route | `#/tool/mine`, review at `#/tool/mine/review` |
| Effort | 1 evening |
| Depends on | `core/srs/vocab.ts` (known words), `core/srs/review.ts` (FSRS review), `claude.parse` (`extract`) |

## Purpose

The best sentence to learn from is one where you know every word but one (i+1). Sentence mining takes Persian the learner already met (a Majid transcript, a post, an article, a chat), finds those sentences, and turns them into cloze cards. It is the text-first half of Clip Miner (tool 07): no audio or transcriber needed.

## User flow

1. Paste text. Optional: where it's from and a link to the original (kept for attribution, never copied anywhere).
2. **Pick** (one sentence at a time, best first): new-looking words are highlighted.
   - One new word: it's preselected. Several: tap the ones you don't know; the rest are marked known.
   - **Mine it**, **I know these** (all open words become known), or **Skip**.
   - A word decided once isn't asked again in the same text. At most 10 sentences per haul.
3. **Gloss**: one Haiku call translates each sentence, gives a spoken form if the source was formal, and glosses the target words.
4. **Done**: coverage of the text, cards made, words marked known. Each card can be removed.
5. **Review**: cloze (target blanked, English shown) → Show → Again / Hard / Good / Easy. A missed card comes back once at the end of the round. New cards are capped at 10 a day.

## Logic

- Known words = lexicon (any status) + words of all Bolbol cards + words of Persian 1000 phrases reviewed on this device + Persian 1000's `glossary.json` keys (D-25) + function words + every form of the 41 drilled verbs.
- A word is known under a clitic, plural, `است` or verb prefix (two suffix rounds: دانشجوهاست → دانشجو).
- Sentences of 3–25 Persian words with 1–3 new words are offered, fewest new first. If fewer than 5 qualify, the least hard of the rest fill up to 5.
- Cards: `kind: 'sentence'`, `fa` = spoken form, `formal` = the original when it was formal, `note` = target glosses, `tags` = `cloze:<word>`, `source.tool = 'mine'` with the link. Targets go into the lexicon as `seen` with their gloss.

## Claude prompt (`extract`)

In `lab/src/tools/mine/prompts.ts`; output schema in `schema.ts`. Native sentences are never corrected; a formal sentence gets a minimal spoken rewrite.

## Metrics

`mine.sentences`, `mine.newWords`, `mine.coverage` (per haul); `mine.reviewed`, `mine.recall` (per review round).

## Acceptance criteria

1. Sentences with one new word come first; repeats, very short and very long sentences are dropped (unit tests).
2. ZWNJ, Arabic letters, clitics and verb forms don't make a known word look new (unit tests).
3. Words not tapped are marked known; a decided word isn't asked again in the same haul (unit tests).
4. One extract call per haul; a failed call keeps the picks and offers Retry (unit tests).
5. Cloze blanks the target through ZWNJ and clitics (unit tests).
6. Reviews go through FSRS and are logged; 10 or more tick habit 2 (unit tests).
7. Works at 390×844 with no key until the gloss step, which says what's missing (checked by hand).

## Deviations

- Audio for mined sentences waits for Clip Miner.
- `evals/mine` not run yet (costs credit; ask first).
