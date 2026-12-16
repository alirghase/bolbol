import { db, recordMetric, setHabit, ulid, type SessionRow, type Settings } from '../../core/db';
import { key, normalise } from '../../core/fa';
import { parse } from '../../core/claude/client';
import { cardFromDraft, existingKeys } from '../../core/srs/cards';
import { DECK, type Prompt } from './deck';
import { JUDGE_SYSTEM } from './prompts';
import { JudgeOut } from './schema';

/** One round lasts this long. The clock pauses while your speech is being written down, so slow transcription never costs you. */
export const ROUND_MS = 60_000;
/** At or above this, the answer is right without asking anyone. */
export const RIGHT = 0.8;
/** Between this and RIGHT it's "close": Haiku gets one cheap look, if a key is set. */
export const CLOSE = 0.55;

export type Verdict = 'right' | 'formal' | 'close' | 'miss' | 'skip';

export interface Answer {
  id: string;
  said: string;
  verdict: Verdict;
  points: number;
  ms: number;
  /** One short English tip from the judge, when it was asked. */
  tip?: string;
}

// ---------- matching ----------

/** Letters only: no spaces, ZWNJ, diacritics or punctuation, so «نمی دونم», «نمیدونم» and «نمی‌دونم» all match. */
export function squash(s: string): string {
  return key(s).replace(/[\s.,!?؟،؛«»:"'()\-]/g, '');
}

function levenshtein(a: string, b: string): number {
  const A = [...a], B = [...b];
  let prev = Array.from({ length: B.length + 1 }, (_, j) => j);
  for (let i = 1; i <= A.length; i++) {
    const cur = [i];
    for (let j = 1; j <= B.length; j++) {
      cur[j] = Math.min(prev[j]! + 1, cur[j - 1]! + 1, prev[j - 1]! + (A[i - 1] === B[j - 1] ? 0 : 1));
    }
    prev = cur;
  }
  return prev[B.length]!;
}

/** 0–1: how close what was said is to one target, by letters. Saying the target inside a longer answer counts in full. */
export function similarity(target: string, said: string): number {
  const t = squash(target), s = squash(said);
  if (!t || !s) return 0;
  if (s.includes(t)) return 1;
  return Math.max(0, 1 - levenshtein(t, s) / Math.max([...t].length, [...s].length));
}

/** Best match against the spoken form and its alternatives, and separately against the formal form. */
export function match(p: Prompt, said: string): { spoken: number; formal: number } {
  const spoken = Math.max(...[p.fa, ...(p.alts ?? [])].map((t) => similarity(t, said)));
  return { spoken, formal: squash(p.formal) === squash(p.fa) ? spoken : similarity(p.formal, said) };
}

/** The verdict the app can give by itself. 'close' means "ask the judge if you can". */
export function localVerdict(p: Prompt, said: string): Verdict {
  if (!said.trim()) return 'miss';
  const m = match(p, said);
  // Formal wins only when it fits better: «نمی‌دانم» is one letter from «نمی‌دونم», and it's the formal one.
  if (m.formal >= RIGHT && m.formal > m.spoken) return 'formal';
  if (m.spoken >= RIGHT) return 'right';
  if (Math.max(m.spoken, m.formal) >= CLOSE) return 'close';
  return 'miss';
}

// ---------- scoring ----------

/** Streak multiplier: ×1, then ×1.5 after 3 in a row, ×2 after 6, up to ×3. */
export function multiplier(streak: number): number {
  return Math.min(3, 1 + Math.floor(streak / 3) * 0.5);
}

/**
 * Points for one answer. Right: 10, plus up to 5 for speed (full bonus inside 2 s of seeing the
 * card), times the streak multiplier. Formal: 6 (it's right, but not how friends talk). Close: 4.
 */
export function points(v: Verdict, ms: number, streak: number): number {
  if (v === 'right') return Math.round((10 + Math.max(0, 5 - Math.floor(Math.max(0, ms - 2000) / 1000))) * multiplier(streak));
  if (v === 'formal') return 6;
  if (v === 'close') return 4;
  return 0;
}

/** Right answers (and formal ones) keep the streak going; close, miss and skip end it. */
export function nextStreak(v: Verdict, streak: number): number {
  return v === 'right' || v === 'formal' ? streak + 1 : 0;
}

// ---------- the deck order ----------

const MISSED_KEY = 'bolbol.sayit.missed';

function storedMissed(): string[] {
  try { return JSON.parse(localStorage.getItem(MISSED_KEY) ?? '[]') as string[]; } catch { return []; }
}

/** Last round's misses first (so you get another go), then the rest shuffled. */
export function roundOrder(missed: string[] = storedMissed(), rand = Math.random): Prompt[] {
  const first = DECK.filter((p) => missed.includes(p.id));
  const rest = DECK.filter((p) => !missed.includes(p.id));
  for (let i = rest.length - 1; i > 0; i--) {
    const j = Math.floor(rand() * (i + 1));
    [rest[i], rest[j]] = [rest[j]!, rest[i]!];
  }
  return [...first, ...rest];
}

/** A hint: the first word of the spoken form. */
export function hintFor(p: Prompt): string {
  return `${p.fa.split(/\s+/)[0]}…`;
}

// ---------- the judge (Haiku, only for close calls) ----------

/**
 * One short Haiku call when an answer is close but not clearly right: speech-to-text often spells
 * colloquial Persian oddly, so a human-like look decides. About 300 output tokens at Haiku prices,
 * well under a tenth of a cent. Any failure (no key, offline, budget) just keeps it 'close'.
 */
export async function judge(p: Prompt, said: string, settings: Settings): Promise<{ verdict: Verdict; tip?: string; costUsd: number }> {
  if (!settings.keys.anthropic) return { verdict: 'close', costUsd: 0 };
  try {
    const r = await parse({
      route: 'gloss', tool: 'say-it', system: JUDGE_SYSTEM, schema: JudgeOut, settings, maxTokens: 300,
      input: `<english>${p.en}</english>\n<spoken_answer>${p.fa}</spoken_answer>\n<formal_answer>${p.formal}</formal_answer>\n<learner_said>${normalise(said)}</learner_said>`,
    });
    const verdict: Verdict = r.data.verdict === 'right' ? 'right' : r.data.verdict === 'formal' ? 'formal' : r.data.verdict === 'close' ? 'close' : 'miss';
    return { verdict, tip: r.data.tip || undefined, costUsd: r.costUsd };
  } catch {
    return { verdict: 'close', costUsd: 0 };
  }
}

// ---------- saving a round ----------

export interface RoundSummary { score: number; right: number; tried: number; bestStreak: number; spokenSec: number; costUsd: number }

export function summarise(answers: Answer[], costUsd = 0): RoundSummary {
  let streak = 0, best = 0;
  for (const a of answers) { streak = nextStreak(a.verdict, streak); best = Math.max(best, streak); }
  return {
    score: answers.reduce((n, a) => n + a.points, 0),
    right: answers.filter((a) => a.verdict === 'right' || a.verdict === 'formal').length,
    tried: answers.filter((a) => a.verdict !== 'skip').length,
    bestStreak: best,
    spokenSec: Math.round(answers.reduce((n, a) => n + (a.verdict === 'skip' ? 0 : a.ms), 0) / 1000),
    costUsd,
  };
}

/** Lines you missed or skipped (not ones you got right in the end), to drill again. */
export function missedPrompts(answers: Answer[]): Prompt[] {
  const gotRight = new Set(answers.filter((a) => a.verdict === 'right').map((a) => a.id));
  const ids = [...new Set(answers.filter((a) => a.verdict !== 'right' && !gotRight.has(a.id)).map((a) => a.id))];
  return ids.map((id) => DECK.find((p) => p.id === id)!).filter(Boolean);
}

export const BEST_KEY = 'bolbol.sayit.best';

export function bestScore(): number {
  return Number(localStorage.getItem(BEST_KEY) ?? 0) || 0;
}

/** Save the round: session, metrics, a card for every line you missed, the speaking habit, and your best. */
export async function saveRound(answers: Answer[], costUsd: number, startedAt: number): Promise<{ summary: RoundSummary; newCards: number; newBest: boolean }> {
  const summary = summarise(answers, costUsd);
  const missed = missedPrompts(answers);
  localStorage.setItem(MISSED_KEY, JSON.stringify(missed.map((p) => p.id)));
  const newBest = summary.score > bestScore();
  if (newBest) localStorage.setItem(BEST_KEY, String(summary.score));
  if (!summary.tried) return { summary, newCards: 0, newBest };

  const sessionId = ulid();
  const now = Date.now();
  const have = await existingKeys();
  const source = { tool: 'say-it' as const, sessionId, at: now };
  const cards = missed
    .filter((p) => !have.has(key(p.fa)))
    .map((p) => cardFromDraft({ fa: p.fa, en: p.en, tr: p.tr, formal: p.formal, kind: 'phrase', words: [], why: 'Missed in Say It Fast' }, source, now));
  const session: SessionRow = {
    id: sessionId, tool: 'say-it', startedAt, durationSec: summary.spokenSec, status: 'done', mode: 'round',
    metrics: { score: summary.score, right: summary.right, tried: summary.tried, bestStreak: summary.bestStreak }, analysis: answers, updatedAt: now,
  };
  const opts = { tool: 'say-it' as const, sessionId };
  await db.transaction('rw', [db.cards, db.metrics, db.sessions], async () => {
    await db.sessions.put(session);
    await db.cards.bulkPut(cards);
    await recordMetric('sayit.score', summary.score, opts);
    await recordMetric('sayit.rightPerMin', summary.right / (ROUND_MS / 60_000), opts);
  });
  // Saying lines aloud from memory is the speaking habit (5), same as a Sara chat.
  if (summary.right >= 5) await setHabit(5, true).catch(() => undefined);
  return { summary, newCards: cards.length, newBest };
}

export async function pastRounds(): Promise<SessionRow[]> {
  return (await db.sessions.where('tool').equals('say-it').toArray()).sort((a, b) => b.startedAt - a.startedAt).slice(0, 10);
}
