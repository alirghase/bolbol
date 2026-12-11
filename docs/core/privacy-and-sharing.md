# Privacy, consent, rights and sharing

## Privacy rules

1. **Audio stays on the device** unless the learner chooses a cloud transcription provider (Azure/OpenAI), in which case only that file goes to that provider. The bridge keeps everything local. Settings shows, per provider, what is sent where.
2. **Only text goes to Claude**, never audio.
3. **Names are redacted** before any text leaves the device: `settings.redactNames` (friend, family) are replaced with placeholders («[دوست]», «[مامان]», `[P1]`), plus regexes for phone numbers and emails. The mapping stays local and is restored in the UI. Redaction is unit-tested with Persian names in all their written forms (with/without ZWNJ, with clitics: سارا، سارارو، ساراست).
4. **Keys** are stored in IndexedDB on the device and sent only to their own provider. Settings has "forget all keys". No analytics, no telemetry, no third-party scripts.
5. **Retention**: audio older than 30 days is deleted automatically unless starred (Settings, default on). Transcripts and errors are kept; they're small and they're the learning record.
6. **Sync** (D-38, `docs/core/sync.md`): when the learner signs in, learning records (cards, errors, session text, transcripts with names already replaced, settings without keys) are copied to the learner's own Supabase project so their devices match and their tutor can read progress. Audio, keys and the redaction mapping never sync. Friend consent covers "sent as text to Claude"; the synced copy is the learner's private store, readable only by their account and the project owner.
7. **Export/delete**: Settings → Export everything (JSON/zip); Delete everything (clears IndexedDB and OPFS, with a typed confirmation).

## Consent from the people you record

The friend sessions are the most valuable input, and they record another person.

- Debrief's first run shows a one-screen consent note to share with the friend: what is recorded, that audio stays on the learner's device, that their words are sent as text (with their name removed) to Claude for analysis, and that they can ask for any session to be deleted. The learner confirms the friend agreed; stored in `settings.consents` with a date.
- Each recording session has a "partner agreed" toggle that defaults to the stored consent and can be switched off (then only the learner's segments are analysed and partner text is dropped before the Claude call).
- Family calls: same rule. Never record anyone without asking.

## Rights to third-party content

- **Never redistribute others' audio, captions or articles.** Store links and timestamps, not copies, for anything shared in the public build.
- Clip Miner works on files the learner uploads or fetches for themselves; transcripts of those stay on their device.
- Majid Companion uses the official YouTube embed (IFrame Player API) and never reads or copies captions; cards store `videoId` + timestamp + the learner's own typed sentence.
- News Simplifier publishes original, newly written simplified texts about a story with a link to the original; it never republishes the article text. Learner-pasted full articles are simplified locally and never committed.
- Frequency list: OpenSubtitles 2018 Persian list from hermitdave/FrequencyWords is CC-BY-SA-4.0; credit it in the app's About page and keep the derived file under the same licence.
- Persian 1000 data and Sentence Vault glossary: same owner; credit in About.

## Sharing with other learners

The plan: build each tool for one learner, use it for two weeks, and share it publicly only if its metric moved.

- **Open source** in this repo (licence: MIT for code; content licences as above). Each tool is a route in the PWA on GitHub Pages, so anyone can use it.
- **Feature flags**: `src/tools/registry.ts` lists each tool with `status: 'private' | 'beta' | 'public'`. Private tools are hidden on the public build unless `?lab=1` is set (not a security boundary, just tidiness).
- **Bring your own key** for every user. The public build has an onboarding screen: get an Anthropic key (Console; Claude Max plans include monthly API credit that can fund it), optional Azure Speech key (free tier), optional OpenAI key; what each costs per month at typical use.
- **Evidence page** (`/about/evidence`): for each public tool, the learner's own before/after numbers (e.g. "errors per 100 words: 9.1 → 4.3 over 6 weeks"), shown only with the learner's opt-in.
- **Personal details** never ship in the public build: Sara's prompt in the repo is generic ("a learner living in the UK"); personal details (city, family, friend's name) live in Settings.
- **Majid Companion**: ask Majid before promoting it widely; it could be a partnership.
- **Later (Phase 5)**: a Cloudflare Worker proxy for a no-key trial, with a per-IP daily cap and a hard monthly budget. Not before Bolbol has public users asking for it.
