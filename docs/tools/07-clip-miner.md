# 07 · Clip Miner

| | |
|---|---|
| Habit | 6 Listen (15 minutes of micro-listening with transcription) |
| Phase | 2 (January–February) |
| Route | `/listen/clips` |
| Effort | 1 weekend |
| Depends on | transcriber (words), `claude.parse` (`extract`), `<AudioPlayer>` segment mode, `<Diff>`, Coverage Meter core |

## Purpose

Intensive listening (write what you hear, check, tag each miss) beat extensive listening alone in a 2023 study of 269 learners. Free intermediate Persian audio with transcripts is scarce (Podgap and Chai and Conversation keep transcripts behind paywalls). Clip Miner makes transcripts for **any audio the learner has**, cleans them into colloquial spelling, glosses them, splits them into 5–15 second segments, and runs a play → guess → type → reveal drill. It also covers the plan's **voice-note pipeline**: the friend's 2-minute voice notes on new topics become personal narrow-listening clips.

## Sources

- **Upload** a file: podcast episode the learner downloaded, the friend's WhatsApp voice notes (export as .opus/.m4a), a recording of a TV segment.
- **Paste a URL** to an audio file → fetched by the bridge (the browser usually can't due to CORS). Stored locally only.
- **Graded Listening** dialogues (tool 15) and **Majid Companion** clips (timestamps only; no audio copy) can open in the same drill UI.
- Never upload or share the audio anywhere else. A clip's `content` row keeps the original URL for attribution.

## User flow

1. Add audio → choose the part to work on (a 1–2 minute window; waveform with drag handles; default first 90 s).
2. Processing: transcribe the window (words) → Claude cleanup + gloss + segmentation.
3. **Drill**, one segment at a time:
   - Play (loop available; speed 0.75/1.0×).
   - Type what you hear (Persian keyboard) — or for low-effort mode, just tap "got it / partly / lost".
   - **Reveal**: diff of your text vs the transcript, word level; missed words highlighted.
   - **Tag each miss**: *unknown word* / *missed sound* (knew the word, didn't hear it: contractions like میخوام، میره، ـشو) / *speed*. Default tag guessed: unknown if the word's lexicon status < known, else missed sound.
   - Tap any word for its gloss; ★ a segment to mine it as a `sentence` card (audio = this segment).
4. Summary: WER for the clip, misses by tag, new words, mined sentences.
5. **Next-day re-listen**: the clip appears in tomorrow's Today list: replay at full speed with no text and rate how clear it is (1–5).
6. **Narrow listening**: clips can be grouped into a *series* (same host/topic); Coverage Meter suggests the next clip in the series.

## Data

- `content` (kind `clip`, url, title, series), `sessions` (tool `clip-miner`), `transcripts` (native speaker: role `other`), `metrics` (`listen.wer`, `listen.missType`), `cards` (`kind: 'sentence'`, `audio` = OPFS slice reference with start/end), `lexicon` (unknown words seen).

## Logic

1. Transcribe window with word timestamps.
2. Claude `extract` (Haiku; switch to `correct` route if eval shows Haiku spelling quality is poor): cleanup to colloquial spelling, segment into 5–15 s units at natural phrase boundaries (using word timestamps passed in), gloss words not in the learner's known list, and flag contractions.
3. Diff: token-level alignment on `fa.key` (Levenshtein with substitution cost 1, ZWNJ-insensitive); WER = (S + D + I) ÷ reference tokens.
4. Segment audio for cards: store `{opfsPath, start, end}`; the player seeks rather than cutting files.

## Claude prompt (`extract`)

```
You clean and prepare a native Persian audio transcript for a listening drill.
1. Rewrite each word in colloquial Tehrani spelling as people write it in chats, matching what was said (e.g. میخوام → می‌خوام, mark contractions). Fix obvious ASR errors; mark uncertain words with [?].
2. Split into segments of 5–15 seconds at natural phrase boundaries, using the word start times given.
3. For each segment give an English translation.
4. Gloss every word not in <known_words> (English meaning in context, Finglish).
5. List contractions and reduced forms (e.g. «میره» for «می‌رود», «ـشو» for «ـش را») with their full form.
```

```ts
z.object({
  segments: z.array(z.object({ start: z.number(), end: z.number(), fa: z.string(), en: z.string() })),
  glosses: z.array(z.object({ form: z.string(), gloss: z.string(), tr: z.string() })),
  reduced: z.array(z.object({ form: z.string(), full: z.string() })),
})
```

## Metric it moves

`listen.wer` on a **new** native 60-second clip every 2 weeks (benchmark), plus every drill's WER. Plan targets: under 40% in Month 1, under 10% by Month 6. Secondary: `listen.missType` mix shifting from *unknown word* to *speed*.

## Acceptance criteria

1. Upload, window selection and segmentation work on a 30-minute podcast file without loading the whole file into memory for playback (stream from OPFS).
2. WER computation unit-tested with RTL, ZWNJ and variant spellings (میخوام = می‌خوام).
3. Segments respect 5–15 s bounds (except a final short segment) and never split a word.
4. Each miss can be tagged in one tap; default tag follows the lexicon rule.
5. Mined segments play back exactly their time range from the card review screen.
6. Next-day re-listen appears in Today and records a clarity rating.
7. No audio leaves the device except to the configured transcriber.

## As built (7 Dec, D-27)

- Segments are cut on the device from the word times (`core/listen/segment.ts`), not by Claude: Claude gets numbered segments and returns one clean line and translation per number, so acceptance 3 holds by construction.
- Words to gloss are picked on the device (anything not in the known set) and listed in the prompt, instead of sending the whole known-word list.
- The chosen window is cut on the device into a 16 kHz mono WAV and kept next to the original; drills and cards play from it. mp3 files are sliced by bytes first so a 30-minute episode is never decoded whole; other formats up to 80 MB are decoded whole.
- With OpenAI (no word times) the times are spread by length and the drill says segments are approximate.
- Window choice is a slider, not a waveform yet. Series are saved; Coverage Meter's "next clip in the series" waits for that tool.
