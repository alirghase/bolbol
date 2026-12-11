# Data model

All learner data lives in IndexedDB via Dexie (`src/core/db/schema.ts`), database name `bolbol`. Audio blobs live in OPFS under `/audio/<sessionId>/<n>.webm` and are referenced by `AudioRef`. Every table has `id` (ULID string) unless noted, plus `createdAt`/`updatedAt` (epoch ms).

Schema changes go through numbered Dexie versions with an upgrade function and a test that migrates a fixture DB from the previous version.

## Shared types

```ts
type Register = 'spoken' | 'formal';
type ToolSlug = 'debrief' | 'verb-ladder' | 'daftar' | 'use-it' | 'mirror' | 'prep'
  | 'clip-miner' | 'coverage' | 'reader' | 'dictation' | 'sara' | 'shadow'
  | 'dashboard' | 'popup-reader' | 'listening' | 'majid' | 'register' | 'news' | 'p1000' | 'manual';

interface SourceRef {
  tool: ToolSlug;
  sessionId?: string;       // sessions.id
  at?: number;              // seconds into the audio, if from audio
  url?: string;             // original URL (YouTube, BBC, podcast) — link only, never the content
  videoId?: string; t?: number;  // Majid Companion
  note?: string;
}

interface AudioRef { opfsPath: string; mime: string; durationSec: number; bytes: number }
```

## `cards`

The learner's deck. Seeded from Persian 1000, grown by every tool.

```ts
interface CardRow {
  id: string;               // p1000 id ('0-0004', 'c-0001', '3-0042') or 'lab-<ulid>'
  fa: string;               // spoken (Tehrani) form, normalised, with ZWNJ
  en: string;
  formal?: string;          // written form when it differs
  tr?: string;              // Finglish
  note?: string;            // ≤ 15 words, English
  cat?: string;             // p1000 theme slug
  kind: 'phrase' | 'fix' | 'word' | 'verb-form' | 'sentence';
                            // 'fix' = made from an error: front shows the context, back the right form
  wrong?: string;           // for kind 'fix': what the learner said
  words: string[];          // fa.key() of content words, for the lexicon and Use-It
  source: SourceRef;
  tags: string[];
  fsrs: FsrsCard;           // ts-fsrs Card, dates as epoch ms
  ladder: 'new' | 'seen' | 'recognised' | 'active' | 'retired';   // see scheduler.md
  useCount: number;         // detected real uses (Use-It Tracker)
  lastUsedAt?: number;
  suspended: boolean;
  audio?: { voice: string; cacheKey: string };   // TTS cache key
}
// indexes: id, fsrs.due, ladder, source.tool, cat, *words, *tags
```

## `reviews`

One row per grading, for FSRS optimisation and stats.

```ts
interface ReviewRow { id: string; cardId: string; at: number; rating: 1|2|3|4;
  elapsedMs: number;        // time from card shown to reveal (spoken recall speed)
  stateBefore: number; stability: number; difficulty: number; tool: ToolSlug }
```

## `lexicon`

One row per word form the learner has met, keyed by `fa.key(form)`. Feeds Coverage Meter, Graded Reader, Popup Reader and the "known words" count.

```ts
interface LexiconRow {
  key: string;              // primary key: fa.key(form)
  form: string;             // display form with ZWNJ
  lemma?: string;           // fa.key of the lemma, if known
  gloss?: string;           // from glossary.json or Claude
  status: 'seen' | 'known' | 'active';
  //   seen   : appears in a card the learner has been shown
  //   known  : appears in a card in FSRS Review state with stability ≥ 7 days, OR marked known
  //   active : learner produced it correctly in speech or writing (detected by Debrief/Daftar/Mirror/Sara)
  firstSeen: number; lastProduced?: number; produceCount: number;
  freqRank?: number;        // OpenSubtitles rank, if in list
  cardIds: string[];
}
```

The lexicon is rebuilt incrementally: when a card is added or its FSRS state changes, its `words` are upserted. A nightly (on app open) job recomputes `known` from card state.

## `errors`

The error log. Every analysed mistake from any tool.

```ts
interface ErrorRow {
  id: string; at: number;
  source: SourceRef;
  channel: 'speech' | 'writing';
  type: ErrorType;          // taxonomy in persian.md, e.g. 'verb.ending', 'ezafe.missing'
  wrong: string;            // learner's form, verbatim
  right: string;            // corrected spoken form (or formal if channel/register requires)
  context: string;          // the full sentence, corrected, for the card
  explanation: string;      // ≤ 25 words, English
  severity: 1 | 2 | 3;      // 1 minor (understood), 2 noticeable, 3 blocks meaning
  selfCorrected: boolean;   // learner fixed it themselves in the same turn
  friendCorrected: boolean; // friend recast/prompted it (Debrief)
  cardId?: string;          // card made from it
  correctUsesSince: number; // incremented by detection; ≥ 3 → error retired
  retiredAt?: number;
}
// indexes: at, type, channel, source.tool, cardId, retiredAt
```

## `sessions`

One row per capture (friend call, monologue, journal entry, Sara chat, clip, story read, drill set).

```ts
interface SessionRow {
  id: string; tool: ToolSlug; startedAt: number; durationSec?: number;
  status: 'captured' | 'transcribed' | 'analysed' | 'reviewed' | 'done' | 'failed';
  audio?: AudioRef[];
  transcriptId?: string;
  input?: string;           // text input (Daftar entry, pasted text)
  analysis?: unknown;       // the tool's parsed Claude output, stored as-is (zod-validated)
  metrics?: Record<string, number>;
  wordCount?: number;       // learner's words only
  topic?: string; mode?: string;   // e.g. Mirror '4-3-2' round 2, Sara 'roleplay:taxi'
  error?: string;
}
```

## `transcripts`

```ts
interface TranscriptRow {
  id: string; sessionId: string; provider: string; model: string;
  language: 'fa';
  speakers: { label: string; role: 'learner' | 'partner' | 'other'; name?: string }[];
  segments: {
    start: number; end: number; speaker: string;
    text: string;           // raw ASR text, normalised letters only
    clean?: string;         // cleaned spelling (see speech.md); learner segments stay verbatim in grammar
    words?: { w: string; start: number; end: number; p?: number }[];
  }[];
  redactions: { placeholder: string; original: string }[];   // local only, never sent
}
```

## `metrics`

Time series for every number the tools report. Definitions in [metrics.md](metrics.md).

```ts
interface MetricRow { id: string; at: number; name: MetricName; value: number;
  tool: ToolSlug; sessionId?: string; tags?: Record<string, string> }
// indexes: [name+at], tool
```

## `usage` (Use-It Tracker)

```ts
interface UsageDayRow { date: string /* YYYY-MM-DD, Europe/London */; cardIds: [string, string, string];
  uses: { cardId: string; where: 'friend' | 'text' | 'journal' | 'sara' | 'monologue' | 'other';
          at: number; evidence?: string; sessionId?: string; auto: boolean }[] }
```

## `content`

Generated or imported reading/listening material, so it can be reread and its coverage tracked.

```ts
interface ContentRow { id: string; kind: 'story' | 'dialogue' | 'news' | 'clip' | 'article' | 'episode';
  title: string; level?: 'A2' | 'B1' | 'B2'; register: Register;
  text?: string; formalText?: string;    // only for content we generated or the learner pasted
  url?: string;                          // for third-party content: link only
  audio?: AudioRef | { cacheKey: string };
  coverage?: { at: number; knownShare: number; unknownKeys: string[] };
  status: 'new' | 'started' | 'done'; rating?: 1|2|3|4|5 }
```

## `settings` (single row, key `'settings'`)

```ts
interface Settings {
  keys: { anthropic?: string; openai?: string; azureSpeech?: { key: string; region: string } };
  transcriber: 'bridge' | 'openai' | 'azure';
  bridgeUrl: string;                     // default http://localhost:8765
  models: Partial<Record<Route, string>>; // overrides of models.ts defaults
  ttsVoice: 'fa-IR-DilaraNeural' | 'fa-IR-FaridNeural' | 'browser';
  redactNames: string[];                 // friend's and family names
  friendName?: string;                   // shown in UI only, redacted in prompts
  dailyNew: number;                      // default 20
  weeklyFocus: ErrorType[];              // top 3 from Sunday review
  showFinglish: boolean;
  monthlyBudgetUsd: number;              // default 100 = Max plan monthly API credit
  creditCycleDay: number;                // default 26: credit renews on the 26th; budget month runs 26th → 25th
  timezone: 'Europe/London';
}
```

Keys are stored in IndexedDB in plain text. That is the same exposure as `localStorage` and is acceptable for a personal BYOK app; Settings says so in one line and offers "forget keys". See privacy doc.

## `apiLog`

```ts
interface ApiLogRow { id: string; at: number; tool: ToolSlug; provider: 'anthropic' | 'openai' | 'azure';
  model: string; inputTokens?: number; outputTokens?: number; cacheRead?: number; cacheWrite?: number;
  audioSec?: number; chars?: number; costUsd: number; ok: boolean; stopReason?: string }
```

## `ttsCache`

```ts
interface TtsCacheRow { key: string /* sha256(voice|rate|ssml) */; blob: Blob; voice: string; chars: number; at: number }
```

## Export and backup

- Settings → **Export**: one JSON file with every table except `settings.keys` and audio. Optional "include audio" builds a zip.
- **Import** merges by id (newer `updatedAt` wins).
- **Anki export**: cards as TSV in the Persian 1000 column order (English, Persian, Formal, Finglish, Note, Id, Tags).

## Sync tables (D-38)

Version 4 adds `outbox` (`k` = `table:id`, `mt`, `del?`: local changes waiting to be pushed) and `syncMeta` (pull cursor, last sync, phrase-screen snapshot). Neither is synced or exported. Which tables sync: `SYNC_TABLES` in `core/db/outbox.ts`; how: `docs/core/sync.md`.
