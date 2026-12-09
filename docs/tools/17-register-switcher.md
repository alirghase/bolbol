# 17 · Register Switcher

| | |
|---|---|
| Habit | 7 Write (register flip 3× a week from Month 2) and 8 Read (read formal, say it Tehrani) |
| Phase | Rules engine in Phase 1 (core, used by Daftar); the tool UI in Phase 5 |
| Route | `/tools/register` (also embedded in Daftar, Graded Reader, News, Popup Reader) |
| Effort | Engine: 1 evening + tests. UI + Claude pass: ½ weekend |
| Depends on | `core/fa/register.ts` (persian.md §5), tokeniser, `claude.parse` (`correct`) |

## Purpose

Spoken Tehrani and written Persian differ enough to be learned as two registers of one language, and about 8–10 rules explain most of the difference. Register Switcher converts chat text to formal (or formal to spoken) and **explains every change**. A rules engine handles the common patterns instantly and offline; Claude handles the rest (word order, vocabulary register, idioms) and explains why.

## User flow

1. Paste or type text; choose direction: **Spoken → Formal** or **Formal → Spoken**. (Auto-detect suggests a direction from a register score: count of rule matches each way.)
2. **Instant result** from the rules engine: output text with each change underlined; tap → rule card (id, rule in one line, example pair). Changes coloured by rule family (verb, pronoun, را/رو, vocabulary, preposition).
3. **Polish with Claude** (optional, cost badge): sends the original and the rule-engine draft; returns the final text and explanations for changes the rules didn't make.
4. **Practice**: "Flip it yourself" — the learner sees the source, writes the other register, then compares with the result (diff + rule hits they missed). Errors logged as `register.*` with channel `writing`.
5. Save any pair as a card (front = spoken, back = formal; or reverse).

## Rules engine

- Token-level rules with context guards (e.g. «ـه» → «است» only when it's a copula, not the noun ending ـه: needs lemma check against the glossary; uncertain cases are left for Claude rather than guessed).
- Lexical lists: `an.un` word list (نون/نان، خونه/خانه، می‌دونم/می‌دانم, but not every «ان»), vocabulary swaps (آره/بله, الان/اکنون, خیلی/بسیار in formal writing), colloquial clitics.
- Verbs via the conjugation engine: analyse the spoken form (verb ID, form, person) → generate the formal form, and vice versa. This is the most reliable rule family.
- Every rule has ≥ 3 golden tests both directions; a fixture corpus of 100 sentence pairs (friend-checked) measures the engine's exact-match rate.

## Claude prompt (`correct`, effort `medium`)

```
Convert the text to <target_register> Persian. <draft> is a rule-based draft that is usually right for verbs, pronouns, را/رو and common words; keep its correct changes.
Fix what the draft missed: word order, vocabulary that sounds wrong in this register, idioms, and anything the rules got wrong. For each change you make beyond the draft, give the original span, the new span and a short English explanation (≤ 20 words).
```

```ts
z.object({ text: z.string(), changes: z.array(z.object({ from: z.string(), to: z.string(), why: z.string() })) })
```

## Data

`sessions` (tool `register`), `errors` (register practice), `cards` (pairs), `metrics` (`register.engineCoverage`: share of changes made by rules vs Claude, for engine improvement).

## Metric it moves

`register.bookish` errors in Debrief/Mirror (fewer formal forms in speech) and `register.*` errors in Daftar's formal mode.

## Acceptance criteria

1. Rules engine exact-match ≥ 70% on the 100-pair corpus in both directions at launch, with every rule unit-tested.
2. Each change in the output maps to a rule id or a Claude explanation; none unexplained.
3. Works offline (rules only) with the Claude button disabled and a note.
4. Engine is exported from `core/fa` and used by Daftar's formal rewrite check and Graded Reader's version alignment.

## Deviations (7 Dec build)

- The corpus is 60 synthetic pairs (`core/fa/register-corpus.ts`), not 100 friend-checked ones. Exact match: 87% spoken→written, 90% written→spoken. The pairs double as the practice set. The learner accepted them on 9 Dec without the friend's check; 40 more pairs still to write.
- Known gaps the rules leave for Claude on purpose: «تو» as "in" (vs "you"), «اون» as "that" vs "he" in some positions, spoken word order (رفتم خونه → به خانه رفتم), and «رفتن» as "they went" vs the infinitive unless a plural subject comes first.
- The polish schema also returns an English translation, so a saved pair has its meaning.
- The `correct` route runs at effort `high` (the route's default), not `medium`.
- Practice checks against the target or the engine's own output; missed rules are logged as `register.too-casual` (to written) or `register.bookish` (to spoken). Habit 7 ticks after 3 flips.
- Daftar's formal-rewrite check and auto-detection inside Daftar are not wired yet.
- `evals/register`: 16 property fixtures plus every corpus pair the engine alone misses (pass = the reference or one word from it), run with `ANTHROPIC_API_KEY=… pnpm eval register`. Spend approved on 9 Dec; results go to `lab/evals/register/RESULTS.md`. Not run yet: the cloud session that built it has no Anthropic key.
