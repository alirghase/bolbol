# 21 · Say It Fast (سریع بگو), a voice game

**Why:** the learner understands at about B1 but speaks at about A2. Retrieval speed is the bottleneck, and a timed game makes "get the words out" a habit that is fun to repeat. Built 16 Dec 2026 as a quick add-on to Sara's voice loop.

## How it plays

- A 60-second round. An English line appears; the learner says it in spoken Tehrani out loud. The clock pauses while speech is being written down.
- Listening reuses Sara's path: the free Persian Whisper bridge on the Mac first, then any other speech service, then the browser's recogniser, then typing.
- Scoring: right = 10 + up to 5 for speed (full bonus inside 2 s), times a streak multiplier (×1.5 after 3 in a row, ×2 after 6, max ×3). Formal form = 6 (right, but not how friends talk). Close = 4. Hint = −3.
- After every answer the card shows the spoken form, the Finglish and the formal form (the reveal is the lesson, so Finglish shows here without the toggle). A miss is spoken by the device voice when one exists and comes back once, four cards later.
- Missed lines open the next round and become cards (`source.tool = 'say-it'`).

## Cost

Scoring is local: letter-level similarity on `fa.key()` with spaces, ZWNJ and punctuation removed, against the spoken form, its alternatives and the formal form. Only "close" answers (similarity 0.55–0.8) get one Haiku call on the `gloss` route (≈300 output tokens). Typical round: US$0 to well under a cent.

## Data

- `sessions` row per round (tool `say-it`, durationSec = time spent answering, counts as speaking time for milestones).
- Metrics `sayit.score` and `sayit.rightPerMin`. Habit 5 (speaking) is ticked at 5+ right answers.
- Best score and last round's misses in localStorage (device-only, not synced).

## Acceptance criteria

1. A round ends after 60 s of card time; transcription time doesn't count. *(manual, logic in `index.tsx`)*
2. «نمی دونم», «نمیدونم» and «نمی‌دونم» all match «نمی‌دونم»; Arabic ي/ك from a transcriber still match. *(unit)*
3. The formal form scores as formal, not right. *(unit)*
4. Speed bonus, multiplier and streak rules as above. *(unit)*
5. Misses later answered right are not drilled; last round's misses come first. *(unit)*
6. Deck strings are normalised Persian with ZWNJ after می. *(unit)*

## Not yet

- The deck is 50 hand-written A2 lines. Next: pull lines from the learner's due cards and the week's mission so the game drills what they're studying.
