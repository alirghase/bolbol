import { signal } from '@preact/signals';
import { liveQuery } from 'dexie';
import { db, habitDay, londonDate, type Settings } from '../core/db';
import { newlyReached, toCelebrate, type Measures, type Step } from '../core/milestones/defs';
import { measureAll } from '../core/milestones/measure';
import { DEFAULT_NOTIFY, publish, syncNudges, type NotifySettings } from '../core/notify/ntfy';
import { settings, updateSettings } from './state';

/**
 * Watches progress and turns newly reached milestones into celebrations (and, if set up, phone
 * notifications). Runs on start, when the app comes back to the foreground, on every route
 * change, when Persian 1000 saves progress in another tab, and shortly after any write to the
 * tables milestones read. Everything stays on the device; only the ntfy messages leave it.
 */

/** Celebrations waiting to be shown, oldest first. */
export const celebrations = signal<Step[]>([]);
/** The last measurements, for the Milestones screen. */
export const measures = signal<Measures | null>(null);

type MilestoneSettings = NonNullable<Settings['milestones']>;

/** Milestone settings with defaults filled in. */
export function milestoneSettings(): MilestoneSettings {
  return { off: [], reached: {}, ...(settings.value.milestones ?? {}) };
}

export function notifySettings(): NotifySettings {
  return { ...DEFAULT_NOTIFY, ...(settings.value.notify ?? {}) };
}

/** Where a tap on a notification goes: this Bolbol, on its Milestones or Today screen. */
export function appLink(hash: string): string | undefined {
  if (typeof location === 'undefined' || !location.protocol.startsWith('http')) return undefined;
  return `${location.origin}${location.pathname}#${hash}`;
}

let running: Promise<void> | null = null;
let again = false;

/** Measure, celebrate anything new, and keep the evening nudge in line. Safe to call often. */
export function checkNow(): Promise<void> {
  if (running) { again = true; return running; }
  running = (async () => {
    try {
      do {
        again = false;
        await checkOnce();
      } while (again);
    } finally {
      running = null;
    }
  })();
  return running;
}

async function checkOnce(): Promise<void> {
  const m = await measureAll();
  measures.value = m;
  const ms = milestoneSettings();
  const fresh = newlyReached(m, ms.reached, ms.off);
  const now = Date.now();
  if (fresh.length || !ms.seeded) {
    const reached = { ...ms.reached, ...Object.fromEntries(fresh.map((s) => [s.id, now])) };
    await updateSettings({ milestones: { ...ms, reached, seeded: true } });
    // The first run on a device records what's already done without a fanfare.
    if (ms.seeded) {
      const best = toCelebrate(fresh);
      celebrations.value = [...celebrations.value, ...best];
      void notifyMilestones(best);
    }
  }
  await syncNudge();
}

async function notifyMilestones(steps: Step[]): Promise<void> {
  const n = notifySettings();
  if (!n.topic || !n.milestones || !steps.length) return;
  const click = appLink('/milestones');
  try {
    if (n.details) {
      for (const s of steps) await publish(n, { title: `آفرین! ${s.title}`, body: s.line, click });
    } else {
      await publish(n, { title: 'Bolbol · آفرین!', body: 'You reached a new milestone. Open Bolbol to see it.', click });
    }
  } catch (e) {
    console.warn('Milestone notification not sent:', e);
  }
}

/** Queue, move or cancel the evening nudges on ntfy. Quietly retries on the next check if offline. */
export async function syncNudge(): Promise<void> {
  const n = notifySettings();
  if (!n.topic && !(n.scheduled ?? []).length) return;
  const today = londonDate();
  const done = Object.keys((await habitDay(today)).done).length > 0;
  try {
    const next = await syncNudges(n, today, done, appLink('/today'));
    if (next) await updateSettings({ notify: { ...notifySettings(), scheduled: next } });
  } catch (e) {
    console.warn('Evening nudge not synced:', e);
  }
}

export function dismissCelebration(): void {
  celebrations.value = celebrations.value.slice(1);
}

let timer: ReturnType<typeof setTimeout> | undefined;
function soon(ms = 1200): void {
  clearTimeout(timer);
  timer = setTimeout(() => void checkNow(), ms);
}

let started = false;

/** Start watching (once, from main.tsx). */
export function watchMilestones(): void {
  if (started) return;
  started = true;
  soon(800);
  addEventListener('hashchange', () => soon());
  addEventListener('storage', (e) => { if (e.key === 'p1000-progress') soon(); });
  document.addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') soon(400); });
  // Any write to these tables (a habit ticked, a session saved, a card promoted) re-runs the check.
  let first = true;
  liveQuery(async () => {
    await Promise.all([db.habits.count(), db.metrics.count(), db.cards.count(), db.sessions.count()]);
  }).subscribe({
    next: () => { if (first) first = false; else soon(); },
    error: (e) => console.warn('Milestone watch stopped:', e),
  });
}
