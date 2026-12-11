import { db } from '../db/schema';
import type { Settings } from '../db/settings';
import { redact } from '../privacy/redact';
import { learnerContext, type ContextError } from './focus';

const DAY = 86_400_000;

/**
 * learnerContext() for the tools: loads the last 28 days of errors plus retired ones from Dexie and
 * hides names before anything goes into a prompt. Goes into <weekly_focus>, which every correcting
 * prompt already reads. Falls back to the exam's list if the table can't be read.
 */
export async function learnerFocus(settings: Pick<Settings, 'weeklyFocus' | 'redactNames' | 'friendName'>, date: string, now = Date.now()): Promise<string[]> {
  if (settings.weeklyFocus.length) return [...settings.weeklyFocus];
  let rows: ContextError[] = [];
  try {
    const recent = await db.errors.where('at').above(now - 28 * DAY).toArray();
    const retired = await db.errors.where('retiredAt').above(0).toArray();
    rows = [...recent, ...retired];
  } catch {
    rows = [];
  }
  const hide = (t: string) => redact(t, settings.redactNames, settings.friendName).text;
  const safe = rows.map((e) => ({ ...e, wrong: hide(e.wrong), right: hide(e.right) }));
  return learnerContext(date, safe, now);
}
