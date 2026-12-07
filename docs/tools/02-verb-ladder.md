# 02 · Verb Ladder

| | |
|---|---|
| Habit | 2 Memorise (5 minutes of verb drills after reviews) |
| Phase | 1 (Dec, week 3) |
| Route | `/study/verbs` |
| Effort | 1 weekend |
| Depends on | `verbs.json` + conjugation engine (persian.md §4), TTS, FSRS, optional Web Speech recognition |

## Purpose

Heritage speakers know «می‌رم» but not «رفته بودم» or «برم». Verb endings are the weakest area. The Verb Ladder drills each verb **across persons and tenses in spoken Tehrani forms**, fast and out loud, until the right form comes out in under a second. It's the "learn verbs as systems, not words" advice made into a 5-minute drill.

## User flow

1. **Pick a drill** (or tap "Today's ladder", which picks for you):
   - **Ladder**: one verb, climb through forms: present → past → subjunctive → present progressive → present perfect → past progressive → past perfect → imperative → negatives. Each rung = 6 persons.
   - **Mixed**: random verb × form × person from the learner's active set, weighted to weak cells.
   - **Contrast**: pairs that heritage speakers confuse (می‌رم / برم; رفتم / رفته‌م; می‌رفتم / داشتم می‌رفتم), cued by English sentences with context ("I want to ___ (go)").
   - **Error replay**: verb errors from the error log (`verb.*` types) as drills.
2. **Cue** appears: by default an English mini-sentence with the subject and time cue ("we / yesterday / go" → «رفتیم»), or a grid cell ("ما · گذشته · رفتن"). Setting: cue style English sentence / grid / Persian prompt («فردا؟»).
3. Learner **says it aloud**. Two grading modes:
   - **Self-graded** (default, offline): tap to reveal → hear the form (TTS) → tap ✓ / ✗. Answer time = cue shown → reveal tap.
   - **Speech-checked** (optional): Web Speech API `fa-IR` (where the browser supports it) or a short-utterance transcriber; compares `fa.key` of the recognised text with the expected form and its accepted variants. Shows what was heard. Falls back to self-grade if recognition is unavailable or unsure.
4. Feedback: correct form, formal form underneath (small), and a one-line rule when wrong ("subjunctive after می‌خوام: ب + present stem").
5. **Speed target**: answers over 2 s count as "slow" even if right; a drill ends with "12/15 right, median 1.4 s; slow on subjunctive".
6. Session ends after 5 minutes or 30 items. Weak cells get scheduled.

## Data

- `public/data/verbs.json` (generated + friend-reviewed; persian.md §4).
- Each **verb × form × person** cell is an FSRS item stored as a `cards` row with `kind: 'verb-form'`, `id: 'v:<verbId>:<form>:<person>'`, created lazily the first time it's drilled. They're excluded from the main review queue (Verb Ladder has its own queue).
- `reviews` rows with `tool: 'verb-ladder'` and `elapsedMs`.
- Active verb set: starts with the 30 most frequent verbs; a verb unlocks the next rung when the current rung has ≥ 80% correct and median < 1.5 s across persons.

## Logic

- Conjugation comes from the engine, not Claude, so drills work offline and are consistent. Accepted variants per cell (e.g. «می‌خوام» / «میخوام», «رفته‌م» / «رفتم» for spoken present perfect, where ambiguity is real) are listed in `verbs.json` `variants`.
- Scheduler for drills: FSRS per cell, but a session mixes due cells (60%), weak cells (25%, lowest accuracy × slowest), and new cells (15%).
- English cues: built from templates per form (`"{subj} {timeCue} {verb_en_past}"`), with natural time cues per tense («دیروز» / yesterday, «الان» / right now, «تا حالا» / ever, «وقتی رسیدم» / when I arrived).
- Error replay: `errors` with `type` in `verb.*` → the engine finds the verb and form of `right`, creates or boosts that cell.
- Audio: each cell's form is rendered via TTS on first use and cached; the "Ladder" mode pre-renders the whole rung.

## Claude prompts

None at runtime. `scripts/build-verbs.ts` (run as a Claude Code task, not in the browser) drafts `verbs.json` entries:

```
For each Persian infinitive given, return: English meaning; past stem; formal present stem; spoken Tehrani present stem if different; whether it is compound (non-verbal part + light verb); separable preverb; any irregular spoken forms (imperative, subjunctive, 3sg present); 2 common colloquial example sentences using it. Spoken forms as Tehranis write them in chats, Persian ی/ک, ZWNJ after می/نمی.
```

The output is validated by the engine (re-conjugate and compare with Claude's examples) and every entry is checked by the friend (`reviewed: true`) before the verb appears in drills.

## Metric it moves

`verbs.medianMs` and `verbs.accuracy` per tense, weekly. Target: median < 1 s and ≥ 90% on present, past, subjunctive and progressive by end of Phase 2.

## Edge cases

- Ambiguous spoken forms (رفتن = "they went" and the infinitive) → cue always includes person and time, so the expected form is unique.
- Verbs whose spoken form differs by speaker (میام / می‌آم) → both accepted.
- Speech recognition returns formal spelling → compare via a spoken↔formal map from the engine, accept either and show the spoken form.

## Acceptance criteria

1. Engine snapshot tests pass for all reviewed verbs across all forms and persons (spoken and formal).
2. Drills run fully offline after first load (self-graded), with TTS from cache.
3. A 5-minute session never repeats the same cell more than twice unless it was answered wrong.
4. Answer time is measured from cue display to reveal (self-grade) or to speech end (speech-checked) and stored in `reviews.elapsedMs`.
5. Verb errors logged by Debrief/Daftar appear as Error-replay drills the next day.
6. The rung-unlock rule (≥ 80% and median < 1.5 s) is enforced and visible ("2 more fast correct answers to unlock subjunctive").
7. `verbs.medianMs` and `verbs.accuracy` per tense are charted on the Verb Ladder home.

## Deviations (7 Dec 2026)

- `verbs.json` is bundled with the tool (`src/core/fa/verbs.json`) instead of fetched from `public/data/`, so drills work offline with no extra request; the tool's code loads on first visit, so it doesn't slow start-up.
- Unreviewed verbs are shown, with a note, instead of hidden until the friend's check. Hiding them would leave the tool empty for weeks.
- Grading: wrong → Again, right but over 2 s → Hard, right and fast → Good. Easy isn't used.
- Cue styles: English sentence and grid. The Persian-prompt style («فردا؟») comes later.
- Audio: the device's Persian voice (Web Speech) until Azure TTS with cache (P1-07). Where a device has no Persian voice, answers are silent.
- Error replay picks up errors at once, not only the next day.

## Coach (added 7 Dec 2026)

A back-and-forth coach inside Verbs (`#/tool/verb-ladder/coach`), built from the learner's own coach prompt (kept as written in `coach-prompts.ts`).

- **Start:** a quick mixed drill, one of the eight core verbs (رسیدن، گرفتن، اومدن، تونستن، پیدا کردن، نشون دادن، استراحت کردن، پرسیدن), or one of nine patterns (past, present, negatives, subjunctive, subjunctive triggers, can + subjunctive, compounds, object ـش, spoken vs written). Where the engine can ask the first question, it does, so a session starts with no wait.
- **One question at a time**, rotating seven exercise types (conjugate, fill the blank, English → Persian, Persian → English, spot the mistake, switch the person, change it). Answers typed in Persian or Finglish, or said (browser speech recognition, fa-IR). Enter checks; *Don't know* shows the answer.
- **Feedback:** right → a few words and one related example; wrong → the right form (spoken, Finglish, English, written form), the one rule, and the parts (ب + رس + یم = برسیم). An answer that matches an accepted one is marked right on the device at once.
- **Adapting:** the app tracks streaks and tells Claude: 3 right in a row on a pattern → harder; 2 wrong in a row → easier with a hint; every 10 questions → a summary. Misses from this session and the last 14 days (Coach and Ladder) are sent as weak spots.
- **Grounding:** for single-form questions the engine's forms are accepted too, and lead if Claude's answer isn't one the engine knows.
- **Where mistakes go:** each answer with a known verb cell reviews that cell's FSRS card (wrong → Again, right → Good) with `tool: 'verb-coach'`, so it is due again soon in Mixed and Today's ladder; Coach reviews don't count toward the Ladder's speed rungs. Wrong production answers add an `errors` row (source `verb-coach`), which Error replay picks up. Metric: `verbs.coachAccuracy` per session; 15+ answers tick habit 2.
- **Model:** a new `coach` route, Claude Haiku 5.5 at low effort (D-32), with the Persian pack and the coach prompt cached. Roughly $0.002 a question.
- **Deviation:** Finglish shows by default in the Coach (the learner's prompt asks for it on every line); it has its own toggle.
- Added verbs: پیدا کردن، نشان دادن (spoken نشون دادن, via a new `compound.spokenNonVerbal`) and استراحت کردن.

## Later

- Compound-verb mode: pick the right light verb (عکس گرفتن، زنگ زدن، تصمیم گرفتن).
- Clitic ladder: objects as clitics (دیدمش، بهش گفتم، ازش پرسیدم).
