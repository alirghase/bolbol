# 16 · Majid Companion

| | |
|---|---|
| Habit | 1 Learn (Learn Persian with Majid lessons, 25–40 minutes per video) |
| Phase | 5 (April–May) |
| Route | `/listen/majid` |
| Effort | ½–1 weekend |
| Depends on | YouTube IFrame Player API, cards, Shadow Coach, Use-It |

## Purpose

The learner already watches Majid Olyaei's *Persian Learning* channel. The Companion wraps the plan's **how to watch each video** method around the official YouTube player: pause and predict, shadow key lines, **mine 3–8 sentences** with a "mine this line" button that saves the learner's own typed sentence plus the video and timestamp, write 3 sentences of your own with the pattern, and rewatch without English 48 hours later. Each mined card replays the exact clip. It never copies Majid's captions, which keeps it within YouTube's terms.

## User flow

1. **Watch list**: the plan's watch order (Month 1 beginner lessons at 1.5× then grammar series with verbs and compound verbs first; Months 2–3 grammar, Words and Phrases, Idioms and Slang, Reading with Translation; 3–4 Short Stories, Movies; 5–6 Songs, Poetry). The learner pastes video URLs into each playlist bucket (or a playlist URL to add all IDs); the Companion stores IDs and titles only.
2. **Watch** a video in the embedded player (playback rate buttons 1.0/1.25/1.5×, ±5 s, A–B loop).
3. **Pause and predict** mode (toggle): a big "pause" button; the learner says the Persian aloud before the translation appears. A tally counts predictions.
4. **Mine this line**: pauses the video, captures `currentTime`, opens a small form: Persian (typed by the learner), English (optional; can be filled by Claude `extract` from the Persian), note. Saved as a card with `source: {tool: 'majid', videoId, t}` and duplicate check against the deck (skip ones already in the deck).
5. **Shadow this line**: opens Shadow Coach with the player looping `t−1 … t+5` and the learner's typed line as the reference.
6. **Use it**: after the video, write 3 sentences with today's pattern (goes to Daftar with the pattern noted) and adds the pattern to the next Session Prep.
7. **Rewatch in 48 h**: a Today item 2 days later: rewatch without English (the learner covers subtitles; the Companion reminds), then mark how much was clear.

## Card replay

Mined cards show a ▶ that plays the YouTube embed from `t − 2 s` to `t + 6 s` (IFrame API `start`/`end` or `seekTo` + timer), inside the review screen. Offline: the card shows the typed sentence and TTS instead.

## Data

`content` (kind `episode`, `url`, `videoId`, playlist bucket, watched/rewatched dates), `cards` (source `majid`), `sessions` (tool `majid`), `metrics` (`majid.minedPerVideo`, `majid.predictions`).

## Rules and rights

- Official embed only (`youtube-nocookie.com`), standard player controls visible, no ad-blocking, no caption scraping, no audio/video download.
- No Claude call reads Majid's content; Claude only sees the learner's own typed sentence (for English/Finglish).
- Before sharing the Companion publicly, contact Majid (plan: it could be a partnership). The public build ships with an empty watch list and a link to his channel.

## Metric it moves

Sentences mined per video (target 3–8) and the share of mined Majid cards that reach `active` within 4 weeks.

## Acceptance criteria

1. Mine-this-line stores the timestamp within ±0.5 s of the pause and the card replays that window.
2. No network request reads captions or transcripts from YouTube (asserted in an e2e test).
3. Duplicate check prevents saving a line already in the deck (`fa.key` match).
4. 48-hour rewatch item appears in Today and records completion.
5. Playlist URL import extracts video IDs without the YouTube Data API (learner pastes; IDs parsed from URLs), or uses the API only if the learner adds their own key.

## Shipped first: the weekly pick (14 Dec 2026, D-44)

Before the Companion itself, `lab/src/core/plan/majid.ts` names one lesson from Majid's channel per plan week, matched to the week's grammar and mission (with an optional second one). Start's Sunday session opens it on YouTube (`#/start/majid`) and follows it with a 2-minute retell in Fluency Mirror; the weekday Listen round offers it as a 10-minute warm-up. Links only; nothing is embedded or copied.
