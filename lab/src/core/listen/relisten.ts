import { db } from '../db/schema';
import { londonDate } from '../db/id';
import type { ContentRow, ToolSlug } from '../db/types';
import { recordMetric } from '../db/repos';

/**
 * Next-day re-listen (Clip Miner, User flow 5): a clip drilled yesterday or earlier this week
 * comes back on Today, to hear at full speed with no text and rate how clear it was.
 */
export function relistenDue(rows: ContentRow[], now = Date.now()): ContentRow[] {
  const today = londonDate(now);
  const week = now - 7 * 86_400_000;
  return rows
    .filter((c) => (c.kind === 'clip' || c.kind === 'dialogue') && c.doneAt && !c.relisten && c.doneAt >= week && londonDate(c.doneAt) < today)
    .sort((a, b) => (a.doneAt ?? 0) - (b.doneAt ?? 0));
}

export async function dueRelistens(now = Date.now()): Promise<ContentRow[]> {
  return relistenDue(await db.content.where('kind').anyOf('clip', 'dialogue').toArray(), now);
}

/** The re-listen result: how clear it was at full speed with no text (metric listen.clarity, 1–5). */
export async function saveRelisten(contentId: string, clarity: 1 | 2 | 3 | 4 | 5, tool: ToolSlug, now = Date.now()): Promise<void> {
  await db.content.update(contentId, { relisten: { at: now, clarity } });
  await recordMetric('listen.clarity', clarity, { tool, sessionId: contentId });
}
