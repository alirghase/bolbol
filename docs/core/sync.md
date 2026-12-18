# Sync between devices (and what the tutor can see)

Decision: D-38. Code: `lab/src/core/db/outbox.ts`, `lab/src/core/sync/`. Server: `supabase/migrations/`.

## What it does

The learner signs in once per device (Settings → Sync, email + password). From then on Bolbol syncs by
itself: at start, when the app comes back to the front or online, four seconds after any change, and every
three minutes while open. It works offline; changes wait in a queue and go up when the network is back.

| Synced | Not synced (stays on the device) |
|---|---|
| cards, reviews, lexicon, errors, sessions (Debrief, Daftar, Sara… text and analysis), transcripts, metrics, usage, content, apiLog (so the budget counts both devices), habits, glosses, settings | audio and TTS blobs (privacy rule 1), API keys other than Claude's (the Claude key syncs as its own record, D-47; off per device) and key checks, transcriber choice, bridge URL and token, the real names behind redactions |
| Persian 1000 phrase screen progress (`localStorage['p1000-progress']`): each phrase's FSRS state, reviews per day, new phrases per day | the phrase screen's own settings |

## How it works

- **Change tracking.** A Dexie DBCore middleware on `db` writes `{k: 'table:id', mt}` to the `outbox`
  table in the same transaction as every write to a synced table, so nothing can change without being
  queued. Tools are unchanged. Pulled rows are written through `rawDb`, a second connection without the
  middleware, so they are not queued back.
- **Server.** One Supabase table, `public.records (user_id, tbl, id, data jsonb, deleted, mt, seq)`.
  Clients read their own rows (row-level security) and write only through `push_records(rows)`, which
  keeps an incoming record only when its `mt` is at least the stored one, and stamps it with a new `seq`.
  Only accounts listed in `public.sync_owners` can write, so a stranger who signs up on the public build
  gets nothing.
- **Merge rule: last write wins, per record.** `mt` is when the change happened on its device. A pull
  applies a record unless this device holds a newer unpushed change for it. Phrase cards use their last
  review time; day counts use the count itself (the higher count wins).
- **Pull** reads `seq > cursor` in pages of 500 and re-reads the last 50 each time, in case two pushes
  committed out of order. Applying a record that matches the local copy changes nothing.
- **First sign-in on a device** queues every existing row with its own timestamp (`updatedAt`, `at`,
  `createdAt`…), so the phone's and the Mac's histories merge without losing either. Export/Import still works.
- **Sign out** forgets the session and the sync position on this device; the data stays.
- No `supabase-js`: auth and the two record calls are plain `fetch` (`core/sync/remote.ts`).

## How Claude reads progress

The `coach` schema holds read-only views over the records. It is not exposed through the REST API, so only
the database owner can read it: Claude, through the Supabase connector (`execute_sql`, project `Bolbol`,
ref `wbwznxszfbohabhuokin`). Start a coaching session with:

```sql
select * from coach.summary;            -- one row: cards, due, reviews this week, phrases, open errors, sessions, spend
select type, wrong, "right", at from coach.errors where not retired order by at desc limit 20;
select tool, started, topic, input, metrics from coach.sessions order by started desc limit 10;
select date, blocks_done from coach.habits order by date desc limit 14;
```

Views: `summary`, `cards`, `reviews`, `errors`, `sessions`, `metrics`, `habits`, `phrases`, `api_cost`.

## Costs and limits

Supabase free plan: 500 MB database (Bolbol's data is a few MB), and a project pauses after a week with no
requests, which daily use prevents. If it does pause, sync shows "Not synced" and the app carries on offline;
restore it from the Supabase dashboard.
