import { db, londonDate, recordMetric, setHabit, ulid, type CardRow, type SessionRow, type Settings } from '../../core/db';
import { key, normalise, tokenise } from '../../core/fa';
import { parse } from '../../core/claude/client';
import { existingKeys, newFsrs } from '../../core/srs/cards';
import { coverage, knownKeys, markKnown, markLearning, rankSentences, type Sentence } from '../../core/srs/vocab';
import { gradeCard } from '../../core/srs/review';
import type { Grade } from '../../core/srs/fsrs';
import { MineOut } from './schema';
import { MINE_SYSTEM } from './prompts';

/**
 * Sentence mining (docs/tools/19-sentence-mining.md): paste native text, keep the sentences with
 * one new word, turn them into cloze cards, review them with FSRS.
 */

export type Word = { form: string; key: string };

export interface MineState {
  stage: 'picking' | 'glossing' | 'done';
  title: string;
  url?: string;
  items: Sentence[];
  /** Index of the sentence on screen. */
  at: number;
  picks: { i: number; targets: Word[] }[];
  /** Keys decided this session (known or picked), so later sentences don't ask again. */
  handled: string[];
  markedKnown: number;
  skipped: number;
  coverage: number;
  knownAll: number;
  tooHard: number;
  cardIds: string[];
  costUsd: number;
  error?: string;
}

/** At most this many sentences per session: a haul you'll actually review. */
export const MAX_MINE = 10;

const state = (s: SessionRow) => s.analysis as MineState;

async function put(s: SessionRow, st: MineState, status?: SessionRow['status']): Promise<SessionRow> {
  const next: SessionRow = { ...s, analysis: st, status: status ?? s.status, updatedAt: Date.now() };
  await db.sessions.put(next);
  return next;
}

export async function mineSessions(): Promise<SessionRow[]> {
  return db.sessions.where('tool').equals('mine').reverse().sortBy('startedAt');
}

export function checkText(text: string): string | undefined {
  const persian = tokenise(text).filter((t) => t.isPersian).length;
  if (persian < 5) return 'Paste some Persian text first: a transcript, an article or a chat.';
  return undefined;
}

/** Step 1, local and instant: find the sentences worth mining. The text stays on this device. */
export async function createMine(input: { text: string; title?: string; url?: string }, known?: Set<string>): Promise<SessionRow> {
  const text = normalise(input.text.trim());
  const k = known ?? (await knownKeys());
  const { picks, knownAll, tooHard } = rankSentences(text, k);
  const now = Date.now();
  const id = ulid(now);
  const title = input.title?.trim() || text.slice(0, 40);
  const url = input.url?.trim();
  await db.content.put({ id, kind: 'article', title, register: 'spoken', text, status: 'started', ...(url ? { url } : {}),
    coverage: { at: now, knownShare: coverage(text, k), unknownKeys: [...new Set(picks.flatMap((p) => p.fresh.map((f) => f.key)))] } });
  const st: MineState = {
    stage: picks.length ? 'picking' : 'done', title, items: picks, at: 0, picks: [], handled: [], markedKnown: 0, skipped: 0,
    coverage: coverage(text, k), knownAll, tooHard, cardIds: [], costUsd: 0, ...(url ? { url } : {}),
  };
  const row: SessionRow = { id, tool: 'mine', startedAt: now, status: 'captured', input: id, analysis: st, updatedAt: now, wordCount: tokenise(text).length };
  await db.sessions.put(row);
  return row;
}

/** New words still open in a sentence, after what was decided earlier this session. */
export function openWords(st: MineState, i: number): Word[] {
  const h = new Set(st.handled);
  return st.items[i]?.fresh.filter((w) => !h.has(w.key)) ?? [];
}

/** Next sentence with something still new in it, or -1. */
export function nextIndex(st: MineState, from: number): number {
  for (let i = from; i < st.items.length; i++) if (openWords(st, i).length) return i;
  return -1;
}

export type Decision = { kind: 'mine'; targets: string[] } | { kind: 'known' } | { kind: 'skip' };

/**
 * One tap on the sentence on screen. Mine it: the chosen words become targets and the rest are
 * marked known. Know them all: every open word is marked known. Skip: nothing is recorded.
 */
export async function decide(s: SessionRow, d: Decision): Promise<SessionRow> {
  const st = { ...state(s) };
  const open = openWords(st, st.at);
  if (d.kind === 'mine') {
    const targets = open.filter((w) => d.targets.includes(w.key));
    const rest = open.filter((w) => !d.targets.includes(w.key));
    if (targets.length) st.picks = [...st.picks, { i: st.at, targets }];
    await markKnown(rest);
    st.markedKnown += rest.length;
    st.handled = [...st.handled, ...open.map((w) => w.key)];
  } else if (d.kind === 'known') {
    await markKnown(open);
    st.markedKnown += open.length;
    st.handled = [...st.handled, ...open.map((w) => w.key)];
  } else {
    st.skipped++;
  }
  const next = nextIndex(st, st.at + 1);
  st.at = next < 0 ? st.items.length : next;
  if (next < 0 || st.picks.length >= MAX_MINE) st.stage = st.picks.length ? 'glossing' : 'done';
  return put(s, st);
}

/** Stop picking early. */
export async function finishPicking(s: SessionRow): Promise<SessionRow> {
  const st = state(s);
  return put(s, { ...st, stage: st.picks.length ? 'glossing' : 'done' });
}

export function glossInput(st: MineState): string {
  const lines = st.picks.map((p, n) => `${n}. ${st.items[p.i]!.fa}\n   targets: ${p.targets.map((t) => t.form).join('، ')}`);
  return `<sentences>\n${lines.join('\n')}\n</sentences>`;
}

/** Build the cards from Claude's glosses. Pure, so it's tested without the API. */
export function buildCards(st: MineState, out: MineOut, sessionId: string, existing: Set<string>, now = Date.now()): { cards: CardRow[]; learning: { cardId: string; words: (Word & { gloss: string; lemma: string })[] }[] } {
  const cards: CardRow[] = [];
  const learning: { cardId: string; words: (Word & { gloss: string; lemma: string })[] }[] = [];
  const seen = new Set(existing);
  out.items.forEach((item, n) => {
    const pick = st.picks[item.i] ?? st.picks[n];
    if (!pick) return;
    const original = st.items[pick.i]!.fa;
    const fa = normalise(item.spoken || original);
    if (seen.has(key(fa))) return;
    seen.add(key(fa));
    const targets = item.targets.length ? item.targets : pick.targets.map((t) => ({ word: t.form, inSpoken: t.form, lemma: t.form, gloss: '', tr: '' }));
    const id = `lab-${ulid(now + n)}`;
    const card: CardRow = {
      id, fa, en: item.en, tr: item.tr, kind: 'sentence',
      note: targets.map((t) => `${normalise(t.inSpoken)} = ${t.gloss}`).join(' · '),
      words: [...new Set([...pick.targets.map((t) => t.key), ...targets.map((t) => key(t.inSpoken))])],
      source: { tool: 'mine', sessionId, at: now, ...(st.url ? { url: st.url } : {}), note: st.title },
      tags: ['mine', ...targets.map((t) => `cloze:${normalise(t.inSpoken)}`)],
      fsrs: newFsrs(now), ladder: 'new', useCount: 0, suspended: false, createdAt: now + n, updatedAt: now + n,
    };
    if (item.register === 'formal' && key(original) !== key(fa)) card.formal = original;
    cards.push(card);
    learning.push({
      cardId: id,
      words: pick.targets.map((t, j) => ({ ...t, gloss: targets[j]?.gloss ?? '', lemma: normalise(targets[j]?.lemma ?? t.form) })),
    });
  });
  return { cards, learning };
}

/** Step 2: one cheap Claude call (Haiku) glosses every picked sentence, then the cards are saved. */
export async function glossAndSave(s: SessionRow, settings: Settings): Promise<SessionRow> {
  const st = state(s);
  try {
    const r = await parse({ route: 'extract', tool: 'mine', settings, system: MINE_SYSTEM, schema: MineOut, input: glossInput(st) });
    const { cards, learning } = buildCards(st, r.data, s.id, await existingKeys());
    await db.cards.bulkPut(cards);
    for (const l of learning) await markLearning(l.words, l.cardId);
    const done: MineState = { ...st, stage: 'done', cardIds: cards.map((c) => c.id), costUsd: st.costUsd + r.costUsd };
    delete done.error;
    await recordMetric('mine.sentences', cards.length, { tool: 'mine', sessionId: s.id });
    await recordMetric('mine.newWords', learning.reduce((n, l) => n + l.words.length, 0), { tool: 'mine', sessionId: s.id });
    await recordMetric('mine.coverage', Math.round(st.coverage * 100), { tool: 'mine', sessionId: s.id });
    await setHabit(8, true, londonDate());
    return put(s, done, 'done');
  } catch (e) {
    return put(s, { ...st, error: e instanceof Error ? e.message : String(e) }, 'failed');
  }
}

/** Finish a session that made no cards (nothing new, or everything known): still counts as reading. */
export async function closeEmpty(s: SessionRow): Promise<SessionRow> {
  const st = state(s);
  if (st.markedKnown + st.skipped >= 5) await setHabit(8, true, londonDate());
  await recordMetric('mine.coverage', Math.round(st.coverage * 100), { tool: 'mine', sessionId: s.id });
  return put(s, { ...st, stage: 'done' }, 'done');
}

// ---------- review ----------

export interface Part { text: string; gap: boolean }

/** The sentence split around its target words, for a cloze. Matches by key, so ZWNJ and clitics don't matter. */
export function clozeParts(fa: string, forms: string[]): Part[] {
  const targets = forms.map((f) => key(f).replace(/\s+/g, '')).filter(Boolean);
  const isGap = (k: string) => targets.some((t) => k === t || (k.startsWith(t) && k.length - t.length <= 3 && t.length >= 2));
  const parts: Part[] = [];
  let last = 0;
  for (const t of tokenise(fa)) {
    if (!t.isPersian || !isGap(t.key)) continue;
    if (t.start > last) parts.push({ text: fa.slice(last, t.start), gap: false });
    parts.push({ text: fa.slice(t.start, t.end), gap: true });
    last = t.end;
  }
  if (last < fa.length) parts.push({ text: fa.slice(last), gap: false });
  return parts.length ? parts : [{ text: fa, gap: false }];
}

export const clozeForms = (c: CardRow) => c.tags.filter((t) => t.startsWith('cloze:')).map((t) => t.slice(6));

export async function review(c: CardRow, grade: Grade, ms: number, now = Date.now()): Promise<CardRow> {
  return gradeCard(c, grade, ms, 'mine', now);
}

/** After a review round: the share recalled, and habit 2 once 10 or more cards were reviewed. */
export async function saveReviewRound(grades: Grade[]): Promise<void> {
  if (!grades.length) return;
  await recordMetric('mine.reviewed', grades.length, { tool: 'mine' });
  await recordMetric('mine.recall', Math.round((100 * grades.filter((g) => g > 1).length) / grades.length), { tool: 'mine' });
  if (grades.length >= 10) await setHabit(2, true, londonDate());
}

/** A short text written for this app (not copied from anywhere), to try the mode on first run. */
export const SAMPLE = `دیروز با دوستم رفتیم یه کافه‌ی جدید نزدیک میدون. منوش خیلی مفصل بود، ولی قیمت‌هاش یه کم سرسام‌آور بود.
من یه قهوه‌ی دمی سفارش دادم که طعمش واقعاً بی‌نظیر بود. گارسونش خیلی خوش‌برخورد بود و کلی باهامون گپ زد.
دوستم گفت این کافه پاتوق دانشجوهای هنره. آخرش قرار گذاشتیم هفته‌ی بعد دوباره بریم.
حیف شد که جای پارک پیدا نکردیم و کلی پیاده رفتیم.`;
