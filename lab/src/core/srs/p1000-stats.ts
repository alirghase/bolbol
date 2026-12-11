import type { P1000Card } from './p1000';

/** Leitner intervals Persian 1000 used before FSRS; a box still says roughly how strong an old card is. */
const INT = [0, 1, 3, 7, 16, 35, 90, 180];
const DAY = 864e5;
/** Anki's line between young and mature: an interval (here FSRS stability) of 21 days. */
export const MATURE_DAYS = 21;

export interface DeckStats {
  total: number;
  /** Not started yet. */
  fresh: number;
  /** In their 1-minute and 10-minute steps, or just forgotten. */
  learning: number;
  /** Reviewing, stability under 21 days. */
  young: number;
  /** Reviewing, stability of 21 days or more. */
  mature: number;
  dueToday: number;
  dueTomorrow: number;
  /** How each started phrase was last answered (phrases last seen before FSRS aren't counted). */
  last: { again: number; hard: number; good: number; easy: number };
}

/** Local midnight of a "day number" (days since 1970 of the local calendar date, as index.html stores it). */
export function dayStart(n: number): number {
  const u = new Date(n * DAY);
  return new Date(u.getUTCFullYear(), u.getUTCMonth(), u.getUTCDate()).getTime();
}

function dayNum(at: number): number {
  const d = new Date(at);
  return Math.floor(Date.UTC(d.getFullYear(), d.getMonth(), d.getDate()) / DAY);
}

/** Core-set phrases have ids starting c- (Persian 1000 core.json, 754 phrases). */
export const isCore = (id: string): boolean => id.startsWith('c-');

/** Counts for the Me tab's phrase dashboard, from Persian 1000's saved progress. */
export function deckStats(ids: string[], progress: Record<string, P1000Card>, now = Date.now()): DeckStats {
  const today = dayNum(now);
  const endToday = dayStart(today + 1);
  const endTomorrow = dayStart(today + 2);
  const out: DeckStats = { total: ids.length, fresh: 0, learning: 0, young: 0, mature: 0, dueToday: 0, dueTomorrow: 0, last: { again: 0, hard: 0, good: 0, easy: 0 } };
  for (const id of ids) {
    const c = progress[id];
    if (!c) { out.fresh++; continue; }
    const f = c[3];
    const learning = f ? f.t === 1 || f.t === 3 : c[0] <= 0;
    const stability = f ? f.s : INT[c[0]] ?? 0;
    if (learning) out.learning++;
    else if (stability >= MATURE_DAYS) out.mature++;
    else out.young++;
    const due = f ? f.due : dayStart(c[1]);
    if (due < endToday) out.dueToday++;
    else if (due < endTomorrow) out.dueTomorrow++;
    if (f?.g === 1) out.last.again++;
    else if (f?.g === 2) out.last.hard++;
    else if (f?.g === 3) out.last.good++;
    else if (f?.g === 4) out.last.easy++;
  }
  return out;
}
