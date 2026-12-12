# 01 · Conversation Debrief

| | |
|---|---|
| Habit | 5 Converse (daily friend session) |
| Phase | 1 (Dec, weeks 1–2, built with the shared core) |
| Route | `/speak/debrief` |
| Effort | 1 weekend + evenings |
| Depends on | recorder, transcribe (diarise), redact, `claude.parse` (`extract`, `correct`), cards, errors, Use-It detection |

> **Changed 7 Dec 2026 (D-22):** calls are not recorded. The tool takes a pasted text chat (WhatsApp export or copied lines; the learner picks which sender is them; the friend's messages are sent only with their OK) or a retelling of a call: the learner tells the call back in their own voice (recorded and transcribed, never anyone else's voice) or types it, with English for the gaps. Text sessions skip transcription and go straight to analysis with `<kind>` set; written sessions record `chat.errorsPer100` and `chat.englishPer100` instead of the speech metrics, and their errors use channel `writing`. Prompt changes for `<kind>` have not had an eval run yet. The flow below describes the original recorded-call design, still used for older sessions.

## Purpose

The plan's first rule: *every conversation produces material*. Debrief turns a recorded friend session into (1) the learner's errors with corrections, (2) every English fallback with its Persian, (3) the friend's useful phrases, (4) ≤ 10 new cards, and (5) fluency numbers, in a 5-minute review the learner does right after the call.

## User flow

1. **Start**: from Session Prep ("Start session") or Speak → Debrief → *Record* or *Upload*. If the friend's consent isn't stored, show the consent note first (privacy doc).
2. **Record** (in-app) or **upload** a file from the phone's call recorder. Optional "mark moment" taps during the call ("I didn't know how to say this").
3. **Processing** screen with steps: Saving → Transcribing (provider, ETA) → Checking speakers → Analysing. Each step is resumable; the learner can leave and come back.
4. **Speaker check** (only if labels came from inference or diarisation is unsure): a few sample lines per speaker; tap "this is me" for the learner. Fix individual lines by tapping them.
5. **Debrief screen** (one scroll, phone-first):
   - **Numbers**: errors per 100 words, English words per minute, talk share, minutes spoken, compared with the 7-session average.
   - **Top 3 fixes** (the patterns that matter most this session), each with 1–2 examples, playable from the audio timestamp.
   - **Errors** list grouped by type; each shows wrong → right, explanation, whether the friend corrected it or the learner self-corrected (self-corrections celebrated in pistachio).
   - **English fallbacks**: "you said *appointment*" → «وقت (دکتر)»; each can become a card.
   - **Friend's phrases worth stealing**: natural chunks the friend used that the learner doesn't have in the deck.
   - **Marked moments**: transcript around each mark, with Claude's suggestion of what the learner was trying to say.
   - **Phrases of the day**: which of today's 3 were used (auto-detected), with the line as evidence.
   - **Proposed cards** (≤ 10) in `<CardReview>`: accept / edit / reject; "accept all".
6. **Done**: accepted cards enter the personal pool for tomorrow; errors go to the log; metrics recorded; habit 5 ticked.
7. **Transcript tab**: full transcript, colour by speaker, errors underlined, tap a line to play from there.

## Data

- Reads: `settings` (redaction, consents, weeklyFocus), `usage` (today's phrases), `cards` (to avoid duplicate cards; `fa.key` match), `lexicon` (to judge "learner doesn't know this").
- Writes: `sessions` (tool `debrief`), `transcripts`, `errors` (channel `speech`), `cards` (source `{tool:'debrief', sessionId, at}`), `metrics`, `usage.uses`, `lexicon.produceCount` for words the learner used correctly.

## Logic

1. `transcribe(audio, {diarise: true, words: true, speakers: 2, hint: friendName + topic words})`.
2. `redact(transcript)`.
3. **Cleanup** (`extract`, Haiku): per segment, apply speech.md cleanup rules (partner: colloquial spelling; learner: spelling only, verbatim grammar), mark Latin-script English, mark uncertain words. If diarisation is missing, also infer speaker turns.
4. **Analyse** (`correct`, Opus, effort `high`): one call with the whole cleaned transcript (a 30-minute session is ~5–8k tokens, fine in one call). For sessions > 60 minutes, chunk by 20 minutes with 1-minute overlap and merge (dedupe errors by `wrong`+`at`).
5. **Post-process**:
   - Normalise all Persian fields; drop cards whose `fa.key` already exists in `cards`; cap at 10, keeping fix cards for the top-3 patterns first.
   - Compute fluency metrics locally from word timestamps (metrics.md) for learner segments.
   - Use-It detection: run `useIt.detect(learnerText, todaysCards)` (see tool 04).
   - Errors with `selfCorrected: true` are logged but excluded from `errorsPer100` (they show the learner noticing) and stored as a positive signal.
   - For each open `fix` card whose `right` form the learner produced correctly in this session, increment `errors.correctUsesSince` (retirement rule).

## Claude prompts

### Cleanup (`extract`)

System (tool part):

```
You clean ASR transcripts of a conversation between a heritage learner of Persian (speaker "learner") and a native Tehrani friend (speaker "partner").
For partner lines: rewrite into natural colloquial Tehrani spelling as people write it in chats, matching what was most likely said. Fix obvious ASR errors. Mark words you are unsure of with [?].
For learner lines: fix spelling only. Keep every grammatical error, wrong ending, wrong word and English word exactly as spoken. Write English words in Latin script.
If speakers are not labelled, split the text into turns and label each turn learner or partner.
Return one item per input segment, in order.
```

Schema:

```ts
z.object({ segments: z.array(z.object({ i: z.number(), speaker: z.enum(['learner','partner']),
  clean: z.string(), english: z.array(z.string()), uncertain: z.array(z.string()) })) })
```

### Analyse (`correct`)

System (tool part):

```
You are debriefing a heritage learner after a recorded Persian conversation with a native Tehrani friend.
Goal: find what will most improve the learner's spoken Tehrani Persian next time.

Find in the learner's lines:
1. Errors, each with the exact wrong words, the natural spoken Tehrani correction, the error type from the taxonomy, severity, the start time, and whether the learner corrected it themselves in the same or next turn, or the partner recast or prompted it.
2. English fallbacks: every English word or phrase the learner used, with the natural Persian they could have said.
3. The 3 most important patterns to fix this week, considering <weekly_focus>. Each pattern: one sentence, 1–2 examples from the transcript.
4. Up to 5 natural phrases the partner used that would be useful for the learner, avoiding anything in <known_phrases>.
5. For each <marked_moment>, what the learner was probably trying to say, in spoken Tehrani.
6. Up to 10 cards: fix cards for the top patterns first, then English-fallback phrases, then partner phrases.
7. One specific thing the learner did well.

Rules: judge the learner against natural spoken Tehrani, not written Persian; formal forms in casual speech are register.bookish errors. Ignore disfluencies (repeats, restarts) unless they change meaning. Don't flag the partner. Don't invent errors when unsure; leave them out.
```

User content: `<weekly_focus>`, `<phrases_of_the_day>`, `<known_phrases>` (up to 300 most recent card `fa`s relevant by token overlap, to keep tokens down), `<marked_moments>` (timestamps), `<transcript>` (lines as `[mm:ss] learner: ...`).

Schema:

```ts
z.object({
  errors: z.array(ErrorItem.extend({ partnerCorrected: z.boolean() })),
  englishFallbacks: z.array(z.object({ en: z.string(), fa: z.string(), at: z.number() })),
  topFixes: z.array(z.object({ pattern: z.string(), type: z.enum(ERROR_TYPES), examples: z.array(z.string()) })).max(3),
  partnerPhrases: z.array(z.object({ fa: z.string(), en: z.string(), at: z.number() })).max(5),
  markedMoments: z.array(z.object({ at: z.number(), suggestion: z.string(), en: z.string() })),
  cards: z.array(CardDraft).max(10),
  praise: z.string(),
})
```

## External APIs

Transcription provider (speech.md), Anthropic. Cost ≈ $0.10–0.15 per 25-minute session plus transcription.

## Metric it moves

`speech.errorsPer100` (severity ≥ 2) and `speech.englishPerMin`, per session, charted over weeks. Secondary: `speech.talkShare`. Plan targets: Phase 2 "a 30-minute chat with no English"; Phase 4 "under 2 errors a minute".

## Edge cases

- Only one speaker detected → ask whether it's a monologue (send to Fluency Mirror) or diarisation failed (offer Claude turn inference).
- Friend didn't consent for this session → partner segments are dropped before the Claude call; partner phrases section hidden.
- Very noisy audio (ASR confidence low on > 30% of words) → warn and offer to continue anyway.
- Mostly English session → still produce English-fallback cards; show englishPerMin prominently.
- Learner speaks a family member's name → redacted; never appears in prompts.

## Acceptance criteria

1. A 25-minute uploaded m4a goes from upload to Debrief screen in < 4 minutes with Azure or OpenAI transcription, and can be resumed after closing the tab at any step without re-paying for completed steps.
2. On the `evals/debrief` fixtures (10 synthetic transcripts with planted errors), ≥ 85% of planted severity ≥ 2 errors are found with the right type family, and ≤ 1 false error per 100 learner words.
3. Cleanup never changes learner grammar: on 20 fixture lines with planted errors, 100% of the errors survive cleanup verbatim.
4. No Persian field in stored output contains Arabic ي/ك; all `می`-prefixed verbs have ZWNJ.
5. Names in `redactNames` never appear in any request body (asserted in a test that intercepts `fetch`).
6. Proposed cards never duplicate an existing card (`fa.key` match) and are ≤ 10.
7. Tapping an error plays the audio from 2 s before its timestamp.
8. Self-corrected errors are shown separately and excluded from `errorsPer100`.
9. Metrics `speech.errorsPer100`, `speech.englishPerMin`, `speech.talkShare`, `speech.wpm` are written for every completed session and charted on the Debrief home screen.

## Deviations (12 Dec 2026)

- Retell with no transcription key: no recorder (a recording nobody can transcribe is a dead end). The learner types it, or taps "Speak it" and the browser's recogniser writes into the box. A failed transcription offers "Type it instead".

## Later

- Voice enrolment to auto-identify the learner on the bridge.
- "Friend view": a shareable summary the friend can read (what to prompt next time).
- Pronunciation flags from the friend (tap during the call: "pronunciation") feeding `pronunciation.*` errors.
