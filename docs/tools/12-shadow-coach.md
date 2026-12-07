# 12 · Shadow Coach

| | |
|---|---|
| Habit | 4 Speak (shadow a 1-minute clip after the 4-3-2) and pronunciation focus |
| Phase | 4 (March) |
| Route | `/speak/shadow` |
| Effort | 1 weekend |
| Depends on | `<AudioPlayer>` loop, recorder, transcriber (words), token alignment, TTS, Clip Miner segments |

## Purpose

Shadowing improves rhythm, intonation and fluency (44 studies, Whitworth 2024), and more repetitions predict higher listening scores. Shadow Coach loops a short clip, records the learner shadowing it, and shows which words they **skipped, slurred or changed**, and how their timing compares. It also runs the plan's pronunciation focus: 3 sounds or patterns the friend flags most, shadowed daily for 4 weeks.

## Sources

- Clip Miner segments (native audio the learner has, with transcripts).
- Majid lessons: the learner plays the video in Majid Companion and shadows; Shadow Coach records and compares against the line the learner typed (no audio copy).
- TTS lines (any card or Graded Listening line) at 0.8× / 1.0×.
- Pronunciation sets: minimal-pair style lines per focus (ق/غ, long «ا», final-syllable noun stress, rising yes/no intonation, و as /v/), generated once by a batch job and voiced by Azure.

## User flow (the plan's 4 steps)

1. **Listen with text**: play the clip 2–3 times with the transcript visible (Finglish toggle).
2. **Mumble along**: play with text, learner mutters (not recorded).
3. **Shadow aloud**: play without text (or with, early on); learner speaks along ~0.5 s behind. Recorded through headphones (the app warns if no headphones: the clip would bleed into the mic).
4. **Record and compare**: learner records a solo attempt (no clip playing). Results:
   - Transcript of the attempt aligned to the reference: words **matched** (pistachio), **changed** (saffron, with what was said), **skipped** (pomegranate strikethrough), **added**.
   - **Accuracy** = matched ÷ reference words.
   - **Timing**: attempt duration ÷ reference duration; per-word start offsets compared (normalised to the same total length) to show where the learner rushed or stalled; pauses longer than the reference's by > 300 ms flagged.
   - Optional **pitch contour** overlay (Web Audio autocorrelation F0 estimate) for the reference and the attempt, for intonation work on questions.
5. Repeat; the round counter and accuracy trend per clip are shown ("Round 6: 92%, timing 1.08×"). Target 10+ repeats per clip across days.

## Logic

- Alignment: Levenshtein over `fa.key` tokens with substitution allowed when lemmas match (counts as *changed-ending*, a useful signal for verb endings).
- Word timing from the transcriber's word timestamps; DTW not needed at word level.
- F0: autocorrelation on 40 ms frames, voiced frames only, smoothed; shown as two lines with time normalised. No scoring; visual only.
- Pronunciation focus sets: `settings.pronunciationFocus` (3 items, set from friend feedback in Month 1). Each item has a 4-week schedule; daily set = 5 lines per item.
- No Claude call in the core loop. Optional "explain my changes" button sends the reference + attempt to `extract` for a one-paragraph explanation of the most common pattern (e.g. "you drop the ـه in می‌ره").

## Data

`sessions` (tool `shadow`, `analysis.rounds[]`), `metrics` (`shadow.accuracy`, `shadow.timingRatio`, tagged by clip), `errors` (only from the optional explain call, channel `speech`, type `pronunciation.*` or `verb.ending`).

## Metric it moves

`shadow.accuracy` and `shadow.timingRatio` (closer to 1.0) per clip across rounds, and the number of repeats per clip.

## Acceptance criteria

1. Loop A–B playback with speed control and a 1-s pre-roll works on iOS Safari and Android Chrome.
2. Alignment unit tests: skipped, added, changed and changed-ending cases on 20 fixture pairs.
3. Results show per-word colouring and a timing strip; tapping a word plays the reference and the attempt for that word.
4. Headphone warning when output and input are both the built-in device (best-effort via `enumerateDevices`).
5. Pronunciation focus sets rotate daily for 4 weeks and then prompt the learner to pick 3 new items.
