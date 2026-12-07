import { db } from '../db/schema';
import { ulid } from '../db/id';
import type { CardRow, ToolSlug } from '../db/types';
import { fsrsReview, type Grade } from './fsrs';

/**
 * Reviewing Bolbol's own cards with FSRS. Tools pick which cards (by source tool or kind); this
 * stores the new state and the review row the same way for all of them.
 */

export const NEW_PER_DAY = 10;

/** Cards due now from one source tool, oldest due first; new cards capped so a big haul isn't a wall. */
export async function dueCards(tool: ToolSlug, now = Date.now(), newCap = NEW_PER_DAY): Promise<CardRow[]> {
  const all = (await db.cards.where('source.tool').equals(tool).toArray()).filter((c) => !c.suspended && c.fsrs.due <= now);
  const seen = all.filter((c) => c.fsrs.reps > 0).sort((a, b) => a.fsrs.due - b.fsrs.due);
  const fresh = all.filter((c) => c.fsrs.reps === 0).sort((a, b) => a.createdAt - b.createdAt).slice(0, newCap);
  return [...seen, ...fresh];
}

/** Ladder after a review: a card seen once is 'seen', one recalled with stability ≥ 21 days is 'recognised'. */
function ladderAfter(card: CardRow, stability: number): CardRow['ladder'] {
  if (card.ladder === 'active' || card.ladder === 'retired') return card.ladder;
  return stability >= 21 ? 'recognised' : 'seen';
}

export async function gradeCard(card: CardRow, grade: Grade, ms: number, tool: ToolSlug, now = Date.now()): Promise<CardRow> {
  const before = card.fsrs;
  const fsrs = await fsrsReview(before, grade, now);
  const next: CardRow = { ...card, fsrs, ladder: ladderAfter(card, fsrs.stability), updatedAt: now };
  await db.transaction('rw', db.cards, db.reviews, async () => {
    await db.cards.put(next);
    await db.reviews.add({
      id: ulid(now), cardId: card.id, at: now, rating: grade, elapsedMs: Math.round(ms),
      stateBefore: before.state, stability: fsrs.stability, difficulty: fsrs.difficulty, tool,
    });
  });
  return next;
}
