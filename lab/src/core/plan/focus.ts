import type { ErrorRow } from '../db/types';
import { weekFor } from './plan';
import type { ErrorType } from '../fa/taxonomy';

/**
 * The speaking errors the placement exam found (11 Dec 2026), mapped to the error taxonomy so Me can
 * show whether they are going down. Comparatives (ـتر) have no type of their own yet, so they are not
 * counted here; adding one needs a taxonomy migration and prompt evals (docs/core/persian.md §7).
 */
export interface FocusError { id: string; label: string; types: ErrorType[]; week?: number }

export const FOCUS_ERRORS: FocusError[] = [
  { id: 'subjunctive', label: 'Subjunctive after می‌خوام، می‌تونم، باید', types: ['verb.subjunctive'], week: 1 },
  { id: 'ezafe', label: 'Ezafe order', types: ['ezafe.missing', 'ezafe.extra'], week: 2 },
  { id: 'place', label: 'Where you are: تو, not به', types: ['preposition'], week: 4 },
  { id: 'taarof', label: 'Taarof set phrases', types: ['pragmatics.taarof'], week: 11 },
  { id: 'english', label: 'Switching to English', types: ['lexical.english-fallback'] },
];

export interface FocusCount extends FocusError { recent: number; before: number }

const DAY = 86_400_000;

/** Errors of each focus type in the last `days` days and the `days` before that. Disputed rows don't count. */
export function focusCounts(errors: Pick<ErrorRow, 'type' | 'at' | 'disputed'>[], now: number, days = 14): FocusCount[] {
  const cut = now - days * DAY;
  const start = now - 2 * days * DAY;
  return FOCUS_ERRORS.map((f) => {
    const mine = errors.filter((e) => !e.disputed && f.types.includes(e.type) && e.at <= now);
    return { ...f, recent: mine.filter((e) => e.at > cut).length, before: mine.filter((e) => e.at > start && e.at <= cut).length };
  });
}

/** An error row as learnerContext needs it (works on synced rows too). */
export type ContextError = Pick<ErrorRow, 'type' | 'at' | 'wrong' | 'right' | 'disputed' | 'retiredAt'>;

/** Below this many recent errors the exam's list still fills the gaps (too little evidence yet). */
export const MIN_RECENT_ERRORS = 10;

/**
 * What the correcting tools press on, from the learner's own errors (adopted plan, 11 Dec 2026, build 1):
 * the Settings override if set; else this week's structure, then the top 3 error types of the last
 * `days` days (not disputed, not retired), each with one of the learner's own wrong → right pairs, then
 * structures that graduated (keep using, don't drill). While there are fewer than MIN_RECENT_ERRORS
 * recent errors, the placement exam's focus errors fill in, minus types already listed.
 * Pure: the caller loads the rows and redacts names (core/plan/learner.ts).
 */
export function learnerContext(date: string, errors: readonly ContextError[], now: number, override: readonly string[] = [], days = 14): string[] {
  if (override.length) return [...override];
  const cut = now - days * DAY;
  const w = weekFor(date);
  const out: string[] = [];
  if (w && !w.upcoming) out.push(`this week's structure: ${w.week.title} (${w.week.drill.what} e.g. ${w.week.drill.spoken})`);

  const recent = errors.filter((e) => !e.disputed && !e.retiredAt && e.at > cut && e.at <= now);
  const byType = new Map<ErrorType, ContextError[]>();
  for (const e of recent) byType.set(e.type, [...(byType.get(e.type) ?? []), e]);
  const top = [...byType.entries()]
    .sort((a, b) => b[1].length - a[1].length || Math.max(...b[1].map((e) => e.at)) - Math.max(...a[1].map((e) => e.at)))
    .slice(0, 3);
  for (const [type, rows] of top) {
    const latest = rows.reduce((a, b) => (b.at > a.at ? b : a));
    out.push(`my recent error, ${type} (${rows.length}× in ${days} days): I said «${latest.wrong}», right is «${latest.right}»`);
  }

  const listed = new Set(top.map(([t]) => t));
  const graduated = [...new Set(errors.filter((e) => e.retiredAt && e.retiredAt <= now).map((e) => e.type))].filter((t) => !listed.has(t));
  if (graduated.length) out.push(`graduated, keep using naturally but don't drill: ${graduated.join(', ')}`);

  if (recent.length < MIN_RECENT_ERRORS) {
    for (const f of FOCUS_ERRORS) if (!f.types.some((t) => listed.has(t))) out.push(`${f.types.join('/')}: ${f.label}`);
  }
  return out;
}

/**
 * What the correcting tools (Sara, Debrief, Daftar, Fluency Mirror) should press on: the learner's own
 * Settings choice if they set one, otherwise this week's structure from the plan plus the exam's errors.
 * Goes into <weekly_focus> / <learner_context>, which every prompt already reads.
 */
export function focusFor(date: string, override: readonly string[] = []): string[] {
  if (override.length) return [...override];
  const w = weekFor(date);
  const out: string[] = [];
  if (w && !w.upcoming) out.push(`this week's structure: ${w.week.title} (${w.week.drill.what} e.g. ${w.week.drill.spoken})`);
  for (const f of FOCUS_ERRORS) out.push(`${f.types.join('/')}: ${f.label}`);
  return out;
}
