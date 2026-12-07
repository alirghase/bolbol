# 15 · Graded Listening

| | |
|---|---|
| Habit | 6 Listen (comprehensible input between Majid's lessons and native podcasts) |
| Phase | 5 (April–May) |
| Route | `/listen/graded` |
| Effort | 1 weekend (reuses Graded Reader generation and Clip Miner drills) |
| Depends on | Graded Reader generator, Azure TTS (two voices, SSML), Clip Miner drill UI, Coverage Meter |

## Purpose

Claude writes short **Tehrani dialogues** from the learner's known words plus a few new ones, voiced by Azure's Persian neural voices (Dilara and Farid). This fills the gap between Majid's lessons and fast native audio, with transcripts, at exactly the learner's level. Azure's free tier (0.5 M characters/month) covers pre-rendering and caching.

## User flow

1. **Library**: dialogues by theme and level, each with duration, coverage now, status. Shared batch library + personal on-demand ones.
2. **New dialogue**: theme (role-play situations from `topics.json`, weekday themes, "two friends talk about a film/football/work/news"), length (1 / 2 / 4 minutes), new-word budget, speed (0.9× / 1.0× / 1.1×).
3. **Listen first** (no text), then answer 3 gist questions (tap answers; in Persian).
4. **Drill**: opens in the Clip Miner drill (segments = turns), with type-what-you-hear and miss tagging.
5. **Shadow** any turn (opens Shadow Coach with the TTS line).
6. **Passive pack**: "make me 20 minutes" stitches finished dialogues into a playlist for the commute (Media Session API controls; works with the screen off).

## Generation

- Same generator and validator as Graded Reader with a dialogue format: 2 speakers (A = Dilara, B = Farid; names chosen from a list), spoken register only, natural features: fillers (خب، یعنی، آره دیگه), interruptions, reactions, taarof where it fits, contractions written as said.
- Validation: coverage ≥ 95% on the learner's lexicon (personal) or the level profile (shared library).
- **Rendering**: one SSML document per dialogue with `<voice>` per turn and `<break time="300ms"/>` between turns; rendered once, cached in `ttsCache` (personal) or as files in `public/data/graded/audio/` (shared library; rendered by the batch job with the owner's Azure key, committed as Opus files; check size budget).
- Word timings for drills come from Azure's word boundary events when rendering through the Speech SDK; otherwise from a transcription pass on the rendered audio.

```
Write a natural Tehrani dialogue between two people for a heritage learner's listening practice.
Theme: <theme>. About <n> seconds when spoken (~ 2.3 words per second). Use only <allowed_words> plus function words, and each of <targets> at least twice.
Make it sound like real speech: short turns, reactions, a filler or two, people finishing each other's thoughts, colloquial spelling as said (می‌خوام، اینو، یه). One small surprise or disagreement so it's worth listening to.
Add 3 gist questions in simple spoken Persian with answers, and an English line-by-line translation.
```

```ts
z.object({ title: z.string(), speakers: z.tuple([z.string(), z.string()]),
  turns: z.array(z.object({ s: z.union([z.literal(0), z.literal(1)]), fa: z.string(), en: z.string() })),
  questions: z.array(z.object({ q: z.string(), options: z.array(z.string()).length(3), answer: z.number() })).length(3),
  targetsUsed: z.array(z.string()) })
```

## Data

`content` (kind `dialogue`, `audio.cacheKey`, turns with timings), `sessions` (tool `listening`), `metrics` (`listen.comprehension`, `listen.wer`, `listen.maxSpeed`), `cards`.

## Metric it moves

`listen.comprehension` (gist questions, first listen) and `listen.maxSpeed`; contributes to `listen.wer` via drills.

## Acceptance criteria

1. Dialogues meet coverage thresholds; audio renders with alternating voices and pauses between turns.
2. Rendering a 2-minute dialogue uses < 3,000 Azure characters and is cached (second play makes no Azure call).
3. Turn segments line up with audio within ±150 ms (word boundary events or alignment pass).
4. Passive playlist plays with the screen locked on iOS and Android with lock-screen controls.
5. Monthly Azure character usage is shown in Settings and stays under the free tier with a warning at 80%.

## As built (7 Dec, D-27)

- Built before Graded Reader, so the generator is its own: the learner's lexicon words marked "seen" (being learned) are the targets, Claude picks the rest of the new-word budget, and coverage is checked on the device with one revision call if it's under 95%.
- Each turn is rendered on its own (one short SSML per turn, cached by voice and text) and the turns are joined on the device with 300 ms between them. Turn times come from the joined samples, so drill segments line up exactly (acceptance 3) without word-boundary events.
- Speed (0.9×/1.0×/1.1×) is playback rate with pitch kept, so one render serves every speed.
- Azure characters are logged per render and the month's total (with the 80% warning) is shown on Graded Listening's home screen; Settings will show it once the key-setup work there lands.
- Shadow Coach isn't built, so there's no "shadow this turn" yet. The shared batch library isn't built; every dialogue is personal and on-demand.
