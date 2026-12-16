import { db } from '../db/schema';
import { londonDate } from '../db/id';
import { metricSeries } from '../db/repos';
import { streak } from '../metrics/streak';
import { p1000Progress } from '../srs/p1000';
import type { SessionRow } from '../db/types';
import type { Measures } from './defs';

/**
 * A Persian 1000 phrase counts as known once it's past the learning steps: Leitner box ≥ 1 in the
 * old format, or FSRS state 2 (review) when the deck stores FSRS state as a 4th entry.
 */
export function phrasesKnown(progress: Record<string, unknown>): number {
  let n = 0;
  for (const c of Object.values(progress)) {
    if (!Array.isArray(c)) continue;
    const f = c[3] as { t?: number } | undefined;
    if (f && typeof f === 'object' && typeof f.t === 'number') { if (f.t === 2) n++; }
    else if (typeof c[0] === 'number' && c[0] >= 1) n++;
  }
  return n;
}

/** Which self-test monologue pass marks a finished self-test met (fluency plan, "Pass marks by phase"). */
export function passMarks(t: { durationSec?: number; wpm?: number; errorsPerMin?: number; maxPauseSec?: number }): number[] {
  const out: number[] = [];
  const wpm = t.wpm ?? 0;
  const epm = t.errorsPerMin ?? Infinity;
  if ((t.durationSec ?? 0) >= 170 && t.maxPauseSec !== undefined && t.maxPauseSec <= 5) out.push(1);
  if (wpm >= 60 && epm < 4) out.push(2);
  if (wpm >= 80) out.push(3);
  if (wpm >= 100 && epm < 2) out.push(4);
  return out;
}

const SPOKEN_TOOLS = new Set(['mirror', 'debrief', 'sara', 'shadow', 'say-it']);

/** Read every number the milestones need. All local: IndexedDB plus Persian 1000's localStorage. */
export async function measureAll(now = Date.now()): Promise<Measures> {
  const m: Measures = {};

  const days = (await db.habits.toArray()).filter((d) => Object.keys(d.done).length).map((d) => d.date);
  m.streak = streak(days, londonDate(now)).days;

  const known = phrasesKnown(p1000Progress());
  if (known) m.phrases = known;

  const used = await db.cards.where('ladder').equals('active').count();
  if (used) m.used = used;

  // Whole-session medians only (per-form rows carry a `form` tag).
  const verbTimes = (await metricSeries('verbs.medianMs')).filter((r) => !r.tags?.form && r.value > 0).map((r) => r.value);
  if (verbTimes.length) m.verbs = Math.min(...verbTimes);

  const wpm = (await metricSeries('speech.wpm')).filter((r) => r.tool === 'mirror').map((r) => r.value);
  if (wpm.length) m.pace = Math.max(...wpm);

  const sessions: SessionRow[] = await db.sessions.toArray();
  const spokenSec = sessions.filter((s) => SPOKEN_TOOLS.has(s.tool) && s.status !== 'failed')
    .reduce((n, s) => n + (s.durationSec ?? 0), 0);
  if (spokenSec) m.speaking = spokenSec / 60;

  const words = (await metricSeries('write.words')).reduce((n, r) => n + r.value, 0);
  if (words) m.writing = words;

  const tests = new Set<number>();
  for (const s of sessions.filter((x) => x.tool === 'mirror' && x.mode === 'self-test' && x.status === 'done')) {
    const pauses = await db.metrics.where('sessionId').equals(s.id).filter((r) => r.name === 'speech.maxPauseSec').toArray();
    for (const p of passMarks({
      durationSec: s.durationSec, wpm: s.metrics?.wpm, errorsPerMin: s.metrics?.errorsPerMin,
      maxPauseSec: pauses.length ? Math.max(...pauses.map((r) => r.value)) : undefined,
    })) tests.add(p);
  }
  if (tests.size) m.tests = [...tests].sort();

  return m;
}
