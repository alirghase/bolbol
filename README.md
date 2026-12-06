# Persian 1000 · هزار جمله

A small, mobile-first web app for getting conversational in **spoken Tehrani Persian**, fast. It starts with 1,000 everyday phrases and adds 100 more every Sunday.

**Open the app: https://alirghase.github.io/persian-1000/**

Free, no sign-up. On iPhone, open it in Safari, tap Share, then *Add to Home Screen*. Your progress is saved on your device.

| Daily study | 60-second sprint | Progress |
|---|---|---|
| ![Daily study](screens/2.png) | ![Sprint](screens/4.png) | ![Progress](screens/6.png) |

## How it works

- **Daily study:** shows the English. You say the phrase out loud in Persian, reveal it, hear it, repeat it, then grade yourself (*Again / Hard / Good / Easy*). Spaced repetition (Leitner boxes: 1, 3, 7, 16, 35, 90, 180 days) decides when you see each phrase again.
- **60-second sprint:** quick-fire speaking practice on the phrases you've started, with a best score.
- **Motivation:** a daily goal ring, a day streak, combos, and a tile wall where each phrase is a tile that fills in as you learn it.
- **Walk mode (hands-free):** for walks and the bus. It plays the English, pauses while you say it in Persian, plays the Persian, then pauses again for you to repeat it. Use your own phrases, the newest batch or a whole conversation. Keep the screen on: iPhone stops page audio when the screen locks.
- **Listen & retell:** a short story each week built from that week's phrases. Listen sentence by sentence, answer 3 spoken questions, then retell it against a 60-second timer.
- **Talk:** role-play conversations (catching up with family, a mehmooni, a taxi, the doctor…). The other person's lines appear in Persian; on your turn you see the English, say it, then check. Swap roles to play the other side. Three new conversations arrive every Sunday on the week's theme.
- **Sara, a voice chat partner:** a free speaking partner in the Claude app. See [`partner/`](partner/README.md) for the 5-minute setup.
- **Numbers, time & money:** spoken drills for prices in tomans, times («یه ربع به چهار»), phone numbers, ages, days and dates.
- **Your own phrases:** add a phrase from a lesson or a family call (*+ Add your own phrase* in the Phrases tab), and it joins your daily study straight away.
- **Works offline** once it has opened once (on the public site).
- **Verbs:** spoken drills for 60 everyday verbs in colloquial forms (present, past, *was doing*, subjunctive, negative, command), with missed forms coming back sooner, plus full tables.
- **Speaking journal** (owner, claude.ai version only): a daily prompt; say your answer, type what you said, and the Sunday job writes back corrections and turns them into your own cards (*My corrections*).
- **Phrases tab:** search and filter all phrases, with notes and the formal/written form where it differs.
- **Report** any phrase that sounds wrong: it opens a pre-filled GitHub issue (free GitHub account needed). Every Sunday the weekly job reviews open reports, fixes or replaces the phrase, and replies.

The deck is ordered conversation-first: reactions, connectors, sentence starters, small talk, talking about yourself, opinions and plans come before shopping, health, idioms and so on.

## Files

| Path | What |
|---|---|
| `index.html` | The whole app: vanilla JS, no build step |
| `base.json` | The first 1,000 phrases (batch 0), loaded by the page |
| `weeks/` | Weekly batches of 100 (`wNNN.json`), weekly dialogues (`dNNN.json`), weekly stories (`sNNN.json`), their list (`index.json`) and corrections (`fixes.json`) |
| `dialogues/base.json` | The 12 starter role-play conversations |
| `verbs.json` | 60 verbs with colloquial forms and example sentences |
| `prompts.json` | 60 daily speaking prompts |
| `stories/base.json` | The 2 starter listen-and-retell stories |
| `sw.js`, `manifest.webmanifest` | Offline cache and home-screen app settings |
| `partner/` | Instructions for Sara, the voice chat partner |
| `icon.png` | Home-screen icon |
| `phrases/*.json` | Source batches by topic (`a`–`f`), plus `BRIEF.md`, the writing guidelines |
| `tools/build_base.py` | Rebuilds `base.json` from `phrases/`: de-duplicates and orders the deck |
| `screens/` | Screenshots |

## Data

The public site reads `base.json` and `weeks/`. The same page also runs as a claude.ai artifact, which reads the same batches from its database:

- `phrases/wNNN`: each Sunday's batch of 100 (`{batch, added, items}`)
- `fixes/<id>`: corrections that override a phrase (or `{remove: true}`)
- `flags/<id>`: phrases reported from the app
- `dialogues/dNNN`: each Sunday's 3 conversations (`{batch, added, dialogues}`)
- `stories/sNNN`: each Sunday's story (`{batch, added, stories}`)
- `journal/<date>`: the owner's journal entries, with corrections added on Sunday
- `personal/pNNN`: the owner's own cards made from journal corrections
- `data/users/<id>/progress`: each learner's private review state

A scheduled Claude task runs every **Sunday at 07:43 UK time**. It commits the next themed batch of 100 phrases, 3 conversations and a story to `weeks/` (and the artifact database), reviews journal entries (stories, follow-up questions, plans, opinions, feelings, taarof, food, work, phone, slang, travel, banter, rotating) and handles reports. There are no API costs.

## Phrase format

```json
{"id": "0-0004", "fa": "یعنی چی؟", "en": "What do you mean?", "cat": "glue",
 "note": "Also 'what does it mean?'", "formal": "یعنی چه؟"}
```

Colloquial Tehrani spelling, Persian ی/ک, and a ZWNJ after «می/نمی».
