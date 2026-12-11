import { rawDb } from '../db/schema';
import { SYNC_TABLES, outboxKey } from '../db/outbox';
/**
 * Offline-first sync (docs/core/sync.md, D-38).
 *
 * Every synced row is one record on the server, keyed by table and id. Local writes are queued in
 * `outbox` with the time they happened (`mt`). A sync pushes the outbox, then pulls everything the
 * server has changed since the last pull. Per record, the newer change wins (last write wins): the
 * server keeps an incoming record only if its `mt` is at least the stored one, and a pulled record
 * is applied unless this device holds a newer unpushed change.
 *
 * Persian 1000's phrase screen keeps its progress in localStorage, not IndexedDB, so it is synced
 * here too: one record per phrase (newer review wins) and one per day count (higher count wins).
 */
const PUSH_BATCH = 200;
const PULL_PAGE = 500;
/** Re-read the last few server changes each pull, in case two pushes committed out of order. */
const REWIND = 50;
const DEXIE_TABLES = new Set(SYNC_TABLES);
// ---------- per-table shaping ----------
/** Settings that belong to this device: never uploaded, kept when settings arrive from another one. */
const DEVICE_ONLY = ['keys', 'keyChecks', 'transcriber', 'bridgeUrl', 'bridgeToken'];
/** What a row looks like on the server. Keys and the names behind redactions never leave the device. */
export function toRemote(tbl, row) {
    if (tbl === 'settings') {
        const value = { ...row.value };
        for (const k of DEVICE_ONLY)
            delete value[k];
        return { ...row, value };
    }
    if (tbl === 'transcripts') {
        const { redactions: _drop, ...rest } = row;
        return rest;
    }
    return row;
}
/** A pulled row merged with this device's private fields. */
export function fromRemote(tbl, data, local) {
    if (tbl === 'settings') {
        const mine = (local?.value ?? {});
        const value = { ...data.value };
        for (const k of DEVICE_ONLY)
            if (k in mine)
                value[k] = mine[k];
        if (!('keys' in value))
            value.keys = {};
        return { ...data, value };
    }
    if (tbl === 'transcripts')
        return { ...data, redactions: local?.redactions ?? [] };
    return data;
}
/** When a row last changed, from its own fields: used once, when a device first joins sync. */
export function stamp(tbl, row) {
    const n = (v) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
    if (tbl === 'habits')
        return Math.max(0, ...Object.values((row.done ?? {})).map(n));
    if (tbl === 'lexicon')
        return Math.max(n(row.lastProduced), n(row.firstSeen));
    if (tbl === 'usage')
        return Math.max(0, ...(row.uses ?? []).map((u) => n(u.at)));
    return n(row.updatedAt) || n(row.at) || n(row.createdAt) || n(row.startedAt);
}
const same = (a, b) => JSON.stringify(a) === JSON.stringify(b);
const P1000_KEY = 'p1000-progress';
export const localP1000 = {
    read() {
        try {
            const s = JSON.parse(localStorage.getItem(P1000_KEY) ?? 'null');
            return s ? { ...s, cards: s.cards ?? {}, days: s.days ?? {}, intro: s.intro ?? {} } : null;
        }
        catch {
            return null;
        }
    },
    write(s) {
        localStorage.setItem(P1000_KEY, JSON.stringify(s));
    },
};
const DAY = 864e5;
/** A phrase's last review (ms), or for pre-FSRS cards the start of its due day. */
export function phraseMt(c) {
    return c[3]?.last ?? c[3]?.due ?? c[1] * DAY;
}
/** Record kinds for the phrase screen: phrase cards, reviews per day, new phrases per day. */
const P1000_TABLES = { p1000: 'cards', p1000days: 'days', p1000intro: 'intro' };
const isP1000 = (t) => t in P1000_TABLES;
const emptySnap = () => ({ p1000: {}, p1000days: {}, p1000intro: {} });
function p1000Mt(tbl, value) {
    // Day counts only grow on a device, so the count itself orders them: the higher count wins.
    return tbl === 'p1000' ? phraseMt(value) : Number(value) || 0;
}
// ---------- meta ----------
async function getMeta(key, fallback) {
    return (await rawDb.syncMeta.get(key))?.value ?? fallback;
}
const setMeta = (key, value) => rawDb.syncMeta.put({ key, value });
export async function lastSyncAt() {
    return getMeta('lastSync', undefined);
}
export const pendingCount = () => rawDb.outbox.count();
// ---------- steps ----------
/** First sync on this device: queue every existing row with its own timestamp, so nothing is lost. */
async function offerLocalData() {
    if (await getMeta('offered', false))
        return;
    for (const t of SYNC_TABLES) {
        const table = rawDb.table(t);
        const pk = table.schema.primKey.keyPath;
        await rawDb.transaction('rw', table, rawDb.outbox, async () => {
            const rows = (await table.toArray());
            const queued = new Set((await rawDb.outbox.where('k').startsWith(`${t}:`).primaryKeys()));
            const add = [];
            for (const row of rows) {
                const id = String(row[pk]);
                const k = outboxKey(t, id);
                if (!queued.has(k))
                    add.push({ k, tbl: t, id, mt: stamp(t, row) });
            }
            await rawDb.outbox.bulkPut(add);
        });
    }
    await setMeta('offered', true);
}
/** Queue phrase-screen changes made since the last sync. */
async function scanP1000(store) {
    const s = store.read();
    if (!s)
        return;
    const snap = await getMeta('p1000snap', emptySnap());
    const add = [];
    for (const [tbl, field] of Object.entries(P1000_TABLES)) {
        for (const [id, v] of Object.entries((s[field] ?? {}))) {
            const mt = p1000Mt(tbl, v);
            if (snap[tbl][id] !== mt)
                add.push({ k: outboxKey(tbl, id), tbl, id, mt });
        }
    }
    if (add.length)
        await rawDb.outbox.bulkPut(add);
}
async function outgoing(e, p1000) {
    if (isP1000(e.tbl)) {
        const v = p1000?.[P1000_TABLES[e.tbl]]?.[e.id];
        // The phrase screen has no deletes; a reset there is not pushed (the server copy wins it back).
        return v === undefined ? null : { tbl: e.tbl, id: e.id, mt: e.mt, deleted: false, data: v };
    }
    if (!DEXIE_TABLES.has(e.tbl))
        return null;
    const row = e.del ? undefined : (await rawDb.table(e.tbl).get(e.id));
    if (!row)
        return { tbl: e.tbl, id: e.id, mt: e.mt, deleted: true, data: null };
    return { tbl: e.tbl, id: e.id, mt: e.mt, deleted: false, data: toRemote(e.tbl, row) };
}
async function push(remote, store) {
    const queue = await rawDb.outbox.orderBy('mt').toArray();
    if (!queue.length)
        return 0;
    const p1000 = store.read();
    let pushed = 0;
    for (let i = 0; i < queue.length; i += PUSH_BATCH) {
        const chunk = queue.slice(i, i + PUSH_BATCH);
        const rows = (await Promise.all(chunk.map((e) => outgoing(e, p1000)))).filter((r) => !!r);
        if (rows.length)
            await remote.push(rows);
        pushed += rows.length;
        // Clear what was sent, unless it changed again meanwhile (then it goes next time).
        await rawDb.transaction('rw', rawDb.outbox, rawDb.syncMeta, async () => {
            const snap = await getMeta('p1000snap', emptySnap());
            for (const e of chunk) {
                const cur = await rawDb.outbox.get(e.k);
                if (cur?.mt === e.mt)
                    await rawDb.outbox.delete(e.k);
                if (isP1000(e.tbl))
                    snap[e.tbl][e.id] = e.mt;
            }
            await setMeta('p1000snap', snap);
        });
    }
    return pushed;
}
/** Applies pulled records; returns how many changed something on this device. */
async function apply(recs, store) {
    let changed = 0;
    const dexie = recs.filter((r) => DEXIE_TABLES.has(r.tbl));
    const phrases = recs.filter((r) => isP1000(r.tbl));
    if (dexie.length) {
        const tables = [...new Set(dexie.map((r) => r.tbl))];
        await rawDb.transaction('rw', [...tables, 'outbox'], async () => {
            for (const r of dexie) {
                const k = outboxKey(r.tbl, r.id);
                const pending = await rawDb.outbox.get(k);
                if (pending && pending.mt > r.mt)
                    continue; // this device's newer change wins and goes up next push
                const table = rawDb.table(r.tbl);
                const local = (await table.get(r.id));
                if (r.deleted) {
                    if (local) {
                        await table.delete(r.id);
                        changed++;
                    }
                }
                else {
                    const next = fromRemote(r.tbl, r.data, local);
                    if (!same(local, next)) {
                        await table.put(next);
                        changed++;
                    }
                }
                if (pending)
                    await rawDb.outbox.delete(k);
            }
        });
    }
    if (phrases.length) {
        const s = store.read() ?? { cards: {}, days: {}, intro: {} };
        let dirty = false;
        await rawDb.transaction('rw', rawDb.outbox, rawDb.syncMeta, async () => {
            const snap = await getMeta('p1000snap', emptySnap());
            for (const r of phrases) {
                const tbl = r.tbl;
                const k = outboxKey(tbl, r.id);
                const pending = await rawDb.outbox.get(k);
                const map = s[P1000_TABLES[tbl]];
                const localMt = map[r.id] === undefined ? -1 : p1000Mt(tbl, map[r.id]);
                if ((pending && pending.mt > r.mt) || localMt > r.mt || r.deleted)
                    continue;
                if (!same(map[r.id], r.data)) {
                    map[r.id] = r.data;
                    dirty = true;
                    changed++;
                }
                snap[tbl][r.id] = r.mt;
                if (pending)
                    await rawDb.outbox.delete(k);
            }
            await setMeta('p1000snap', snap);
        });
        if (dirty)
            store.write(s);
    }
    return changed;
}
async function pull(remote, store) {
    let cursor = await getMeta('cursor', 0);
    let after = Math.max(0, cursor - REWIND);
    let pulled = 0;
    let changed = 0;
    for (;;) {
        const recs = await remote.pull(after, PULL_PAGE);
        if (!recs.length)
            break;
        changed += await apply(recs, store);
        pulled += recs.length;
        after = recs[recs.length - 1].seq;
        cursor = Math.max(cursor, after);
        await setMeta('cursor', cursor);
        if (recs.length < PULL_PAGE)
            break;
    }
    return { pulled, changed };
}
/** One full sync: offer local data (first time only), push this device's changes, pull the rest. */
export async function syncOnce(remote, store = localP1000) {
    await offerLocalData();
    await scanP1000(store);
    const pushed = await push(remote, store);
    const { pulled, changed } = await pull(remote, store);
    await setMeta('lastSync', Date.now());
    return { pushed, pulled, changed };
}
/** Forget this device's sync position (after signing out), so the next sign-in starts clean. */
export async function resetSyncState() {
    await rawDb.syncMeta.clear();
}
