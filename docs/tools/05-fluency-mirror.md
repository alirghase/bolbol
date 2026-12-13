# 05 · Fluency Mirror

| | |
|---|---|
| Habit | 4 Speak (solo: 4-3-2 monologue, Saturday 2-minute benchmark, monthly self-test) |
| Phase | 2 (January) — the top build in the plan |
| Route | `/speak/mirror` |
| Effort | 1–2 weekends |
| Depends on | recorder, transcriber **with word timestamps**, fluency metrics, `claude.parse` (`correct`), topics.json |

## Purpose

Speed and pauses explain most of how fluent a speaker sounds (78% of human fluency ratings in Bosker et al. 2013). The Mirror records a monologue, measures words per minute, pauses, mean length of run, English words and errors, and has Claude return the **3 biggest fixes**, a natural Tehrani rewrite, and new cards. It charts the weekly benchmark so the learner can see fluency grow.

## Modes

| Mode | What | When |
|---|---|---|
| **Free monologue** | Record on any topic, 1–5 minutes | Commute, walk |
| **4-3-2** | Same story 3 times: 4 min, 3 min, 2 min, with a countdown and a chime at each limit | Daily, 10 minutes |
| **Benchmark** | 2 minutes on a fresh topic drawn from `topics.json`, recorded every Saturday | Weekly |
| **Self-test** | The plan's monthly 30-minute test: 3-minute monologue on a random topic from the fixed list of 20, plus guided steps for the listening part (Clip Miner), role-play rating (entered after the friend session) and reading summary (from Month 4) | First Saturday of each phase change; baseline on 12 Dec 2026 |

## User flow (4-3-2)

1. Pick or draw a topic (Phase 1: daily life; Phase 3: opinions and stories; Phase 4: abstract topics). See the prep line: "Use 2 of today's phrases".
2. Round 1: 4:00 countdown, record. Chime; auto-stop at 0 (or keep going, flagged over-time).
3. 30-second break showing one tip from the previous session's fixes.
4. Rounds 2 and 3 at 3:00 and 2:00.
5. Processing: transcribe each round (words required) → metrics locally → one Claude call with all three rounds.
6. Results: a row of metric tiles per round (wpm, pauses/min, MLR, English/min) showing improvement across rounds (the 4-3-2 effect), then the 3 fixes, the Tehrani rewrite of round 3, cards, and "one thing done well".
7. Chart: the benchmark's metrics over weeks, with the plan's pass marks drawn as lines (60 / 80 / 100 wpm; errors/min 4 → 2).

## Data

- `sessions` (tool `mirror`, `mode`: `free` | `432:1/2/3` | `benchmark` | `self-test`, `topic`), `transcripts`, `metrics` (all `speech.*` from metrics.md, tagged by mode and round), `errors` (channel `speech`), `cards`, `usage`.
- `public/data/topics.json`: `{ monologue: {phase1: [...], phase2: [...], ...}, selfTest: [20 fixed topics], roleplays: [...], weekday: {...} }` with each topic in English and Persian.

## Logic

1. Fluency metrics are computed **locally** from word timestamps (no AI): pauses = gaps ≥ 250 ms between consecutive learner words; MLR; wpm; filled pauses from tokens; English from Latin tokens.
2. Errors come from Claude and feed `speech.errorsPer100` and `speech.errorsPerMin`.
3. Lexical range: distinct verb lemmas and rare-word share via the lemmatiser and frequency list.
4. Self-test topic draw: deterministic per test date (seeded), so a retake on the same day gets the same topic; never repeats the previous test's topic.
5. Pass marks per phase are in `src/tools/mirror/passmarks.ts` (from the plan): Phase 1 no pause over 5 s in 3 minutes; Phase 2 60 wpm and < 4 errors/min; Phase 3 80 wpm; Phase 4 100 wpm and < 2 errors/min.

## Claude prompts (`correct`, effort `high`)

System (tool part):

```
You are a speaking coach for a heritage learner of Tehrani Persian. You get a transcript of a solo monologue (one or more timed rounds of the same story) and the fluency numbers already measured.
Return:
1. The 3 changes that would most improve how fluent and natural the learner sounds next time. Each: what to do, why, and 1–2 examples from the transcript rewritten. Prefer patterns over one-off slips. Consider pauses: if the learner often stalls before verbs or in the same construction, say so.
2. All errors in the learner's speech (taxonomy, severity, start time).
3. A natural spoken Tehrani rewrite of the final round, keeping the learner's content and roughly their length, at a level just above theirs.
4. Up to 6 cards: chunks that would have removed the longest pauses (look at <long_pauses>, which shows the words before and after each pause over 1 s), and fixes for the top patterns.
5. One specific thing that improved between rounds or was done well.
Judge against natural spoken Tehrani, not written Persian.
```

User content: `<rounds>` (each round's cleaned transcript with `[mm:ss]` stamps), `<metrics>`, `<long_pauses>`, `<weekly_focus>`, `<phrases_of_the_day>`.

```ts
z.object({
  fixes: z.array(z.object({ what: z.string(), why: z.string(), examples: z.array(z.object({ said: z.string(), better: z.string() })) })).max(3),
  errors: z.array(ErrorItem),
  rewrite: z.string(),
  cards: z.array(CardDraft).max(6),
  praise: z.string(),
})
```

## Metric it moves

`speech.wpm`, `speech.pausesPerMin`, `speech.mlr` on the Saturday benchmark (headline), plus `speech.errorsPerMin` and `speech.englishPerMin`. Pass marks as above.

## Edge cases

- Transcriber without word timestamps available → record anyway, queue metrics until a words-capable provider is reachable (e.g. bridge at home); Claude fixes can run immediately.
- Learner switches to English for long stretches → metrics computed on Persian speaking time; English minutes reported.
- Background noise creates false words → words with ASR probability < 0.3 excluded from metrics.

## Acceptance criteria

1. Metric functions have unit tests on synthetic word-timestamp fixtures with known answers (wpm, pauses ≥ 250 ms, MLR, max pause, filled pauses).
2. 4-3-2 timer works with the screen locked on Android Chrome and shows a clear warning on iOS (keep screen on).
3. Results screen shows per-round metric tiles and highlights improvement from round 1 to 3.
4. The benchmark chart shows plan pass marks as reference lines and the self-test history with pass/fail per mark.
5. On `evals/mirror` (10 synthetic monologues), the 3 fixes reference real patterns from the transcript (judged by rubric), and the rewrite contains no formal-register verb forms.
6. Self-test topic draw is deterministic per date and never repeats the previous test's topic.

## Deviations (7 Dec 2026)

- Built in Phase 1, as the Speaking mode (D-25). Route `#/tool/mirror`.
- Topics live in `lab/src/tools/mirror/topics.ts` (24 daily topics, the 20 self-test topics), not `public/data/topics.json`: small, typed, and loaded only with the tool.
- 4-3-2 rounds stop themselves at the limit with a chime (no over-time); stopping early is allowed. The 30-second break starts the next round by itself.
- The benchmark "chart" is a list of recent benchmarks and self-tests with the current phase's pass mark; a uPlot line chart comes with the Error Dashboard.
- Self-test: the 3-minute monologue only. The listening, role-play and reading parts come with Clip Miner and the readers.
- Without a transcriber that gives word times (OpenAI), only a rough words-a-minute is shown; Azure and the bridge give pauses.
- No dead ends (12 Dec 2026, D-41): with no transcription key, the browser's own recogniser captions each round live (`captionAll` in `core/speech/browser-stt.ts`) and that text is measured (rough wpm, no pauses). If the browser heard nothing, or the transcriber fails, the learner types what they said and it is measured the same way; a gentle note says how to get accurate scores. Today's Daily Three opens `#/tool/mirror/free`.
- Screen lock: a wake lock keeps the screen on where the browser allows it; iPhone shows a warning.

## Story ladder: the Daily Three (13 Dec 2026)

The learner could build a sentence but free talk fell apart ("I'm just going and I don't know what I'm saying"). Today's Daily Three now opens `#/tool/mirror/story`:

- **Ladder (mode `story`):** one story in 4 steps on one screen each: 1 sentence (up to 20 s), 3 sentences (45 s), 6 sentences (90 s), then the free telling (up to 3 min). No auto-break between steps: each step is new work. Every step shows the 4-part frame (when and where → what happened → the problem or feeling → how it ended) with the linking words for each part.
- **Feedback:** one Opus call (`STORY_SYSTEM` = the Mirror prompt plus story coaching) returns the same `MirrorOut`: the rewrite is the final telling told the Tehrani way in four parts with simple linking words, and 2–3 fixes, at least one about holding the story together. Results show the natural version first.
- **Retell (mode `retell`):** after saving, "Tell it again now" starts one 3-minute telling of the same story with last time's fixes on screen and the natural version behind a fold. A second Opus call compares it with the first telling (`<first_telling>`), and the results show words, linking words and wpm against the first telling.
- **Measured on the phone, no key:** words and linking words per step (`core/fa/connectors.ts`, `countConnectors`). With no transcription key the browser listens, or the learner types each step, as before.
- **Score:** only the free telling's `speech.*` metrics are saved (ladder steps are too short to be a fair pace sample and would set off pace milestones). Daily Three's score = that telling's wpm, errors a minute and English words.
- **Cost:** two Opus analyses a day (~$0.09 each at 9k in / 2.5k out), about $5 a month, inside the plan's "Daily Three double-analysed" line.
- **Eval:** `evals/mirror/story.eval.ts` (4 synthetic ladders with planted problems + 1 retell). First run 13 Dec: 5/5, US$0.47; see `evals/mirror/RESULTS.md`.
