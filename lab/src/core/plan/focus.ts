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
