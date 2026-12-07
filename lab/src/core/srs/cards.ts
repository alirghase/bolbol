import { db } from '../db/schema';
import { ulid } from '../db/id';
import type { CardRow, FsrsState, SourceRef } from '../db/types';
import { key, tokenise } from '../fa';
import type { CardDraft } from '../claude/schemas';

/** A new, unreviewed FSRS state. The scheduler brick maps this onto ts-fsrs cards. */
export function newFsrs(now = Date.now()): FsrsState {
  return { due: now, stability: 0, difficulty: 0, state: 0, reps: 0, lapses: 0 };
}

/** Content-word keys of a Persian phrase, for the lexicon and Use-It. */
export function wordKeys(fa: string): string[] {
  return [...new Set(tokenise(fa).filter((t) => t.isPersian).flatMap((t) => t.keys))];
}

/** Keys of every card the learner has (Bolbol cards plus any extra keys given, e.g. Persian 1000). */
export async function existingKeys(extra: string[] = []): Promise<Set<string>> {
  const all = await db.cards.toArray();
  return new Set([...all.map((c) => key(c.fa)), ...extra.map(key)]);
}

/** Drop drafts whose fa.key already exists, then cap, keeping fix cards first (Debrief rule). */
export function dedupeDrafts<T extends { fa: string; kind: string }>(drafts: T[], existing: Set<string>, cap: number): T[] {
  const seen = new Set(existing);
  const out: T[] = [];
  const ordered = [...drafts.filter((d) => d.kind === 'fix'), ...drafts.filter((d) => d.kind !== 'fix')];
  for (const d of ordered) {
    const k = key(d.fa);
    if (!k || seen.has(k)) continue;
    seen.add(k);
    out.push(d);
    if (out.length >= cap) break;
  }
  return out;
}

export function cardFromDraft(d: CardDraft, source: SourceRef, now = Date.now()): CardRow {
  const row: CardRow = {
    id: `lab-${ulid(now)}`, fa: d.fa, en: d.en, kind: d.kind, words: d.words.length ? d.words.map(key) : wordKeys(d.fa),
    source, tags: [source.tool], fsrs: newFsrs(now), ladder: 'new', useCount: 0, suspended: false, createdAt: now, updatedAt: now,
  };
  if (d.formal) row.formal = d.formal;
  if (d.tr) row.tr = d.tr;
  if (d.note) row.note = d.note;
  if (d.wrong) row.wrong = d.wrong;
  return row;
}

/** The fix card that teaches an error: its `wrong` equals or contains the error's wrong words. */
export function cardForError(cards: CardRow[], wrong: string): string | undefined {
  const w = key(wrong);
  if (!w) return undefined;
  const fixes = cards.filter((c) => c.wrong);
  return (fixes.find((c) => key(c.wrong!) === w) ?? fixes.find((c) => ` ${key(c.wrong!)} `.includes(` ${w} `)))?.id;
}
