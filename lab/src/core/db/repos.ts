import { db, EXPORT_TABLES } from './schema';
import { DEFAULT_SETTINGS, type Settings } from './settings';
import { londonDate, ulid } from './id';
import type { MetricRow, ToolSlug } from './types';

// ---------- settings ----------

export async function loadSettings(): Promise<Settings> {
  const row = await db.settings.get('settings');
  return { ...DEFAULT_SETTINGS, ...(row?.value ?? {}), keys: { ...(row?.value.keys ?? {}) } };
}

export async function saveSettings(patch: Partial<Settings>): Promise<Settings> {
  const next = { ...(await loadSettings()), ...patch };
  await db.settings.put({ key: 'settings', value: next });
  return next;
}

// ---------- metrics ----------

export async function recordMetric(
  name: string, value: number, opts: { tool: ToolSlug; sessionId?: string; tags?: Record<string, string>; at?: number },
): Promise<MetricRow> {
  const row: MetricRow = { id: ulid(), at: opts.at ?? Date.now(), name, value, tool: opts.tool };
  if (opts.sessionId) row.sessionId = opts.sessionId;
  if (opts.tags) row.tags = opts.tags;
  await db.metrics.add(row);
  return row;
}

export async function metricSeries(name: string, sinceMs = 0): Promise<MetricRow[]> {
  return db.metrics.where('[name+at]').between([name, sinceMs], [name, Infinity]).toArray();
}

// ---------- habits ----------

/** 1–8: the first plan's habits; 9 debrief and 10 drill: the 26-week plan's blocks (core/plan/plan.ts dayFor). */
export type HabitNo = 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8 | 9 | 10;

export async function habitDay(date = londonDate()) {
  return (await db.habits.get(date)) ?? { date, done: {} };
}

export async function setHabit(n: HabitNo, done: boolean, date = londonDate()): Promise<void> {
  await db.transaction('rw', db.habits, db.metrics, async () => {
    const day = await habitDay(date);
    if (done) day.done[n] = Date.now();
    else delete day.done[n];
    await db.habits.put(day);
    await recordMetric(`habit.${n}.done`, done ? 1 : 0, { tool: 'manual', tags: { date } });
  });
}

// ---------- export / import ----------

export interface ExportFile { app: 'bolbol'; version: 1; exportedAt: number; tables: Record<string, unknown[]> }

export async function exportAll(): Promise<ExportFile> {
  const tables: Record<string, unknown[]> = {};
  for (const t of EXPORT_TABLES) tables[t] = await db.table(t).toArray();
  const s = await loadSettings();
  tables.settings = [{ key: 'settings', value: { ...s, keys: {}, keyChecks: undefined } }]; // never export keys
  return { app: 'bolbol', version: 1, exportedAt: Date.now(), tables };
}

/** Merge by primary key; the row with the newer updatedAt (or at) wins. Keys are never imported. */
export async function importAll(file: ExportFile): Promise<number> {
  if (file.app !== 'bolbol') throw new Error('This is not a Bolbol export.');
  let n = 0;
  for (const t of EXPORT_TABLES) {
    const rows = (file.tables[t] ?? []) as Record<string, unknown>[];
    const table = db.table(t);
    const pk = table.schema.primKey.keyPath as string;
    for (const row of rows) {
      const existing = (await table.get(row[pk] as string)) as Record<string, unknown> | undefined;
      const stamp = (r: Record<string, unknown>) => Number(r.updatedAt ?? r.at ?? 0);
      if (!existing || stamp(row) >= stamp(existing)) {
        await table.put(row);
        n++;
      }
    }
  }
  return n;
}

export async function deleteEverything(): Promise<void> {
  await db.delete();
  await db.open();
}
