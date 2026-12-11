import Dexie, { type EntityTable } from 'dexie';
import type {
  ApiLogRow, CardRow, ContentRow, ErrorRow, GlossRow, HabitDayRow, LexiconRow, MetricRow, ReviewRow,
  SessionRow, TranscriptRow, TtsCacheRow, UsageDayRow,
} from './types';
import type { Settings } from './settings';
import { outboxMiddleware, type OutboxRow } from './outbox';

/** Recorded or uploaded audio, kept on this device only (privacy rule 1). */
export interface AudioRow { sessionId: string; blob: Blob; mime: string; at: number; marks: number[] }

export interface SettingsRow { key: 'settings'; value: Settings }

/** Sync bookkeeping on this device: the pull cursor, the last sync, whether local data was offered up. */
export interface SyncMetaRow { key: string; value: unknown }

export class LabDB extends Dexie {
  cards!: EntityTable<CardRow, 'id'>;
  reviews!: EntityTable<ReviewRow, 'id'>;
  lexicon!: EntityTable<LexiconRow, 'key'>;
  errors!: EntityTable<ErrorRow, 'id'>;
  sessions!: EntityTable<SessionRow, 'id'>;
  transcripts!: EntityTable<TranscriptRow, 'id'>;
  metrics!: EntityTable<MetricRow, 'id'>;
  usage!: EntityTable<UsageDayRow, 'date'>;
  content!: EntityTable<ContentRow, 'id'>;
  apiLog!: EntityTable<ApiLogRow, 'id'>;
  ttsCache!: EntityTable<TtsCacheRow, 'key'>;
  habits!: EntityTable<HabitDayRow, 'date'>;
  settings!: EntityTable<SettingsRow, 'key'>;
  audio!: EntityTable<AudioRow, 'sessionId'>;
  glosses!: EntityTable<GlossRow, 'key'>;
  outbox!: EntityTable<OutboxRow, 'k'>;
  syncMeta!: EntityTable<SyncMetaRow, 'key'>;

  constructor(name = 'bolbol') {
    super(name);
    // Version 1. Schema changes add a new version with an upgrade function and a test.
    this.version(1).stores({
      cards: 'id, fsrs.due, ladder, source.tool, cat, kind, *words, *tags',
      reviews: 'id, cardId, at, tool',
      lexicon: 'key, status, lemma',
      errors: 'id, at, type, channel, source.tool, cardId, retiredAt',
      sessions: 'id, tool, startedAt, status',
      transcripts: 'id, sessionId',
      metrics: 'id, [name+at], tool, sessionId',
      usage: 'date',
      content: 'id, kind, status',
      apiLog: 'id, at, tool',
      ttsCache: 'key, at',
      habits: 'date',
      settings: 'key',
    });
    // Version 2: audio blobs in IndexedDB (decisions.md D-18), so a Debrief resumes without re-uploading.
    this.version(2).stores({ audio: 'sessionId, at' });
    // Version 3: cached word glosses for the readers (docs/tools/14-popup-reader.md). Kept apart from
    // the lexicon because a looked-up word is not a known word.
    this.version(3).stores({ glosses: 'key, at' });
    // Version 4: sync between devices (docs/core/sync.md, D-38). outbox queues local changes; syncMeta
    // holds the pull cursor. Neither is synced or exported.
    this.version(4).stores({ outbox: 'k, mt', syncMeta: 'key' });
  }
}

/** The app's database. Every write to a synced table is queued in `outbox` (core/db/outbox.ts). */
export const db = new LabDB();
db.use(outboxMiddleware);

/** The same database without change tracking: only the sync engine writes through it (pulled rows). */
export const rawDb = new LabDB();

/** Tables included in Export (everything except settings keys and audio blobs). */
export const EXPORT_TABLES = [
  'cards', 'reviews', 'lexicon', 'errors', 'sessions', 'transcripts', 'metrics', 'usage', 'content', 'apiLog', 'habits', 'glosses',
] as const;
