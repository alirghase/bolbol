import { db } from '../db';
import { londonDate } from '../db/id';

/**
 * Progress against your own baseline (missions plan, build 2, D-45). The Daily Three is the same scored
 * 3-minute telling every day, so it is the ruler. The baseline is the median of Daily Three days 3–7
 * (days 1–2 are warm-up). The noise band is how much your score moves when nothing has changed: the larger
 * of the day-to-day spread across those five days and the gap between a telling and its same-day retell.
 * Pass marks are a straight line from the baseline to the June targets (100 words a minute, under 3 errors
 * a minute, no English). Inside the noise band is "on track"; a miss is only ever a retake, never a fail.
 */

export type MetricKey = 'wpm' | 'epm' | 'english';

export const TARGETS: Record<MetricKey, { label: string; june: number; higherIsBetter: boolean; floor: number; unit: string }> = {
  wpm: { label: 'Words a minute', june: 100, higherIsBetter: true, floor: 3, unit: '' },
  epm: { label: 'Errors a minute', june: 3, higherIsBetter: false, floor: 0.3, unit: '' },
  english: { label: 'English words a minute', june: 0, higherIsBetter: false, floor: 0.2, unit: '' },
};

export const JUNE = '2027-06-09';
export const BASELINE_DAYS = 7;
/** Test days: the 9th of each month, then the re-sit. */
export const CHECKS = ['2027-01-09', '2027-02-09', '2027-03-09', '2027-04-09', '2027-05-09', JUNE];

/** One Daily Three telling. */
export interface Telling { date: string; at: number; wpm: number; epm?: number; english?: number; retell?: boolean }

/** One day's score: its first telling (a retell the same day only measures noise). */
export interface DayScore { date: string; wpm: number; epm?: number; english?: number }

export function median(xs: number[]): number {
  const v = [...xs].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
}

/** Median absolute deviation, scaled to be comparable with a standard deviation. */
export function spread(xs: number[]): number {
  if (xs.length < 2) return 0;
  const m = median(xs);
  return 1.4826 * median(xs.map((x) => Math.abs(x - m)));
}

export function days(tellings: Telling[]): DayScore[] {
  const by = new Map<string, Telling>();
  for (const t of [...tellings].filter((x) => !x.retell).sort((a, b) => a.at - b.at)) if (!by.has(t.date)) by.set(t.date, t);
  return [...by.values()].sort((a, b) => a.date.localeCompare(b.date)).map(({ date, wpm, epm, english }) => ({ date, wpm, ...(epm !== undefined ? { epm } : {}), ...(english !== undefined ? { english } : {}) }));
}

export interface Line { key: MetricKey; base: number; band: number; from: string }

export type Baseline =
  | { ready: false; days: number; need: number }
  | { ready: true; from: string; lines: Partial<Record<MetricKey, Line>> };

/** The baseline and noise band from the first 7 Daily Three days. */
export function baseline(tellings: Telling[]): Baseline {
  const ds = days(tellings);
  if (ds.length < BASELINE_DAYS) return { ready: false, days: ds.length, need: BASELINE_DAYS - ds.length };
  const win = ds.slice(2, BASELINE_DAYS);
  const from = win.at(-1)!.date;
  const lines: Partial<Record<MetricKey, Line>> = {};
  for (const key of Object.keys(TARGETS) as MetricKey[]) {
    const vals = win.map((d) => d[key]).filter((x): x is number => x !== undefined);
    if (vals.length < 3) continue; // e.g. English needs word timings: no line until there are enough
    // Run-to-run: a telling against its retell on the same day.
    const pairs = tellings.filter((t) => t.retell).map((r) => {
      const first = tellings.find((t) => !t.retell && t.date === r.date);
      return first && first[key] !== undefined && r[key] !== undefined ? Math.abs(first[key]! - r[key]!) : undefined;
    }).filter((x): x is number => x !== undefined);
    const band = Math.max(spread(vals), pairs.length ? median(pairs) : 0, TARGETS[key].floor);
    lines[key] = { key, base: median(vals), band, from };
  }
  return { ready: true, from, lines };
}

function daysBetween(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** The pass mark on a date: a straight line from your baseline to June's target (never asking for worse than your baseline). */
export function markOn(l: Line, date: string): number {
  const t = TARGETS[l.key];
  const goal = t.higherIsBetter ? Math.max(t.june, l.base) : Math.min(t.june, l.base);
  const total = daysBetween(l.from, JUNE);
  const k = Math.min(1, Math.max(0, daysBetween(l.from, date) / total));
  return l.base + (goal - l.base) * k;
}

export type Verdict = 'ahead' | 'on-track' | 'retake';

/** Better than the line by more than the noise band: ahead. Within it: on track. Worse: a retake, never a fail. */
export function verdict(l: Line, value: number, date: string): { verdict: Verdict; mark: number } {
  const mark = markOn(l, date);
  const better = TARGETS[l.key].higherIsBetter ? value - mark : mark - value;
  return { verdict: better > l.band ? 'ahead' : better >= -l.band ? 'on-track' : 'retake', mark };
}

export function nextCheck(date: string): string {
  return CHECKS.find((d) => d >= date) ?? JUNE;
}

/** Daily Three tellings from the metrics table (story = a day's telling, retell = its retell). */
export async function dailyThrees(): Promise<Telling[]> {
  const names = new Set(['speech.wpm', 'speech.errorsPerMin', 'speech.englishPerMin']);
  const rows = (await db.metrics.where('tool').equals('mirror').toArray())
    .filter((m) => names.has(m.name) && (m.tags?.mode === 'story' || m.tags?.mode === 'retell') && m.sessionId);
  const by = new Map<string, Telling>();
  for (const m of rows) {
    const t = by.get(m.sessionId!) ?? { date: londonDate(m.at), at: m.at, wpm: 0, ...(m.tags?.mode === 'retell' ? { retell: true } : {}) };
    if (m.name === 'speech.wpm') t.wpm = m.value;
    if (m.name === 'speech.errorsPerMin') t.epm = m.value;
    if (m.name === 'speech.englishPerMin') t.english = m.value;
    t.at = Math.min(t.at, m.at);
    by.set(m.sessionId!, t);
  }
  return [...by.values()].filter((t) => t.wpm > 0);
}
