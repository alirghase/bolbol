import { db } from '../db/schema';
import { londonDate } from '../db/id';
import { recordMetric, setHabit } from '../db/repos';
import type { CardRow, UsageDayRow } from '../db';
import { newFsrs, wordKeys } from './cards';
import { loadP1000, p1000Progress, type P1000Phrase } from './p1000';

/**
 * Use-It Tracker, the light half (docs/tools/04-use-it-tracker.md): today's 3 phrases and
 * recording uses. Kept apart from detection (verb tables, Claude) so the Today screen stays small.
 */

export type Where = UsageDayRow['uses'][number]['where'];
export interface Phrase { id: string; fa: string; en: string; tr?: string | undefined; cat?: string | undefined; kind: CardRow['kind'] }

// ---------- today's 3 ----------

/** A seeded shuffle so the day's pick is the same on every open. */
function seeded(seed: string): () => number {
  let h = 2166136261;
  for (const c of seed) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return () => {
    h = Math.imul(h ^ (h >>> 15), 2246822507) ^ Math.imul(h ^ (h >>> 13), 3266489909);
    return ((h >>>= 0) % 1_000_000) / 1_000_000;
  };
}

export const p1000CardId = (id: string) => `p1000-${id}`;

/** Candidates: Bolbol phrase/fix cards not yet active, plus Persian 1000 phrases you've passed at least once. */
async function candidates(): Promise<{ phrase: Phrase; score: number }[]> {
  const cards = (await db.cards.toArray()).filter((c) => (c.kind === 'phrase' || c.kind === 'fix') && !c.suspended && c.ladder !== 'active' && c.ladder !== 'retired');
  const have = new Set(cards.map((c) => c.id));
  const now = Date.now();
  const out: { phrase: Phrase; score: number }[] = cards.map((c) => ({
    phrase: { id: c.id, fa: c.fa, en: c.en, tr: c.tr, cat: c.cat ?? c.source.tool, kind: c.kind },
    score: 0.3 * (c.source.tool === 'debrief' || c.source.tool === 'daftar' || c.source.tool === 'sara' ? 1 : 0.3)
      + 0.1 * Math.max(0, 1 - (now - c.createdAt) / (30 * 86_400_000))
      + 0.4 * 0.5,
  }));
  const progress = p1000Progress();
  const p1000 = await loadP1000().catch(() => [] as P1000Phrase[]);
  const seen = p1000.filter((p) => (progress[p.id]?.[0] ?? 0) >= 2);
  // On a new device, start from the core set's most useful phrases.
  const pool = seen.length >= 10 ? seen : p1000.filter((p) => p.rank !== undefined).sort((a, b) => a.rank! - b.rank!).slice(0, 60);
  const done = new Set((await db.cards.where('ladder').anyOf('active', 'retired').toArray()).map((c) => c.id));
  for (const p of pool) {
    const id = p1000CardId(p.id);
    if (have.has(id) || done.has(id)) continue;
    out.push({ phrase: { id, fa: p.fa, en: p.en, tr: p.tr, cat: p.cat, kind: 'phrase' }, score: 0.4 * (p.rank ? Math.max(0, 1 - p.rank / 1000) : 0.5) + 0.3 * 0.3 });
  }
  return out;
}

/** Pick with diversity: no two from the same category, at most one fix. */
export function pickThree(cands: { phrase: Phrase; score: number }[], seed: string, exclude: string[] = []): Phrase[] {
  const rnd = seeded(seed);
  const ranked = cands.filter((c) => !exclude.includes(c.phrase.id)).map((c) => ({ ...c, s: c.score + rnd() * 0.25 })).sort((a, b) => b.s - a.s);
  const out: Phrase[] = [];
  const cats = new Set<string>();
  const words = new Set<string>();
  let fixes = 0;
  for (const { phrase } of ranked) {
    if (phrase.cat && cats.has(phrase.cat)) continue;
    // Three different things to say: no shared content word (زنگ نزد / چرا زنگ نزدی).
    const ws = wordKeys(phrase.fa).filter((w) => w.length > 2);
    if (ws.some((w) => words.has(w))) continue;
    for (const w of ws) words.add(w);
    if (phrase.kind === 'fix' && fixes >= 1) continue;
    out.push(phrase);
    if (phrase.cat) cats.add(phrase.cat);
    if (phrase.kind === 'fix') fixes++;
    if (out.length === 3) break;
  }
  return out;
}

/** Make sure a picked Persian 1000 phrase has a card row, so its uses can be counted. */
async function ensureCard(p: Phrase): Promise<void> {
  if (await db.cards.get(p.id)) return;
  const now = Date.now();
  await db.cards.put({
    id: p.id, fa: p.fa, en: p.en, ...(p.tr ? { tr: p.tr } : {}), ...(p.cat ? { cat: p.cat } : {}), kind: 'phrase', words: wordKeys(p.fa), source: { tool: 'p1000' }, tags: ['p1000'],
    fsrs: newFsrs(now), ladder: 'recognised', useCount: 0, suspended: false, createdAt: now, updatedAt: now,
  });
}

/** Today's 3, picked once per London day and then kept (acceptance criterion 1). */
export async function todaysThree(date = londonDate()): Promise<{ day: UsageDayRow; phrases: (Phrase & { used: boolean })[] }> {
  let day = await db.usage.get(date);
  if (!day) {
    const picked = pickThree(await candidates(), date);
    for (const p of picked) await ensureCard(p);
    day = { date, cardIds: picked.map((p) => p.id), uses: [] };
    await db.usage.put(day);
  }
  const cards = await db.cards.bulkGet(day.cardIds);
  const usedIds = new Set(day.uses.map((u) => u.cardId));
  const phrases = cards.filter((c): c is CardRow => !!c).map((c) => ({ id: c.id, fa: c.fa, en: c.en, tr: c.tr, cat: c.cat, kind: c.kind, used: usedIds.has(c.id) }));
  return { day, phrases };
}

/** Swap one of today's phrases for another (not one already shown today). */
export async function swap(cardId: string, date = londonDate()): Promise<void> {
  const day = await db.usage.get(date);
  if (!day) return;
  const keep = day.cardIds.filter((id) => id !== cardId);
  const keepCards = (await db.cards.bulkGet(keep)).filter((c): c is CardRow => !!c);
  const cands = (await candidates()).filter((c) => !keepCards.some((k) => k.cat && k.cat === c.phrase.cat));
  const [next] = pickThree(cands, `${date}:${day.cardIds.join(',')}`, [...day.cardIds, ...(day.swapped ?? [])]);
  if (!next) return;
  await ensureCard(next);
  await db.usage.put({ ...day, cardIds: day.cardIds.map((id) => (id === cardId ? next.id : id)), swapped: [...(day.swapped ?? []), cardId] });
}

// ---------- recording uses ----------

export interface Use { cardId: string; where: Where; evidence?: string; sessionId?: string; auto: boolean; correct: boolean }

/** Count uses; promote to active after 3 correct uses in ≥ 2 places (criterion 5). */
export async function recordUses(uses: Use[], date = londonDate()): Promise<void> {
  if (!uses.length) return;
  const now = Date.now();
  await db.transaction('rw', [db.usage, db.cards, db.metrics, db.habits], async () => {
    const day = (await db.usage.get(date)) ?? { date, cardIds: [], uses: [] };
    for (const u of uses) {
      // Manual ticks: one per phrase per day. Auto uses: one per phrase per session.
      if (!u.auto && day.uses.some((x) => x.cardId === u.cardId && !x.auto)) continue;
      if (u.auto && day.uses.some((x) => x.cardId === u.cardId && x.sessionId === u.sessionId)) continue;
      day.uses.push({ ...u, at: now });
      const card = await db.cards.get(u.cardId);
      if (!card || !u.correct) continue;
      const useCount = card.useCount + 1;
      const all = (await db.usage.toArray()).filter((d) => d.date !== date).flatMap((d) => d.uses).concat(day.uses);
      const places = new Set(all.filter((x) => x.cardId === card.id && x.correct !== false).map((x) => x.where));
      const ladder = useCount >= 3 && places.size >= 2 ? 'active' : card.ladder === 'new' || card.ladder === 'seen' ? 'recognised' : card.ladder;
      await db.cards.put({ ...card, useCount, lastUsedAt: now, ladder, updatedAt: now });
    }
    await db.usage.put(day);
    const hits = new Set(day.uses.filter((x) => day.cardIds.includes(x.cardId)).map((x) => x.cardId)).size;
    const active = await db.cards.where('ladder').equals('active').count();
    await recordMetric('use.dailyHits', hits, { tool: 'use-it', tags: { date } });
    await recordMetric('use.activePhrases', active, { tool: 'use-it', tags: { date } });
    if (hits >= 1) await setHabit(3, true, date);
  });
}

