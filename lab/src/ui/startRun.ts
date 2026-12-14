import { signal } from '@preact/signals';
import { londonDate, setHabit } from '../core/db';
import { roundsFor, type Level, type Round, type RoundId } from '../core/plan/start';

/**
 * Today's Start run: which level you picked and which rounds are done or skipped. Kept on this device
 * (localStorage) because it only matters today; the habit ticks it sets are what sync.
 */
export interface RunState { date: string; level: Level; done: RoundId[]; skipped: RoundId[]; active: boolean }

const KEY = 'bolbol.start';

function load(): RunState | null {
  try {
    const r = JSON.parse(localStorage.getItem(KEY) ?? 'null') as RunState | null;
    return r && r.date === londonDate() ? r : null;
  } catch { return null; }
}

export const run = signal<RunState | null>(load());

function save(r: RunState | null) {
  run.value = r;
  if (r) localStorage.setItem(KEY, JSON.stringify(r)); else localStorage.removeItem(KEY);
}

/** Today's run (made fresh at the given level when there is none for today). */
export function today(level: Level): RunState {
  const r = load();
  return r ?? { date: londonDate(), level, done: [], skipped: [], active: false };
}

export function setLevel(level: Level, base: RunState) { save({ ...base, level }); }

export function rounds(r: RunState): Round[] { return roundsFor(r.date, r.level); }

/** The first round neither done nor skipped (auto-done ones count as done). */
export function current(r: RunState, auto: Set<RoundId> = new Set()): Round | undefined {
  return rounds(r).find((x) => !r.done.includes(x.id) && !r.skipped.includes(x.id) && !auto.has(x.id));
}

export function go(href: string) {
  if (href.startsWith('#')) location.hash = href.slice(1);
  else location.href = href; // the phrase deck is its own page under the app
}

/** Begin (or carry on) the run and open the current round. */
export function begin(r: RunState, auto: Set<RoundId>) {
  const next = { ...r, active: true };
  save(next);
  const c = current(next, auto);
  go(c ? c.href : '#/start');
}

/** Finish a round: tick its Today block, then open the next round (or the Start page when all are done). */
export async function finish(r: RunState, id: RoundId, auto: Set<RoundId>, open = true) {
  const rd = rounds(r).find((x) => x.id === id);
  const next: RunState = { ...r, active: true, done: [...new Set([...r.done, id])], skipped: r.skipped.filter((x) => x !== id) };
  save(next);
  if (rd?.habit) await setHabit(rd.habit, true, r.date);
  if (!open) return;
  const c = current(next, auto);
  go(c ? c.href : '#/start');
}

export function skip(r: RunState, id: RoundId, auto: Set<RoundId>) {
  const next: RunState = { ...r, active: true, skipped: [...new Set([...r.skipped, id])] };
  save(next);
  const c = current(next, auto);
  go(c ? c.href : '#/start');
}

/** Take a round back to not done (a mistaken tap). */
export function undo(r: RunState, id: RoundId) {
  save({ ...r, done: r.done.filter((x) => x !== id), skipped: r.skipped.filter((x) => x !== id) });
}

/** Mark the run as going (the Start bar shows) without moving: used when a round row is opened directly. */
export function activate(r: RunState) { save({ ...r, active: true }); }

export function pause(r: RunState) { save({ ...r, active: false }); }
