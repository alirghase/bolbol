# 20 · Monthly test (Sara as examiner)

**Route:** `#/tool/exam` · **Slug:** `exam` · **Tab:** Progress · **Decision:** D-46

The plan's gate on the 9th of each month, run by Claude instead of a human examiner. The learner takes
the placement exam's six speaking tasks (A1 to C1) and one writing task on prompts they haven't seen,
and Sara marks each answer on the exam's five criteria (Task achievement, Range, Accuracy, Coherence
and fluency, Register and form), 0 to 5 each. Pass = average ≥ 4.

## What it does

- **Prompt bank** (`tasks.ts`): 7 hand-written prompts per task, one per month from the December 2026
  baseline (index 0) to the 9 June 2027 re-sit (index 6), so a month's prompt is unseen until that month.
- **Timers:** the exam's own prep and talk times (s1 0/120 s, s2 30/60, s3 60/120, s4 20/90, s5 60/150,
  s6 60/120; writing 15 min). Talking stops itself at the limit.
- **Capture, never a dead end:** a transcriber if one works (the free Mac bridge first), else the
  browser's live captions, else typing in the same time. The text is editable to fix mishearings only;
  the learner's own mistakes are kept and marked (CLAUDE.md, Persian rule 6). Names are redacted first.
- **Double marking:** two independent `correct`-route marks in parallel; if any criterion differs by more
  than 1, a third mark; the result is the median per criterion (`combineMarks()`).
- **Practice one task:** a fresh sibling prompt (`generate` route), marked the same way, so test prompts stay unseen.
- **Targets** per month from the plan (`target()`); December has none (baseline).
- **Drift check:** re-marks the first full test; `exam.drift` = average change per task. Over 0.5 voids the month's comparison.
- **Disputes:** the learner can flag a mark; more than 15% flagged voids the test.

## Data

Sessions with `tool: 'exam'` (never `'sara'`: Sara's scanners assume their own state). Metrics
`exam.<task>` and `exam.speaking` tagged `{kind, month}`, `exam.drift`. Errors to `errors` with
`source.tool = 'exam'` and `source.note = <task>`, from the first examiner only (no duplicates).
`exam` is in `ESSENTIAL`: the gate runs even when the month's budget is tight. Cost ≈ US$0.04 per mark,
so a full test ≈ $0.60–1.00.

## Acceptance criteria

1. Every task has 7 distinct prompts with the exam's shape (4 questions, 3 offers, 1 follow-up, 1 claim); no Arabic ي/ك. *(unit)*
2. Months map to prompts: Dec 2026 → 0, 9 Jan 2027 → 1 … 9 Jun → 6. *(unit)*
3. Each answer gets 2 marks, and a 3rd only when a criterion differs by > 1; median per criterion. *(unit)*
4. A full test writes `exam.<task>`, `exam.speaking` and errors with source `exam`; a skipped task scores 0 with no call. *(unit)*
5. A failed call keeps every finished mark; Retry carries on. *(unit)*
6. Drift check records `exam.drift` and adds no scores or errors; > 15% disputed voids the test. *(unit)*
7. With a Claude key only, a typed writing and speaking practice reach a marked result on a phone. *(e2e, fresh-phone)*
8. Sara is a trustworthy examiner: on 10 synthetic anchors, within 0.5 on ≥ 8, strong beats weak, colloquial speech not marked down. *(eval, `pnpm eval exam`, ~US$1, run with the learner's OK)*
