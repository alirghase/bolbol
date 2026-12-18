import { rawDb } from '../db/schema';
import { SYNC_TABLES, outboxKey, type OutboxRow } from '../db/outbox';
import type { Settings } from '../db/settings';
import type { P1000Card } from '../srs/p1000';
import type { OutgoingRecord, Remote, RemoteRecord } from './remote';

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

const DEXIE_TABLES = new Set<string>(SYNC_TABLES);

// ---------- per-table shaping ----------

/** Settings that belong to this device: never uploaded, kept when settings arrive from another one. */
const DEVICE_ONLY = ['keys', 'keyChecks', 'shareClaudeKey', 'transcriber', 'bridgeUrl', 'bridgeToken'] as const;

type Row = Record<string, unknown>;

/** What a row looks like on the server. Keys and the names behind redactions never leave the device. */
export function toRemote(tbl: string, row: Row): Row {
  if (tbl === 'settings') {
    const value = { ...(row.value as Settings) } as Row;
    for (const k of DEVICE_ONLY) delete value[k];
    return { ...row, value };
  }
  if (tbl === 'transcripts') {
    const { redactions: _drop, ...rest } = row;
    return rest;
  }
  return row;
}

/** A pulled row merged with this device's private fields. */
export function fromRemote(tbl: string, data: Row, local: Row | undefined): Row {
  if (tbl === 'settings') {
    const mine = (local?.value ?? {}) as Row;
    const value = { ...(data.value as Row) };
    for (const k of DEVICE_ONLY) if (k in mine) value[k] = mine[k];
    if (!('keys' in value)) value.keys = {};
    return { ...data, value };
  }
  if (tbl === 'transcripts') return { ...data, redactions: (local?.redactions as unknown[] | undefined) ?? [] };
  return data;
}

/** When a row last changed, from its own fields: used once, when a device first joins sync. */
export function stamp(tbl: string, row: Row): number {
  const n = (v: unknown) => (typeof v === 'number' && Number.isFinite(v) ? v : 0);
  if (tbl === 'habits') return Math.max(0, ...Object.values((row.done ?? {}) as Record<string, number>).map(n));
  if (tbl === 'lexicon') return Math.max(n(row.lastProduced), n(row.firstSeen));
  if (tbl === 'usage') return Math.max(0, ...((row.uses ?? []) as { at: number }[]).map((u) => n(u.at)));
  return n(row.updatedAt) || n(row.at) || n(row.createdAt) || n(row.startedAt);
}

const same = (a: unknown, b: unknown) => JSON.stringify(a) === JSON.stringify(b);

// ---------- Persian 1000 (localStorage) ----------

export interface P1000State { cards: Record<string, P1000Card>; days: Record<string, number>; intro: Record<string, number>; settings?: unknown }
export interface P1000Store { read(): P1000State | null; write(s: P1000State): void }

const P1000_KEY = 'p1000-progress';
export const localP1000: P1000Store = {
  read() {
    try {
      const s = JSON.parse(localStorage.getItem(P1000_KEY) ?? 'null') as Partial<P1000State> | null;
      return s ? { ...s, cards: s.cards ?? {}, days: s.days ?? {}, intro: s.intro ?? {} } : null;
    } catch {
      return null;
    }
  },
  write(s) {
    localStorage.setItem(P1000_KEY, JSON.stringify(s));
  },
};

const DAY = 864e5;
/** A phrase's last review (ms), or for pre-FSRS cards the start of its due day. */
export function phraseMt(c: P1000Card): number {
  return c[3]?.last ?? c[3]?.due ?? c[1] * DAY;
}

/** Record kinds for the phrase screen: phrase cards, reviews per day, new phrases per day. */
const P1000_TABLES = { p1000: 'cards', p1000days: 'days', p1000intro: 'intro' } as const;
type P1000Table = keyof typeof P1000_TABLES;
const isP1000 = (t: string): t is P1000Table => t in P1000_TABLES;

/** What was last synced for each phrase record (its mt), so a scan can tell what changed. */
type Snap = Record<P1000Table, Record<string, number>>;
const emptySnap = (): Snap => ({ p1000: {}, p1000days: {}, p1000intro: {} });

function p1000Mt(tbl: P1000Table, value: unknown): number {
  // Day counts only grow on a device, so the count itself orders them: the higher count wins.
  return tbl === 'p1000' ? phraseMt(value as P1000Card) : Number(value) || 0;
}

// ---------- meta ----------

async function getMeta<T>(key: string, fallback: T): Promise<T> {
  return ((await rawDb.syncMeta.get(key))?.value as T | undefined) ?? fallback;
}
const setMeta = (key: string, value: unknown) => rawDb.syncMeta.put({ key, value });

export async function lastSyncAt(): Promise<number | undefined> {
  return getMeta<number | undefined>('lastSync', undefined);
}
export const pendingCount = () => rawDb.outbox.count();

// ---------- the Claude key (D-47) ----------

/**
 * The Claude key is the one key that follows the learner between devices: paste it once and every
 * signed-in device gets it. It travels as its own record (never inside settings, so the coach views
 * never see it), readable only by the account (RLS). The newest key wins. Switch it off per device
 * with `shareClaudeKey: false`. Other keys and the bridge pairing stay on their device.
 */
export const KEY_TBL = 'devicekey';
const KEY_ID = 'anthropic';
interface SentKey { key: string; at: number }

async function localSettings(): Promise<Settings | undefined> {
  return ((await rawDb.table('settings').get('settings')) as { value?: Settings } | undefined)?.value;
}

async function pushClaudeKey(remote: Remote): Promise<number> {
  const s = await localSettings();
  const key = s?.keys?.anthropic;
  if (!key || s?.shareClaudeKey === false) return 0;
  const sent = await getMeta<SentKey | undefined>('claudeKey', undefined);
  if (sent?.key === key) return 0;
  const at = Date.now();
  await remote.push([{ tbl: KEY_TBL, id: KEY_ID, mt: at, deleted: false, data: { key } }]);
  await setMeta('claudeKey', { key, at } satisfies SentKey);
  return 1;
}

async function applyClaudeKey(r: RemoteRecord): Promise<number> {
  const key = (r.data as { key?: unknown } | null)?.key;
  if (r.deleted || typeof key !== 'string' || !key) return 0;
  const sent = await getMeta<SentKey | undefined>('claudeKey', undefined);
  if (sent && sent.at >= r.mt) return 0;
  await setMeta('claudeKey', { key, at: r.mt } satisfies SentKey);
  const s = await localSettings();
  if (s?.shareClaudeKey === false || s?.keys?.anthropic === key) return 0;
  const value = { ...(s ?? {}), keys: { ...(s?.keys ?? {}), anthropic: key }, keyChecks: { ...(s?.keyChecks ?? {}), anthropic: undefined } };
  await rawDb.table('settings').put({ key: 'settings', value });
  return 1;
}

// ---------- steps ----------

/** First sync on this device: queue every existing row with its own timestamp, so nothing is lost. */
async function offerLocalData(): Promise<void> {
  if (await getMeta('offered', false)) return;
  for (const t of SYNC_TABLES) {
    const table = rawDb.table(t);
    const pk = table.schema.primKey.keyPath as string;
    await rawDb.transaction('rw', table, rawDb.outbox, async () => {
      const rows = (await table.toArray()) as Row[];
      const queued = new Set((await rawDb.outbox.where('k').startsWith(`${t}:`).primaryKeys()) as string[]);
      const add: OutboxRow[] = [];
      for (const row of rows) {
        const id = String(row[pk]);
        const k = outboxKey(t, id);
        if (!queued.has(k)) add.push({ k, tbl: t, id, mt: stamp(t, row) });
      }
      await rawDb.outbox.bulkPut(add);
    });
  }
  await setMeta('offered', true);
}

/** Queue phrase-screen changes made since the last sync. */
async function scanP1000(store: P1000Store): Promise<void> {
  const s = store.read();
  if (!s) return;
  const snap = await getMeta<Snap>('p1000snap', emptySnap());
  const add: OutboxRow[] = [];
  for (const [tbl, field] of Object.entries(P1000_TABLES) as [P1000Table, keyof P1000State][]) {
    for (const [id, v] of Object.entries((s[field] ?? {}) as Record<string, unknown>)) {
      const mt = p1000Mt(tbl, v);
      if (snap[tbl][id] !== mt) add.push({ k: outboxKey(tbl, id), tbl, id, mt });
    }
  }
  if (add.length) await rawDb.outbox.bulkPut(add);
}

async function outgoing(e: OutboxRow, p1000: P1000State | null): Promise<OutgoingRecord | null> {
  if (isP1000(e.tbl)) {
    const v = (p1000?.[P1000_TABLES[e.tbl]] as Record<string, unknown> | undefined)?.[e.id];
    // The phrase screen has no deletes; a reset there is not pushed (the server copy wins it back).
    return v === undefined ? null : { tbl: e.tbl, id: e.id, mt: e.mt, deleted: false, data: v };
  }
  if (!DEXIE_TABLES.has(e.tbl)) return null;
  const row = e.del ? undefined : ((await rawDb.table(e.tbl).get(e.id)) as Row | undefined);
  if (!row) return { tbl: e.tbl, id: e.id, mt: e.mt, deleted: true, data: null };
  return { tbl: e.tbl, id: e.id, mt: e.mt, deleted: false, data: toRemote(e.tbl, row) };
}

async function push(remote: Remote, store: P1000Store): Promise<number> {
  const queue = await rawDb.outbox.orderBy('mt').toArray();
  if (!queue.length) return 0;
  const p1000 = store.read();
  let pushed = 0;
  for (let i = 0; i < queue.length; i += PUSH_BATCH) {
    const chunk = queue.slice(i, i + PUSH_BATCH);
    const rows = (await Promise.all(chunk.map((e) => outgoing(e, p1000)))).filter((r): r is OutgoingRecord => !!r);
    if (rows.length) await remote.push(rows);
    pushed += rows.length;
    // Clear what was sent, unless it changed again meanwhile (then it goes next time).
    await rawDb.transaction('rw', rawDb.outbox, rawDb.syncMeta, async () => {
      const snap = await getMeta<Snap>('p1000snap', emptySnap());
      for (const e of chunk) {
        const cur = await rawDb.outbox.get(e.k);
        if (cur?.mt === e.mt) await rawDb.outbox.delete(e.k);
        if (isP1000(e.tbl)) snap[e.tbl][e.id] = e.mt;
      }
      await setMeta('p1000snap', snap);
    });
  }
  return pushed;
}

/** Applies pulled records; returns how many changed something on this device. */
async function apply(recs: RemoteRecord[], store: P1000Store): Promise<number> {
  let changed = 0;
  for (const r of recs) if (r.tbl === KEY_TBL && r.id === KEY_ID) changed += await applyClaudeKey(r);
  const dexie = recs.filter((r) => DEXIE_TABLES.has(r.tbl));
  const phrases = recs.filter((r) => isP1000(r.tbl));

  if (dexie.length) {
    const tables = [...new Set(dexie.map((r) => r.tbl))];
    await rawDb.transaction('rw', [...tables, 'outbox'], async () => {
      for (const r of dexie) {
        const k = outboxKey(r.tbl, r.id);
        const pending = await rawDb.outbox.get(k);
        if (pending && pending.mt > r.mt) continue; // this device's newer change wins and goes up next push
        const table = rawDb.table(r.tbl);
        const local = (await table.get(r.id)) as Row | undefined;
        if (r.deleted) {
          if (local) { await table.delete(r.id); changed++; }
        } else {
          const next = fromRemote(r.tbl, r.data as Row, local);
          if (!same(local, next)) { await table.put(next); changed++; }
        }
        if (pending) await rawDb.outbox.delete(k);
      }
    });
  }

  if (phrases.length) {
    const s = store.read() ?? { cards: {}, days: {}, intro: {} };
    let dirty = false;
    await rawDb.transaction('rw', rawDb.outbox, rawDb.syncMeta, async () => {
      const snap = await getMeta<Snap>('p1000snap', emptySnap());
      for (const r of phrases) {
        const tbl = r.tbl as P1000Table;
        const k = outboxKey(tbl, r.id);
        const pending = await rawDb.outbox.get(k);
        const map = s[P1000_TABLES[tbl]] as Record<string, unknown>;
        const localMt = map[r.id] === undefined ? -1 : p1000Mt(tbl, map[r.id]);
        if ((pending && pending.mt > r.mt) || localMt > r.mt || r.deleted) continue;
        if (!same(map[r.id], r.data)) { map[r.id] = r.data; dirty = true; changed++; }
        snap[tbl][r.id] = r.mt;
        if (pending) await rawDb.outbox.delete(k);
      }
      await setMeta('p1000snap', snap);
    });
    if (dirty) store.write(s);
  }
  return changed;
}

async function pull(remote: Remote, store: P1000Store): Promise<{ pulled: number; changed: number }> {
  let cursor = await getMeta('cursor', 0);
  let after = Math.max(0, cursor - REWIND);
  let pulled = 0;
  let changed = 0;
  for (;;) {
    const recs = await remote.pull(after, PULL_PAGE);
    if (!recs.length) break;
    changed += await apply(recs, store);
    pulled += recs.length;
    after = recs[recs.length - 1]!.seq;
    cursor = Math.max(cursor, after);
    await setMeta('cursor', cursor);
    if (recs.length < PULL_PAGE) break;
  }
  return { pulled, changed };
}

export interface SyncResult { pushed: number; pulled: number; changed: number }

/** One full sync: offer local data (first time only), push this device's changes, pull the rest. */
export async function syncOnce(remote: Remote, store: P1000Store = localP1000): Promise<SyncResult> {
  await offerLocalData();
  await scanP1000(store);
  const pushed = (await push(remote, store)) + (await pushClaudeKey(remote));
  const { pulled, changed } = await pull(remote, store);
  await setMeta('lastSync', Date.now());
  return { pushed, pulled, changed };
}

/** Forget this device's sync position (after signing out), so the next sign-in starts clean. */
export async function resetSyncState(): Promise<void> {
  await rawDb.syncMeta.clear();
}
