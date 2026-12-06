# Phrase-writing brief (shared by all batches)

Learner: intermediate English-speaking learner of **spoken Tehrani Persian**. Reads Persian script fluently, so there's **no transliteration**. Holds simple conversations and wants everyday fluency.

Goal: the most useful, highest-frequency **spoken** phrases a person really says in daily life in Tehran. Think "what would I hear 10 times a week", not textbook sentences.

## Rules
1. **Register: colloquial Tehrani as people write it in chats.** Examples: «می‌خوام»، «نمی‌دونم»، «کجا می‌ری؟»، «چی کار می‌کنی؟»، «بریم»، «اینو بده»، «باهاش حرف زدم»، «خونه‌ام»، «یه کم»، «الان میام». Use the colloquial verb forms (می‌رم / می‌گه / می‌شه / نمی‌تونم), the object marker «رو / ـو», «یه», «این‌جا / اون‌جا».
2. **Orthography:** Persian ی and ک (never Arabic ي / ك). Use a ZWNJ (U+200C) after the «می» / «نمی» prefixes and before «ها» / «ام» / «ای» suffixes where standard (می‌رم، کتاب‌ها، خسته‌ام). No harakat/diacritics except where essential to disambiguate. Use Persian punctuation «؟» and «،».
3. **Length:** mostly 2–8 words: complete, natural, reusable chunks or sentences. Single words only when they are a very common standalone expression (e.g. «حتماً»، «اتفاقاً»).
4. **Intermediate level:** skip the absolute basics (bare «سلام»، «مرسی»، «خداحافظ»، numbers, colours). Prefer the phrases intermediates are *missing*: fillers, reactions, softeners, natural ways to ask and answer, common verb chunks.
5. **`en`**: natural English meaning (not word-for-word). If it's an idiom, give the natural English equivalent.
6. **`note`** (optional, ≤ 15 words, English): only when there's a useful nuance, such as when to use it, its tone, a literal meaning for idioms, or a taarof context. Leave it out otherwise.
7. **`formal`** (optional): the written/formal form, **only** when it differs a lot from the spoken one (e.g. spoken «نمی‌دونم» → formal «نمی‌دانم»). Leave it out for phrases that are the same or nearly the same.
8. **No duplicates** within your file, and avoid near-duplicates (the same phrase with a different pronoun). Vary the grammar.
9. Order each category from most to least frequent/useful.
10. Accuracy matters more than anything else. If you're not sure a phrase is natural Tehrani speech, replace it with one you are sure of.

## Output
Write a JSON array (UTF-8, valid JSON, no comments) to the file path you are given. Each item:
```json
{"fa": "یعنی چی؟", "en": "What do you mean?", "cat": "glue", "note": "Very common; also 'what does it mean?'", "formal": "یعنی چه؟"}
```
Use exactly the `cat` slugs you are given. Then validate it with: `python3 -c "import json,sys; d=json.load(open(sys.argv[1])); print(len(d))" <file>`, and check that there are no Arabic ي/ك: `grep -c '[يك]' <file>` should print 0.
