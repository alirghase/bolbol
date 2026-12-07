# The Persian layer (`src/core/fa/`)

Everything that knows about Persian lives here. It is plain TypeScript, has no network calls, and is covered by golden tests in `src/core/fa/__fixtures__/`.

## 1. Normaliser — `normalise(s)`

Applied to all input before storing or comparing. Deterministic, idempotent.

| Rule | From | To |
|---|---|---|
| Arabic yeh / alef maksura | ي ى | ی |
| Arabic kaf | ك | ک |
| Teh marbuta (outside Arabic loan phrases) | ة | ه |
| Hamza-on-alef variants used as plain alef | أ إ ٱ | ا (keep آ) |
| Heh with hamza in ezafe (written) | ۀ | هٔ (single form, configurable) |
| Tatweel | ـ | removed |
| Arabic/Persian digits | ٠–٩ ۰–۹ | ASCII digits in storage |
| Spaces around ZWNJ, double ZWNJ | | single ZWNJ, no spaces |
| ZWJ / LRM / RLM / BOM | | removed (LRM/RLM kept only in display layer) |
| Space that should be ZWNJ after «می / نمی» before a verb | `می رم` | `می‌رم` |
| Plural/suffix ZWNJ | `کتاب ها`, `خسته ام` | `کتاب‌ها`, `خسته‌ام` |
| Arabic question mark/comma | ? , | ؟ ، (only inside Persian runs) |

The last three are "repairs" and are also done by Virastar. `normalise` does only the safe ones (letters, digits, invisible chars). `repair(s)` = `normalise` + Virastar with the options set in `fa/virastar.ts` (it fixes half-spaces, punctuation and Arabic letters). Daftar shows `repair` changes separately as "mechanical fixes" so they don't inflate error counts.

`key(s)` = `normalise(s)` → strip harakat (U+064B–U+0652, U+0670) → strip ZWNJ → lowercase Latin. This is the lookup key for the glossary, lexicon and coverage (it matches how `glossary.json` keys are built in Persian 1000).

## 2. Tokeniser — `tokenise(s)`

- Splits on whitespace and the punctuation set from Persian 1000's `tools/coverage.py`: `\s ‎ ‏ ؟ ? ! . ، , « » " … : ؛ ; ( ) - /`.
- Keeps ZWNJ inside tokens (می‌خوام is one token).
- Tags each token `isPersian` (Arabic-script letters), `isLatin` (English fallbacks in transcripts), `isNumber`.
- Applies the **variant map** before keying, starting from coverage.py's `VARIANTS` (اره→آره، بزار→بذار، چیکار→چی کار، یکم→یه کم …) and extended as Clip Miner finds new written-colloquial spellings. Variant map lives in `fa/variants.json` with a test per entry.
- Returns `{text, key, start, end, isPersian, isLatin, isNumber}` with character offsets into the original string, so UIs can highlight.

## 3. Lemmatiser — `lemmatise(token)`

Rule-based, returns ranked candidates. Good enough for coverage and Use-It detection; not a full morphological analyser.

1. Exact lexicon or glossary hit → that form (and its lemma if the glossary has one).
2. Strip clitics and suffixes in order, checking the glossary after each step:
   - object marker «ـو / ـرو» (اینو → این)
   - pronoun clitics «ـم ـت ـش ـمون ـتون ـشون» and written «ـام ـات ـاش ـمان ـتان ـشان»
   - copula «ـه ـم ـی ـیم ـین ـن / ـست / ـام ـای ـایم ـاید ـاند»
   - ezafe «ـِ ـی ـیِ» (after vowel)
   - indefinite «ـی»
   - plurals «ـها ـهای ـا (colloquial: کتابا) ـان ـات ـین»
   - comparative/superlative «ـتر ـترین»
3. Verb analysis via `verbs.analyse(token)`: prefixes «می / نمی / ب / ن / نـ», person endings (spoken and formal), progressive «داشتن + می‌»; maps to a verb ID in `verbs.json` using its past/present/colloquial stems.
4. Fallback: return the token itself with `confidence: 'low'`.

Ambiguity is normal (کردم could be "I did" or "my Kurd"). Callers that need certainty (Use-It detection) escalate low-confidence matches to Claude.

## 4. Verbs — `verbs.json` and `verbs.ts`

Source of truth for the Verb Ladder and the lemmatiser.

```ts
interface VerbEntry {
  id: string;                 // 'raftan'
  inf: string;                // رفتن
  en: string;                 // to go
  past: string;               // رفت
  present: string;            // رو   (formal present stem)
  spokenPresent?: string;     // ر    (می‌رم) — only when it differs
  spokenPast?: string;        // rare (e.g. none)
  compound?: { nonVerbal: string; light: 'کردن' | 'شدن' | 'زدن' | 'دادن' | 'گرفتن' | 'داشتن' | 'خوردن' | 'کشیدن' | 'آوردن' | 'بردن' };
  prefix?: string;            // separable preverbs: بر، در، باز، ور
  irregular?: Partial<Record<FormId, string>>;   // overrides, e.g. imperative of آمدن: بیا
  freqRank?: number;
  tags: string[];             // 'core', 'motion', 'compound', 'modal'
}
```

The conjugation engine (`conjugate(verbId, form)`) builds spoken and formal forms for:

| FormId | Spoken example (رفتن) | Formal |
|---|---|---|
| `present` | می‌رم، می‌ری، می‌ره، می‌ریم، می‌رین، می‌رن | می‌روم … می‌روند |
| `past` | رفتم، رفتی، رفت، رفتیم، رفتین، رفتن | رفتم … رفتند |
| `pastProg` | داشتم می‌رفتم | داشتم می‌رفتم |
| `presProg` | دارم می‌رم | دارم می‌روم |
| `imperfect` | می‌رفتم | می‌رفتم |
| `presPerfect` | رفته‌م، رفتی، رفته، رفتیم، رفتین، رفتن | رفته‌ام … رفته‌اند |
| `pastPerfect` | رفته بودم | رفته بودم |
| `subjunctive` | برم، بری، بره … | بروم … |
| `imperative` | برو، برین | برو، بروید |
| `negative.*` | نمی‌رم، نرفتم، نرم … | |
| `future` | (spoken uses present) | خواهم رفت |

Spoken person endings: م، ی، ه (3sg present) / ∅ (3sg past), یم، ین، ن. The 3sg present ‑د → ‑ه rule and «ان → ون» stem rule (می‌دانم → می‌دونم، می‌توانم → می‌تونم) are applied by the engine, with exceptions in `irregular`.

Seed list: the ~105 conjugated verbs already present in Persian 1000's `glossary.json` (from the Sentence Vault knowledge base), extended to the 150 most frequent verbs by OpenSubtitles rank. `scripts/build-verbs.ts` drafts entries with Claude (batch, Claude Code), then **every entry is checked by the learner's friend** before it's marked `reviewed: true`. The engine's output for all reviewed verbs is snapshot-tested.

## 5. Register rules — `register.ts`

The spoken ↔ formal rules engine. Used by Register Switcher, Daftar (formal rewrite check), Graded Reader (two versions), News Simplifier (read aloud in Tehrani), Popup Reader.

Each rule: `{id, direction, pattern (on tokens), replacement, example, explanation}`. Starter set (≈ 40 rules; these ten explain most differences):

| id | Spoken | Formal | Rule |
|---|---|---|---|
| `stem.short` | می‌رم، می‌گم، می‌شه | می‌روم، می‌گویم، می‌شود | Verb stems shorten in speech |
| `an.un` | نمی‌دونم، خونه، نون | نمی‌دانم، خانه، نان | «ان» → «ون» (in many common words; lexical list, not blanket) |
| `ra.ro` | اینو، کتابو، اونو | این را، کتاب را، آن را | «را» → «رو» / «ـو» |
| `d.e` | می‌گه، می‌ره | می‌گوید، می‌رود | 3sg «ـد» → «ـه» |
| `pron.suffix` | باهاش، بهش، ازش | با او، به او، از او | Clitic pronouns replace free pronouns |
| `yek.ye` | یه کم، یه روز | یک کم، یک روز | «یک» → «یه» |
| `in.un` | اون، اونجا | آن، آنجا | «آن» → «اون» |
| `ast.e` | خوبه، کجاست | خوب است، کجا است | copula «است» → «ـه» |
| `endings.in` | می‌رین، رفتین | می‌روید، رفتید | 2pl «ید» → «ین»; 3pl «ند» → «ن» |
| `prep.tu` | توی خونه، تو ماشین | در خانه، در ماشین | «در» → «تو/توی» |
| `be.drop` | رفتم خونه | به خانه رفتم | Directional «به» dropped and goal after verb |
| `vocab` | آره، الان، خیلی خب | بله، اکنون/الان، بسیار خوب | Lexical swaps (list) |

Engine output marks each change with its rule id so the UI can explain it. Anything the rules can't handle (word order, vocabulary register, idioms) is passed to Claude with the rule-engine draft as a starting point (see Register Switcher).

## 6. Finglish — `finglish.ts`

Follows Persian 1000's `tr` style: `aa` for long ā (آ/ا), `a` for short a, `e`, `o`, `oo` for ū, `i` for ī, `kh`, `gh` (ق/غ), `sh`, `ch`, `zh`, apostrophe for ع/ء only when audible, ezafe as `-e` / `-ye`. Example: `nemidoonam chi kaar konam`.

Finglish can't be derived reliably from script (short vowels aren't written), so:
- p1000 cards carry `tr` already.
- New cards get `tr` from the same Claude call that creates them (every card-creating schema has a `tr` field).
- Popup Reader asks Haiku for vowels of an unknown word in context and caches the answer in `lexicon`.

## 7. Error taxonomy — `taxonomy.ts`

One fixed list, used by every analysing prompt and by the Error Dashboard. Claude must choose from these IDs (zod enum). Add types only with a migration note.

| Type | Example (wrong → right) | Notes |
|---|---|---|
| `verb.ending` | من می‌ره → من می‌رم | person/number ending |
| `verb.tense` | دیروز می‌رم → دیروز رفتم | |
| `verb.stem` | می‌رفتم used for present / رفت vs رو confusion | |
| `verb.subjunctive` | باید می‌رم → باید برم | missing «ب»/subjunctive after باید، می‌خوام، شاید، که |
| `verb.compound` | عکس کردم → عکس گرفتم | wrong light verb |
| `verb.negation` | نه می‌رم → نمی‌رم | |
| `verb.progressive` | missing داشتم/دارم | |
| `ezafe.missing` / `ezafe.extra` | کتاب من → کتابِ من (spoken: کتابم) | ezafe is mostly unwritten; judged from audio or Finglish |
| `object.ra` | کتاب خوندم (specific) → کتابو خوندم | missing or extra «رو/ـو» |
| `pronoun.clitic` | با او → باهاش (spoken) | clitic misuse or avoidance |
| `word.order` | verb not final, adjective before noun | |
| `preposition` | به خونه هستم → خونه‌م / توی خونه‌م | |
| `number.classifier` | دو کتاب → دو تا کتاب (spoken) | |
| `plural.after-number` | دو تا کتاب‌ها → دو تا کتاب | |
| `register.bookish` | می‌خواهم in casual speech | formal form where spoken is natural (heritage/Arabic-reader habit) |
| `register.too-casual` | slang in a formal piece | Daftar formal mode only |
| `lexical.wrong-word` | | |
| `lexical.false-friend` | Arabic meaning used for a Persian loanword | |
| `lexical.english-fallback` | «I mean» mid-sentence | counted separately in metrics too |
| `lexical.calque` | English idiom translated literally | |
| `pragmatics.taarof` | missing/odd politeness formula | |
| `connector` | missing یعنی، ولی، چون، بعدش | flow, not grammar |
| `orthography.zwnj` | میرم → می‌رم | writing only |
| `orthography.letters` | Arabic ي/ك | writing only (usually auto-fixed) |
| `orthography.homophone` | زکر → ذکر (ز/ذ/ض/ظ, س/ص/ث, ت/ط, ه/ح, ق/غ, ا/ع) | writing only |
| `pronunciation.q-gh` / `.long-a` / `.stress` / `.vowel` / `.v-w` | | audio only, low confidence; Shadow Coach and friend flags |

Severity: 1 = native would understand instantly, 2 = noticeable, 3 = meaning lost or changed.

## 8. The Persian pack prompt — `core/claude/persian-pack.md`

A single, stable, cached system block shared by every Claude call (3–5k tokens). Contents, in this order:

1. **Learner profile:** heritage speaker, UK-based, reads script fluently via Arabic, understands more than produces (≈ A2 speaking, B1 listening), target Tehrani colloquial for speech, formal for reading/writing from month 4.
2. **Register policy:** default spoken Tehrani as written in chats (Persian 1000 BRIEF rules 1–2 verbatim). Never correct spoken into formal unless asked.
3. **Orthography rules:** ی/ک, ZWNJ rules, Persian punctuation, no harakat except to disambiguate.
4. **The register rule table** (§5).
5. **Error taxonomy** (§7) with one example each, and severity definitions.
6. **Arabic interference notes:** shared words pronounced differently (و = v; ذ ز ض ظ = z; ث س ص = s; ق = غ), false friends, no gender, no dual.
7. **Feedback style:** prefer recasts and short explanations (≤ 25 words, English); never more than 3 "focus" points per output; praise one thing done well; respect `weeklyFocus` types when given.
8. **Output conventions:** Finglish style (§6), card format (fa/en/formal/tr/note), notes ≤ 15 words.

The pack is versioned (`PACK_VERSION`); bumping it invalidates the prompt cache once.
