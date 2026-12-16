import type { ErrorType } from '../fa/taxonomy';

export type Register = 'spoken' | 'formal';

export type ToolSlug =
  | 'reviews' | 'debrief' | 'verb-ladder' | 'daftar' | 'use-it' | 'mirror' | 'prep'
  | 'clip-miner' | 'coverage' | 'reader' | 'dictation' | 'sara' | 'shadow'
  | 'dashboard' | 'popup-reader' | 'listening' | 'majid' | 'register' | 'news'
  | 'transcribe-test' | 'p1000' | 'manual' | 'mine' | 'verb-coach' | 'exam' | 'say-it';

export interface SourceRef {
  tool: ToolSlug;
  sessionId?: string;
  at?: number;
  url?: string;
  videoId?: string;
  t?: number;
  note?: string;
}

export interface AudioRef { opfsPath: string; mime: string; durationSec: number; bytes: number }

/** Where a listening card's audio lives: a file in OPFS (clips) or a TTS cache row (dialogue turns). Seconds. */
export interface ClipRef { src: 'opfs' | 'tts'; path: string; start?: number; end?: number }

/**
 * FSRS state as stored. Filled in by core/srs (ts-fsrs v6) in the scheduling brick;
 * kept structural here so the schema doesn't depend on the scheduler library.
 */
export interface FsrsState {
  due: number;
  stability: number;
  difficulty: number;
  state: number; // 0 new, 1 learning, 2 review, 3 relearning
  reps: number;
  lapses: number;
  lastReview?: number;
  [extra: string]: unknown; // other fields the library keeps (e.g. learning step)
}

export type Ladder = 'new' | 'seen' | 'recognised' | 'active' | 'retired';

export interface CardRow {
  id: string;
  fa: string;
  en: string;
  formal?: string;
  tr?: string;
  note?: string;
  cat?: string;
  kind: 'phrase' | 'fix' | 'word' | 'verb-form' | 'sentence';
  wrong?: string;
  words: string[];
  source: SourceRef;
  tags: string[];
  fsrs: FsrsState;
  ladder: Ladder;
  useCount: number;
  lastUsedAt?: number;
  suspended: boolean;
  audio?: { voice: string; cacheKey: string };
  /** A slice of listening audio this card plays (Clip Miner, Graded Listening): the player seeks, files are never cut. */
  clip?: ClipRef;
  createdAt: number;
  updatedAt: number;
}

export interface ReviewRow {
  id: string; cardId: string; at: number; rating: 1 | 2 | 3 | 4;
  elapsedMs: number; stateBefore: number; stability: number; difficulty: number; tool: ToolSlug;
}

export interface LexiconRow {
  key: string; form: string; lemma?: string; gloss?: string;
  status: 'seen' | 'known' | 'active';
  firstSeen: number; lastProduced?: number; produceCount: number; freqRank?: number; cardIds: string[];
}

export interface ErrorRow {
  id: string; at: number; source: SourceRef; channel: 'speech' | 'writing'; type: ErrorType;
  wrong: string; right: string; context: string; explanation: string; severity: 1 | 2 | 3;
  selfCorrected: boolean; friendCorrected: boolean; cardId?: string; correctUsesSince: number;
  retiredAt?: number; disputed?: boolean;
}

export type SessionStatus = 'captured' | 'transcribed' | 'analysed' | 'reviewed' | 'done' | 'failed';

export interface SessionRow {
  id: string; tool: ToolSlug; startedAt: number; durationSec?: number; status: SessionStatus;
  audio?: AudioRef[]; transcriptId?: string; input?: string; analysis?: unknown;
  metrics?: Record<string, number>; wordCount?: number; topic?: string; mode?: string; error?: string;
  updatedAt: number;
}

export interface TranscriptRow {
  id: string; sessionId: string; provider: string; model: string; language: 'fa';
  speakers: { label: string; role: 'learner' | 'partner' | 'other'; name?: string }[];
  segments: {
    start: number; end: number; speaker: string; text: string; clean?: string;
    words?: { w: string; start: number; end: number; p?: number }[];
  }[];
  redactions: { placeholder: string; original: string }[];
}

export interface MetricRow {
  id: string; at: number; name: string; value: number; tool: ToolSlug; sessionId?: string; tags?: Record<string, string>;
}

export interface UsageDayRow {
  date: string;
  cardIds: string[];
  /** Phrases swapped out today, so Swap doesn't bring them back. */
  swapped?: string[];
  uses: { cardId: string; where: 'friend' | 'text' | 'journal' | 'sara' | 'monologue' | 'other';
    at: number; evidence?: string; sessionId?: string; auto: boolean; correct?: boolean }[];
}

export interface ContentRow {
  id: string; kind: 'story' | 'dialogue' | 'news' | 'clip' | 'article' | 'episode'; title: string;
  level?: 'A2' | 'B1' | 'B2'; register: Register; text?: string; formalText?: string; url?: string;
  audio?: AudioRef | { cacheKey: string };
  coverage?: { at: number; knownShare: number; unknownKeys: string[] };
  status: 'new' | 'started' | 'done'; rating?: 1 | 2 | 3 | 4 | 5;
  /** Graded Reader stories: aligned paragraphs in both registers, questions and target words. */
  paragraphs?: { spoken: string; formal: string; en?: string }[];
  questions?: { q: string; a: string }[];
  targets?: string[];
  /** Names of people and places, which count as known. */
  names?: string[];
  theme?: string;
  origin?: 'library' | 'generated';
  createdAt?: number;
  /** Narrow listening: clips from the same host or topic (Clip Miner). */
  series?: string;
  /** When the first pass was finished; the next-day re-listen is due from the next day. */
  doneAt?: number;
  /** The next-day re-listen: full speed, no text, how clear it was 1–5. */
  relisten?: { at: number; clarity: 1 | 2 | 3 | 4 | 5 };
}

export interface ApiLogRow {
  id: string; at: number; tool: ToolSlug; provider: 'anthropic' | 'openai' | 'azure'; model: string;
  inputTokens?: number; outputTokens?: number; cacheRead?: number; cacheWrite?: number;
  audioSec?: number; chars?: number; costUsd: number; ok: boolean; stopReason?: string;
}

export interface TtsCacheRow { key: string; blob: Blob; voice: string; chars: number; at: number }

/** One day of habit ticks (habits 1–8). Kept separate from metrics for fast reads on Today. */
export interface HabitDayRow { date: string; done: Partial<Record<1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10, number>> }

/** A word's gloss, cached per written form (fa.key) so a second lookup is instant and offline. */
export interface GlossRow {
  key: string; form: string; gloss: string; vowelled: string; tr: string; lemma: string; note?: string; at: number;
}
