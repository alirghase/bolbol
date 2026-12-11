import { db, EXPORT_TABLES } from './schema';
import { DEFAULT_SETTINGS } from './settings';
import { londonDate, ulid } from './id';
// ---------- settings ----------
export async function loadSettings() {
    const row = await db.settings.get('settings');
    return { ...DEFAULT_SETTINGS, ...(row?.value ?? {}), keys: { ...(row?.value.keys ?? {}) } };
}
export async function saveSettings(patch) {
    const next = { ...(await loadSettings()), ...patch };
    await db.settings.put({ key: 'settings', value: next });
    return next;
}
// ---------- metrics ----------
export async function recordMetric(name, value, opts) {
    const row = { id: ulid(), at: opts.at ?? Date.now(), name, value, tool: opts.tool };
    if (opts.sessionId)
        row.sessionId = opts.sessionId;
    if (opts.tags)
        row.tags = opts.tags;
    await db.metrics.add(row);
    return row;
}
export async function metricSeries(name, sinceMs = 0) {
    return db.metrics.where('[name+at]').between([name, sinceMs], [name, Infinity]).toArray();
}
export async function habitDay(date = londonDate()) {
    return (await db.habits.get(date)) ?? { date, done: {} };
}
export async function setHabit(n, done, date = londonDate()) {
    await db.transaction('rw', db.habits, db.metrics, async () => {
        const day = await habitDay(date);
        if (done)
            day.done[n] = Date.now();
        else
            delete day.done[n];
        await db.habits.put(day);
        await recordMetric(`habit.${n}.done`, done ? 1 : 0, { tool: 'manual', tags: { date } });
    });
}
export async function exportAll() {
    const tables = {};
    for (const t of EXPORT_TABLES)
        tables[t] = await db.table(t).toArray();
    const s = await loadSettings();
    tables.settings = [{ key: 'settings', value: { ...s, keys: {}, keyChecks: undefined } }]; // never export keys
    return { app: 'bolbol', version: 1, exportedAt: Date.now(), tables };
}
/** Merge by primary key; the row with the newer updatedAt (or at) wins. Keys are never imported. */
export async function importAll(file) {
    if (file.app !== 'bolbol')
        throw new Error('This is not a Bolbol export.');
    let n = 0;
    for (const t of EXPORT_TABLES) {
        const rows = (file.tables[t] ?? []);
        const table = db.table(t);
        const pk = table.schema.primKey.keyPath;
        for (const row of rows) {
            const existing = (await table.get(row[pk]));
            const stamp = (r) => Number(r.updatedAt ?? r.at ?? 0);
            if (!existing || stamp(row) >= stamp(existing)) {
                await table.put(row);
                n++;
            }
        }
    }
    return n;
}
export async function deleteEverything() {
    await db.delete();
    await db.open();
}
