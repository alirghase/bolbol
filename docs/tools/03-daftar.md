# 03 · Daftar (journal corrector) · دفتر

| | |
|---|---|
| Habit | 7 Write (3–6 sentence journal before bed) |
| Phase | 1 (Dec, week 4) |
| Route | `/write/daftar` |
| Effort | 1 weekend (with Use-It Tracker) |
| Depends on | `fa.repair` (Virastar), `claude.parse` (`correct`), Register Switcher rules, cards, errors, Use-It detection |

## Purpose

Written corrective feedback works (d = 0.47 immediately, 0.75 later), especially when focused on 1–3 error types. Daftar takes a short journal entry, fixes the mechanical errors automatically, has Claude correct the rest, gives a colloquial and a formal rewrite, and makes a card from every error. Then the learner rewrites the corrected version **from memory**, which is where it sticks.

## User flow

1. **Write**: a text box (RTL, Persian keyboard reminder on first use) with today's prompt above it (rotates: "What did you do today?", "Tell me about someone you saw", the weekday theme from the plan, or "use today's 3 phrases"). Today's 3 phrases are shown as chips; tapping inserts nothing (the learner must type them) but highlights when used. Target length shown: 3 sentences (Month 1), 6–8 (Months 2–3); "formal piece" mode (Months 4–6): 150–200 words, choose a type (email, opinion, summary of a Majid video).
2. **Register**: toggle *Spoken* (default) or *Formal*. Spoken entries are judged against chat-style Tehrani; formal ones against written Persian.
3. **Check**: shows a cost badge, then:
   - **Mechanical fixes** (instant, local): Virastar changes (ZWNJ, ی/ک, punctuation, spacing), shown as a small diff with a count. Not counted as errors.
   - **Corrections** (Claude): the corrected text with a word diff against the learner's (after mechanical fixes); tap any change to see its error type and explanation.
   - **Top 3** points for this entry, respecting this week's focus types.
   - **Rewrites**: natural spoken Tehrani version and formal written version of the whole entry; changes from the corrected text are highlighted, with Register Switcher rule IDs where they apply.
   - **One thing you did well.**
   - **Proposed cards** (one per error, plus up to 2 "better way to say it" phrases), in `<CardReview>`.
4. **Rewrite from memory**: the corrected text is hidden; the learner retypes the entry. Diff against the corrected version; `write.recallScore` shown. Optional, but it's the step the plan asks for.
5. **Done**: errors logged, cards added, phrases of the day detected, habit 7 ticked. History shows past entries with their error counts.

Voice entry (optional): hold to dictate a journal entry with the transcriber; the transcript is treated as **speech** (spoken register, `channel: 'speech'`) and orthography errors are not counted.

## Data

- Writes: `sessions` (tool `daftar`, `input` = original text, `analysis` = parsed output), `errors` (channel `writing`), `cards`, `metrics`, `usage`.
- Reads: `settings.weeklyFocus`, `usage` (today's phrases), `cards` (dedupe), `errors` (recurring errors: if the same `type` + `right` appeared in the last 14 days, mark it "again" in the UI).

## Logic

1. `fa.normalise` → `fa.repair` (Virastar) → record mechanical diff.
2. Claude `correct` (Opus, effort `high`) with the repaired text.
3. Post-process: normalise output; verify that `corrected` differs from input only where `errors` say it does (diff spans must map to error items; unmapped spans become `lexical.wrong-word` with "unexplained change" flag, and the eval counts them).
4. Error counting: `write.errorsPer100` = errors (severity ≥ 1, excluding orthography.letters/zwnj which Virastar handled) ÷ words × 100.
5. Cards: `kind: 'fix'` for each error with the corrected sentence as `context`; dedupe against open fix cards with the same `right`.
6. Use-It detection on the corrected text **and** the original (a phrase used with a small error still counts as used, flagged).
7. Correct uses: for each open fix card whose `right` appears correctly in the original text, increment `correctUsesSince`.

## Claude prompts

System (tool part):

```
You correct short journal entries by a heritage learner of Persian.
Register: <register> (spoken = natural Tehrani as written in chats; formal = standard written Persian).

Return:
1. corrected: the entry with the smallest changes that make it correct and natural in that register. Keep the learner's meaning, sentence order and voice. Do not "upgrade" vocabulary that is already correct and natural.
2. errors: every change, each with the exact wrong text, the right text, taxonomy type, severity, and an explanation of at most 25 words in English. Spelling/orthography changes count only if they change the word (homophone letters, wrong word), not ZWNJ or ی/ک (already fixed).
3. top3: the three most useful things to learn from this entry, giving priority to the types in <weekly_focus>.
4. spoken: the whole entry as a native Tehrani would naturally say it (may restructure).
5. formal: the whole entry in standard written Persian.
6. praise: one specific thing done well.
7. cards: one fix card per error worth learning (skip trivial typos), plus up to 2 phrase cards for natural expressions the learner could have used.
```

Schema:

```ts
z.object({
  corrected: z.string(),
  errors: z.array(ErrorItem),
  top3: z.array(z.object({ point: z.string(), type: z.enum(ERROR_TYPES) })).max(3),
  spoken: z.string(), formal: z.string(),
  praise: z.string(),
  cards: z.array(CardDraft).max(12),
})
```

## Metric it moves

`write.errorsPer100` per entry and its weekly median (target < 3 by June), plus `write.mechanicalPer100`, `write.wordsPerWeek`, `write.recallScore`.

## Edge cases

- Finglish input (Latin script) → detect (> 50% Latin letters), refuse politely: "Write in Persian script; it's the point of this habit" with a link to keyboard setup.
- Entry in English → same.
- Very long entry (> 400 words) → warn about cost; split into paragraphs for the UI but send in one call.
- Learner disagrees with a correction → "I think this was right" button stores feedback on the error (`disputed: true`), excluded from the metric, reviewed by the friend on Sunday.

## Deviations (7 Dec 2026)

- Mechanical fixes use Bolbol's own `fa.repair` (D-14), not Virastar.
- Rewrite from memory is scored after mechanical fixes on both sides, so a missing half-space doesn't cost points.
- Unexplained changes are shown as `lexical.wrong-word` items marked "changed without an explanation" and left out of `write.errorsPer100` (they're stored as disputed until reviewed).
- Not yet built: phrases-of-the-day chips (come with Use-It), voice entry, the formal-piece mode for months 4–6, the 400-word cost warning.
- `write.wordsPerWeek` is computed from the `write.words` metric per entry.

## Acceptance criteria

1. Mechanical fixes are applied locally, shown separately, and not counted as errors.
2. On `evals/daftar` (20 synthetic entries with planted errors in both registers), ≥ 90% of planted errors are found with the right type family; correct colloquial forms are never changed to formal in spoken mode (0 tolerance on 30 planted correct colloquialisms).
3. Every visible change in the corrected-text diff is explained by an error item (unexplained changes ≤ 2% on evals).
4. Rewrite-from-memory diff and `write.recallScore` work with RTL text and ZWNJ (unit tests).
5. Errors and cards are written with `source.tool = 'daftar'`; recurring errors are flagged "again".
6. Phrases of the day used in the entry are detected and marked on the Use-It card.
7. Typical 8-sentence entry returns results in < 15 s.
