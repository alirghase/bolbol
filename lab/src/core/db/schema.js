import Dexie from 'dexie';
import { outboxMiddleware } from './outbox';
export class LabDB extends Dexie {
    cards;
    reviews;
    lexicon;
    errors;
    sessions;
    transcripts;
    metrics;
    usage;
    content;
    apiLog;
    ttsCache;
    habits;
    settings;
    audio;
    glosses;
    outbox;
    syncMeta;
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
];
