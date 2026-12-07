import Dexie, { type EntityTable } from 'dexie';
import type {
  ApiLogRow, CardRow, ContentRow, ErrorRow, HabitDayRow, LexiconRow, MetricRow, ReviewRow,
  SessionRow, TranscriptRow, TtsCacheRow, UsageDayRow,
} from './types';
import type { Settings } from './settings';

export interface SettingsRow { key: 'settings'; value: Settings }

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
  }
}

export const db = new LabDB();

/** Tables included in Export (everything except settings keys and audio blobs). */
export const EXPORT_TABLES = [
  'cards', 'reviews', 'lexicon', 'errors', 'sessions', 'transcripts', 'metrics', 'usage', 'content', 'apiLog', 'habits',
] as const;
