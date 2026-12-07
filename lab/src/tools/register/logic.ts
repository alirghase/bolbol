import { db, londonDate, recordMetric, setHabit, ulid, type CardRow, type ErrorRow, type Settings } from '../../core/db';
import { convert, key, normalise, REGISTER_PAIRS, tokenise, type Converted, type Direction, type Lex, type RegisterPair, type RuleId } from '../../core/fa';
import { parse } from '../../core/claude/client';
import { existingKeys, newFsrs } from '../../core/srs/cards';
import { POLISH_SYSTEM } from './prompts';
import { PolishOut } from './schema';

/**
 * Register Switcher (docs/tools/17-register-switcher.md): rules first, instantly and offline;
 * Claude only for what the rules can't do; a flip-it-yourself practice that logs register errors.
 */

export const DIRS: { id: Direction; label: string; from: 'spoken' | 'formal'; to: 'spoken' | 'formal' }[] = [
  { id: 'toFormal', label: 'Spoken → Written', from: 'spoken', to: 'formal' },
  { id: 'toSpoken', label: 'Written → Spoken', from: 'formal', to: 'spoken' },
];

export function checkInput(text: string): string | undefined {
  if (tokenise(text).filter((t) => t.isPersian).length < 1) return 'Type or paste some Persian first.';
  return undefined;
}

// ---------- polish with Claude ----------

export interface Polished { text: string; en: string; changes: PolishOut['changes']; costUsd: number }

export function polishInput(original: string, dir: Direction, draft: string): string {
  return [
    `<target_register>${dir === 'toFormal' ? 'formal written Persian' : 'spoken Tehrani Persian'}</target_register>`,
    `<original>\n${original}\n</original>`,
    `<draft>\n${draft}\n</draft>`,
  ].join('\n');
}

/** Share of all changes the rules engine made (register.engineCoverage), for improving the engine. */
export function engineCoverage(ruleChanges: number, claudeChanges: number): number {
  const all = ruleChanges + claudeChanges;
  return all ? Math.round((100 * ruleChanges) / all) : 100;
}

export async function polish(original: string, dir: Direction, draft: Converted, settings: Settings): Promise<Polished> {
  const text = normalise(original);
  const r = await parse({ route: 'correct', tool: 'register', settings, system: POLISH_SYSTEM, schema: PolishOut, input: polishInput(text, dir, draft.text), maxTokens: 4000 });
  const changes = r.data.changes.filter((c) => key(c.from) !== key(c.to)).slice(0, 20);
  const now = Date.now();
  await db.sessions.put({ id: ulid(now), tool: 'register', startedAt: now, status: 'done', mode: dir, input: text, analysis: { draft: draft.text, final: r.data.text, changes }, wordCount: tokenise(text).length, updatedAt: now });
  await recordMetric('register.engineCoverage', engineCoverage(draft.changes.length, changes.length), { tool: 'register', tags: { dir } });
  return { text: r.data.text, en: r.data.en, changes, costUsd: r.costUsd };
}

// ---------- cards ----------

/** Save a pair as a card: front spoken, back formal (whichever way it was converted). */
export function pairCard(spoken: string, formal: string, en: string, now = Date.now()): CardRow {
  return {
    id: `lab-${ulid(now)}`, fa: normalise(spoken), formal: normalise(formal), en, kind: 'sentence',
    note: 'Spoken ⇄ written pair', words: [], source: { tool: 'register', at: now }, tags: ['register'],
    fsrs: newFsrs(now), ladder: 'new', useCount: 0, suspended: false, createdAt: now, updatedAt: now,
  };
}

export async function savePair(spoken: string, formal: string, en: string): Promise<'saved' | 'exists'> {
  if ((await existingKeys()).has(key(spoken))) return 'exists';
  await db.cards.put(pairCard(spoken, formal, en));
  return 'saved';
}

// ---------- practice: flip it yourself ----------

export interface Check {
  correct: boolean;
  target: string;
  /** The rules the target needs that the answer didn't apply. */
  missed: { rule: RuleId; from: string; to: string }[];
}

const words = (s: string) => tokenise(s).flatMap((t) => t.keys);
const same = (a: string, b: string) => words(a).join(' ') === words(b).join(' ');

/**
 * Compare the learner's flip with the target. Right if it matches the target or the engine's own
 * output (both are acceptable written forms). Missed rules: changes the target needs whose new
 * words are absent from the answer while the old words are still there.
 */
export function checkFlip(pair: RegisterPair, dir: Direction, answer: string, lex?: Lex): Check {
  const source = dir === 'toFormal' ? pair.spoken : pair.formal;
  const target = dir === 'toFormal' ? pair.formal : pair.spoken;
  const engine = convert(source, dir, lex);
  const a = normalise(answer);
  const correct = same(a, target) || same(a, engine.text);
  const have = new Set(words(a));
  const missed: Check['missed'] = [];
  if (!correct) {
    for (const c of engine.changes) {
      const want = words(c.to);
      const old = words(c.from);
      if (want.every((w) => have.has(w))) continue;
      if (!old.some((w) => have.has(w)) && want.some((w) => !have.has(w)) && old.length) {
        // Neither the old nor the new form: they rewrote it some other way; let the diff show it.
        continue;
      }
      missed.push({ rule: c.rules.at(-1)!, from: c.from, to: c.to });
    }
  }
  return { correct, target, missed };
}

/**
 * Log a practice round: missed rules become register errors (written channel), the score is a
 * metric, and three or more flips count as today's writing habit (the plan's register flip).
 */
export async function savePracticeRound(items: { pair: RegisterPair; dir: Direction; answer: string; check: Check }[], now = Date.now()): Promise<void> {
  if (!items.length) return;
  const sessionId = ulid(now);
  const errors: ErrorRow[] = items.flatMap(({ dir, answer, check }, n) => check.missed.map((m, j) => ({
    id: ulid(now + n * 10 + j), at: now, source: { tool: 'register' as const, sessionId }, channel: 'writing' as const,
    type: dir === 'toFormal' ? 'register.too-casual' as const : 'register.bookish' as const,
    wrong: m.from, right: m.to, context: check.target, explanation: `${dir === 'toFormal' ? 'In writing' : 'In speech'}: ${m.from} → ${m.to} (${m.rule}). You wrote: ${normalise(answer)}`.slice(0, 200),
    severity: 1 as const, selfCorrected: false, friendCorrected: false, correctUsesSince: 0,
  })));
  const right = items.filter((i) => i.check.correct).length;
  await db.transaction('rw', [db.errors, db.sessions, db.metrics, db.habits], async () => {
    await db.errors.bulkPut(errors);
    await db.sessions.put({
      id: sessionId, tool: 'register', startedAt: now, status: 'done', mode: 'practice', updatedAt: now,
      analysis: { items: items.map((i) => ({ spoken: i.pair.spoken, dir: i.dir, answer: i.answer, correct: i.check.correct })) },
      metrics: { right, total: items.length },
    });
    await recordMetric('register.practice', Math.round((100 * right) / items.length), { tool: 'register', sessionId, at: now });
    await recordMetric('register.errors', errors.length, { tool: 'register', sessionId, at: now });
    if (items.length >= 3) await setHabit(7, true, londonDate(now));
  });
}

/** A practice set: shuffled pairs, short ones first so the first flips feel doable. */
export function practiceSet(n = 5, seed = Date.now()): RegisterPair[] {
  let s = seed % 2147483647 || 1;
  const rnd = () => (s = (s * 16807) % 2147483647) / 2147483647;
  return [...REGISTER_PAIRS].map((p) => ({ p, r: rnd() })).sort((a, b) => a.r - b.r).slice(0, n).map((x) => x.p)
    .sort((a, b) => a.spoken.length - b.spoken.length);
}

/** A short spoken text written for this app, to try the switcher on first run. */
export const SAMPLE = 'سلام! من فردا نمی‌تونم بیام سر کار، چون مامانم مریضه. اگه می‌شه، این گزارشو تا پنجشنبه تموم می‌کنم و براتون می‌فرستم.';
