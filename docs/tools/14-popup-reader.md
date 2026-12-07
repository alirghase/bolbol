# 14 · Popup Reader

| | |
|---|---|
| Habit | 8 Read (intensive reading: look up every unknown word, mark vowels and ezafe) |
| Phase | 5 (April–May). The `<GlossSheet>` core is built earlier with Graded Reader (Phase 3) |
| Route | `/read/popup` (reader view) and `extension/` (browser extension) |
| Effort | 1 weekend for the reader view, 1 for the extension |
| Depends on | tokeniser, lemmatiser, glossary + lexicon, `claude.parse` (`gloss`), Register Switcher, cards |

## Purpose

Tap any Persian word in any text to see its meaning, **vowels** (short vowels aren't written), **ezafe** in context, and pronunciation notes for Arabic readers, then save the sentence to the deck. Works in an in-app reader (paste text) and, later, as a browser extension on BBC Persian, Wikipedia, Instagram on the web, Telegram web and Ganjoor.

## User flow

1. **Reader view**: paste text (or open a story/news item). Text renders in `<FaText tap>` with known words plain, seen words dotted, unknown words underlined.
2. **Tap a word** → `<GlossSheet>`:
   - Word as written + **with vowels** (harakat on the word) + Finglish.
   - Meaning **in this context** (not a dictionary list), and the lemma («کتاب‌هایش» → کتاب + ها + یش).
   - **Ezafe**: whether this word takes an ezafe here (e.g. «کتابِ خوب»), shown as a mark and in Finglish.
   - Notes for Arabic readers when relevant: pronunciation (ض = z, و = v), false friend warning.
   - Spoken form if the text is formal (Register Switcher rule: «می‌گوید» → «می‌گه»).
   - Buttons: hear (TTS of the word and of the sentence), **Save sentence** (card with the sentence, formal + spoken, English, Finglish), mark known.
3. **Long-press a sentence** → translate the whole sentence, show the spoken Tehrani version (for the plan's "read aloud Tehranised" step).
4. Stats bar: words, unknown share, lookups so far.

## Lookup logic (cheapest first)

1. `lexicon` hit with gloss and Finglish cached → instant, no network.
2. `glossary.json` hit (8,646 forms from Persian 1000) → gloss instant; vowels/ezafe in context still need step 3 unless cached for this form.
3. `gloss` route (Haiku, effort `low`): word + its sentence → context meaning, vowelled form, Finglish, lemma, ezafe flag, notes. Cached in `lexicon` per form; ezafe is per occurrence so it's cached per sentence hash.
4. Batch prefetch: when a text opens, all unknown words (status < seen, not in glossary) are glossed in **one** batched call in the background, so taps are instant.

```
For each word, using its sentence: give its meaning in this context (≤ 6 words), the word with short vowels marked, Finglish (Persian 1000 style), its lemma, whether it takes ezafe in this sentence, and a note only if useful for a reader who knows Arabic (different pronunciation or different meaning in Persian).
```

```ts
z.object({ words: z.array(z.object({ i: z.number(), gloss: z.string(), vowelled: z.string(), tr: z.string(),
  lemma: z.string(), ezafe: z.boolean(), note: z.string().optional() })) })
```

## Browser extension (`extension/`)

- Manifest V3, Chrome/Edge first, Safari later via `xcrun safari-web-extension-converter`.
- Content script walks text nodes on pages with Persian (≥ 30% Arabic-script letters), wraps words on tap (not on page load, to keep pages fast).
- Shares `core/fa` and the gloss logic via a build target; the learner's key and lexicon are stored in the extension's own storage (synced from Bolbol via an export/import code, since origins differ).
- "Save sentence" stores to the extension; Bolbol imports pending saves on next open (via a copy-paste code or the extension messaging Bolbol tab).
- Never sends page content anywhere except the selected word and its sentence to Claude.

## Data

`lexicon` (gloss, tr, lemma), `cards` (source `popup-reader`, `url`), `metrics` (`read.lookupsPer100`).

## Metric it moves

`read.lookupsPer100` (target from ~15 to < 3), and saved sentences per week.

## Acceptance criteria

1. Taps on cached words show the sheet in < 100 ms; uncached words in < 2 s.
2. Opening a 500-word text triggers at most one prefetch call.
3. Lemma splitting tests cover plural, clitics, ezafe «ی», object «رو/ـو», verb prefixes.
4. Saved sentences carry both registers and the source URL.
5. Extension: wraps words only on Persian-heavy pages, never alters page layout until tapped, and passes a basic BBC Persian smoke test.

## Deviations (7 Dec build)

- Reader view only; the browser extension is still to come.
- Long-press a sentence is a **Whole sentence** button in the sheet instead (long-press fights text selection on iPhone).
- Glosses are cached in a `glosses` table (schema v3), not in `lexicon`, because a looked-up word isn't a known word (D-28). Ezafe is kept per occurrence in the session.
- A tapped word counts once per occurrence, so tapping the same word twice isn't two lookups.
- Offline split of a word into parts (`core/fa/lemma.ts`) is shown before Claude answers; a word already in the learner's list is never split.
- Hear uses the device's Persian voice until Azure TTS lands.
