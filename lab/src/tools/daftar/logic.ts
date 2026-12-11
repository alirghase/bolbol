import { db, DEFAULT_SETTINGS, londonDate, recordMetric, setHabit, ulid, type ErrorRow, type SessionRow, type Settings } from '../../core/db';
import { learnerFocus } from '../../core/plan/learner';
import { key, mostlyLatin, normalise, repair, wordCount, type Repair } from '../../core/fa';
import { parse } from '../../core/claude/client';
import { clampSeverity, type CardDraft, type ErrorItem } from '../../core/claude/schemas';
import { wer } from '../../core/metrics/wer';
import { cardForError, cardFromDraft, dedupeDrafts, existingKeys } from '../../core/srs/cards';
import { knownPhrases } from '../../core/srs/known';
import { detectAndRecord } from '../../core/srs/useit';
import { DaftarOut } from './schema';
import { DAFTAR_SYSTEM } from './prompts';

export type Register = 'spoken' | 'formal';

export interface DaftarError extends ErrorItem {
  /** The same type and correction showed up in the last 14 days. */
  again?: boolean;
  /** A change Claude made without listing it as an error. */
  unexplained?: boolean;
}

export interface DaftarState {
  stage: 'written' | 'checked' | 'done';
  register: Register;
  original: string;
  repaired: string;
  repairs: Repair[];
  result?: Omit<DaftarOut, 'errors'> & { errors: DaftarError[] };
  disputed: number[];
  rewrite?: string;
  recallScore?: number;
  costUsd: number;
  error?: string;
}

/** Entries in Finglish or English are refused: writing Persian script is the point of the habit. */
export function checkScript(text: string): string | undefined {
  if (!text.trim()) return 'Write a few sentences first.';
  if (mostlyLatin(text)) return "Write in Persian script: that's the point of this habit. On iPhone: Settings › General › Keyboard › Keyboards › Add › Persian.";
  return undefined;
}

export async function daftarSessions(): Promise<SessionRow[]> {
  return db.sessions.where('tool').equals('daftar').reverse().sortBy('startedAt');
}

const state = (s: SessionRow) => s.analysis as DaftarState;

async function put(s: SessionRow, st: DaftarState, status?: SessionRow['status']): Promise<SessionRow> {
  const next: SessionRow = { ...s, analysis: st, status: status ?? s.status, updatedAt: Date.now() };
  if (st.error) next.error = st.error;
  else delete next.error;
  await db.sessions.put(next);
  return next;
}

/** Step 1, local and instant: normalise and mechanical repairs (never counted as errors). */
export async function createEntry(text: string, register: Register): Promise<SessionRow> {
  const original = normalise(text.trim());
  const { text: repaired, repairs } = repair(original);
  const now = Date.now();
  const st: DaftarState = { stage: 'written', register, original, repaired, repairs, disputed: [], costUsd: 0 };
  const row: SessionRow = {
    id: ulid(now), tool: 'daftar', startedAt: now, updatedAt: now, status: 'captured', input: original,
    wordCount: wordCount(original), mode: register, analysis: st,
  };
  await db.sessions.add(row);
  return row;
}

/**
 * Words the corrected text changed that no error item explains (spec, Logic 3).
 * A changed word is explained when its key appears in some error's wrong or right text.
 */
export function unexplainedChanges(before: string, after: string, errors: Pick<ErrorItem, 'wrong' | 'right'>[]): string[] {
  const covered = new Set(errors.flatMap((e) => [...key(e.wrong).split(/\s+/), ...key(e.right).split(/\s+/)]).filter(Boolean));
  const out: string[] = [];
  for (const op of wer(before, after).align) {
    if (op.op === 'ok') continue;
    const words = op.op === 'ins' ? [op.hyp] : op.op === 'del' ? [op.ref] : [op.ref, op.hyp];
    if (words.some((w) => !covered.has(key(w)))) out.push(op.op === 'del' ? op.ref : op.op === 'ins' ? op.hyp : `${op.ref} → ${op.hyp}`);
  }
  return out;
}

/** Step 2: Claude corrects (Opus, `correct` route). */
export async function checkEntry(s: SessionRow, settings: Settings): Promise<SessionRow> {
  const st = state(s);
  const known = await knownPhrases(st.repaired, 150);
  const input = [
    `<register>${st.register}</register>`,
    `<weekly_focus>${(await learnerFocus(settings, londonDate())).join('; ')}</weekly_focus>`,
    `<known_phrases>\n${known.join('\n')}\n</known_phrases>`,
    `<entry>\n${st.repaired}\n</entry>`,
  ].join('\n\n');
  try {
    const r = await parse({ route: 'correct', tool: 'daftar', settings, system: DAFTAR_SYSTEM, schema: DaftarOut, input });
    const since = Date.now() - 14 * 86_400_000;
    const recent = (await db.errors.where('at').above(since).toArray()).map((e) => `${e.type}|${key(e.right)}`);
    const errors: DaftarError[] = r.data.errors.map((e) => ({
      ...e, severity: clampSeverity(e.severity), at: undefined, again: recent.includes(`${e.type}|${key(e.right)}`),
    }));
    for (const w of unexplainedChanges(st.repaired, r.data.corrected, errors)) {
      errors.push({
        type: 'lexical.wrong-word', wrong: w.split(' → ')[0]!, right: w.split(' → ')[1] ?? '', context: '', severity: 1, selfCorrected: false,
        explanation: 'Changed without an explanation. Check it, and tap "I think this was right" if it was.', unexplained: true,
      });
    }
    const existing = await existingKeys(known);
    const result = { ...r.data, errors, top3: r.data.top3.slice(0, 3), cards: dedupeDrafts(r.data.cards, existing, 12) };
    return put(s, { ...st, stage: 'checked', result, costUsd: st.costUsd + r.costUsd, error: undefined }, 'analysed');
  } catch (e) {
    return put(s, { ...st, error: e instanceof Error ? e.message : String(e) });
  }
}

export async function setDisputed(s: SessionRow, disputed: number[]): Promise<SessionRow> {
  return put(s, { ...state(s), disputed });
}

/** Step 3: rewrite from memory; score against the corrected text (1 − word error rate). */
export function recallScore(corrected: string, rewrite: string): number {
  // Half-spaces and letters are mechanical: fix them on both sides before comparing.
  const fix = (t: string) => repair(normalise(t)).text;
  return Math.max(0, 1 - wer(fix(corrected), fix(rewrite)).wer);
}

export async function saveRewrite(s: SessionRow, rewrite: string): Promise<SessionRow> {
  const st = state(s);
  if (!st.result) return s;
  return put(s, { ...st, rewrite, recallScore: recallScore(st.result.corrected, rewrite) });
}

/** Orthography the mechanical repair already handles is never counted (spec, Logic 4). */
const MECHANICAL = new Set(['orthography.zwnj', 'orthography.letters']);

export function counts(st: DaftarState): { words: number; errors: number; errorsPer100: number; mechanicalPer100: number } {
  const words = wordCount(st.original) || 1;
  const errors = (st.result?.errors ?? []).filter((e, i) => !st.disputed.includes(i) && !e.unexplained && !MECHANICAL.has(e.type)).length;
  return { words, errors, errorsPer100: (errors / words) * 100, mechanicalPer100: (st.repairs.length / words) * 100 };
}

/** Step 4: errors, cards, metrics, habit 7, and credit for corrections used right. */
export async function saveEntry(s: SessionRow, accepted: CardDraft[], settings?: Settings): Promise<SessionRow> {
  const st = state(s);
  if (!st.result) return s;
  const now = Date.now();
  const source = { tool: 'daftar' as const, sessionId: s.id };
  const cards = accepted.map((d) => cardFromDraft(d, source, now));
  const errors: ErrorRow[] = st.result.errors.map((e, i) => ({
    id: ulid(now), at: now, source, channel: 'writing', type: e.type, wrong: e.wrong, right: e.right, context: e.context,
    explanation: e.explanation, severity: clampSeverity(e.severity), selfCorrected: false, friendCorrected: false,
    cardId: cardForError(cards, e.wrong), correctUsesSince: 0, disputed: st.disputed.includes(i) || e.unexplained || undefined,
  }));
  const c = counts(st);
  const text = ` ${key(st.original)} `;
  await db.transaction('rw', [db.cards, db.errors, db.sessions, db.metrics, db.habits], async () => {
    // Earlier corrections the learner now got right on their own count toward retiring them.
    const open = await db.errors.filter((e) => !e.retiredAt && !e.disputed && e.source.sessionId !== s.id).toArray();
    for (const e of open) {
      const r = key(e.right);
      if (r && text.includes(` ${r} `) && !text.includes(` ${key(e.wrong)} `)) await db.errors.update(e.id, { correctUsesSince: e.correctUsesSince + 1 });
    }
    await db.cards.bulkPut(cards);
    await db.errors.bulkPut(errors);
    const opts = { tool: 'daftar' as const, sessionId: s.id, at: now };
    await recordMetric('write.errorsPer100', c.errorsPer100, opts);
    await recordMetric('write.mechanicalPer100', c.mechanicalPer100, opts);
    await recordMetric('write.words', c.words, opts);
    if (st.recallScore !== undefined) await recordMetric('write.recallScore', st.recallScore, opts);
    await setHabit(7, true, londonDate(now));
    await db.sessions.put({ ...s, status: 'done', metrics: c, analysis: { ...st, stage: 'done' }, updatedAt: now });
  });
  // Use-It: phrases used in the original entry count, even with a small slip (spec, Logic 6).
  await detectAndRecord(st.original.split(/[.!؟?\n]+/).filter((x) => x.trim()), { where: 'journal', sessionId: s.id, tool: 'daftar', settings: settings ?? DEFAULT_SETTINGS }).catch(() => []);
  return (await db.sessions.get(s.id))!;
}

/** Today's prompt, rotating by weekday (the plan's themes). */
export function promptFor(date = new Date()): { en: string; fa: string } {
  const prompts = [
    { en: 'What will you do this week?', fa: 'این هفته چی کار می‌کنی؟' },
    { en: 'What did you do today?', fa: 'امروز چی کار کردی؟' },
    { en: 'Tell me about someone you saw today.', fa: 'امروز کیو دیدی؟ ازش بگو.' },
    { en: 'What did you eat today, and was it good?', fa: 'امروز چی خوردی؟ خوب بود؟' },
    { en: 'What annoyed you or made you laugh today?', fa: 'امروز چی اذیتت کرد یا خندوندت؟' },
    { en: 'What are your plans for the weekend?', fa: 'برای آخر هفته چه برنامه‌ای داری؟' },
    { en: 'Write to your friend about your day.', fa: 'برای دوستت از روزت بنویس.' },
  ];
  return prompts[date.getDay()]!;
}
