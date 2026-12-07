# 06 · Session Prep

| | |
|---|---|
| Habit | 5 Converse (5 minutes prep before the friend session) |
| Phase | 2 (January, with Fluency Mirror) |
| Route | `/speak/prep` |
| Effort | ½ weekend |
| Depends on | topics.json, Use-It, error log, `claude.parse` (`generate`), Debrief (hand-off) |

## Purpose

Planning raises fluency and complexity. A 5-minute prep card before each friend call gives the learner today's theme, the things they want to say (scripted, then put away), the chunks they'll need, their 3 phrases of the day and this week's 3 fixes to watch. After the call it hands straight to Debrief, and later checks how much of the plan got used.

## User flow

1. Open from Today ("Friend session at …") or Speak → Prep.
2. **Theme** is pre-filled from the weekday (Mon weekend recap in past tense; Tue role-play from this week's Persian 1000 theme; Wed an opinion topic; Thu a story from your life or family; Fri free chat; Sat the episode retell) and can be changed.
3. **What I want to say**: 3–4 bullet points, typed in Persian, English or mixed ("tell her about the job interview, ask about her sister's wedding").
4. Tap **Prepare** → Claude returns, for each bullet, a natural spoken Tehrani way to say it (short, at the learner's level), 6–8 **chunks** the topic needs that aren't active yet (with audio), 2 follow-up questions to ask the friend, and for role-play days a short scenario card.
5. **Rehearse**: read each scripted line aloud once (TTS available), then tap **Hide script** — the plan says speak without it.
6. **Watch list** strip: today's 3 phrases + this week's 3 fixes («بعد از باید → ب + فعل»).
7. **Friend note** (optional): one-tap share text for the friend (WhatsApp share sheet): today's topic, the 3 fixes to listen for, and how to signal errors («دوباره؟» or repeat with a rising tone; give the answer only if I can't).
8. **Start session** → opens Debrief recording with the prep attached to the session.
9. After Debrief: the prep card shows which scripted lines, chunks and phrases were used (detected with `useIt.detect`).

## Data

- `sessions` (tool `prep`, links to the Debrief session via `analysis.debriefId`), `cards` (chunks the learner chooses to keep, source `prep`), `metrics`.
- Reads: `usage` (today's 3), `settings.weeklyFocus`, `errors` (last 7 days top examples), `cards` / `lexicon` (to skip chunks already active), `topics.json`.

## Claude prompt (`generate`, effort `medium`)

```
Prepare a heritage learner of Tehrani Persian for a 20–30 minute conversation with a native friend.
For each of <bullets>, give one natural spoken Tehrani sentence or two they could say, at a level just above <level>. Then list 6–8 chunks (2–6 words) the topic needs that are not in <active_phrases>, with English and Finglish. Add 2 follow-up questions to ask the friend. If <mode> is roleplay, write a 4-line scenario card (setting, my role, friend's role, goal).
Keep everything colloquial, short and sayable.
```

```ts
z.object({
  lines: z.array(z.object({ bullet: z.string(), fa: z.string(), en: z.string(), tr: z.string() })),
  chunks: z.array(CardDraft).max(8),
  questions: z.array(z.object({ fa: z.string(), en: z.string() })).max(2),
  scenario: z.object({ setting: z.string(), me: z.string(), friend: z.string(), goal: z.string() }).optional(),
})
```

## Metric it moves

`prep.usedShare`: share of scripted lines + chunks + phrases of the day that appear in the following Debrief. Secondary: Debrief's `speech.englishPerMin` on prepped vs unprepped sessions.

## Acceptance criteria

1. Weekday theme defaults match the plan's weekly table.
2. Prep returns in < 10 s and shows audio for every line and chunk (TTS cached).
3. "Hide script" hides all Persian lines but keeps bullets visible.
4. Starting a session from Prep links the two sessions; after Debrief, used items are ticked automatically.
5. The friend note renders correctly in WhatsApp (plain text, RTL lines prefixed with RLM where mixed).
