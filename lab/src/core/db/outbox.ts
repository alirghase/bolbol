import type { DBCore, DBCoreMutateRequest, DBCoreTable, DBCoreTransaction, Middleware } from 'dexie';

/**
 * Change tracking for sync (docs/core/sync.md, D-38).
 *
 * A Dexie DBCore middleware: every write to a synced table also writes `{k: 'table:id', mt}` to the
 * `outbox` table, in the same transaction, so a change can't be committed without being queued.
 * Tools keep writing to `db` as before and never think about sync.
 *
 * The sync engine applies records pulled from the server through `rawDb`, a second connection to
 * the same database without this middleware, so pulled rows are not queued to be pushed back.
 */

/** Tables that sync between devices. Not audio or ttsCache (blobs stay on the device, privacy rule 1). */
export const SYNC_TABLES = [
  'cards', 'reviews', 'lexicon', 'errors', 'sessions', 'transcripts', 'metrics', 'usage', 'content', 'apiLog',
  'habits', 'glosses', 'settings',
] as const;
export type SyncTable = (typeof SYNC_TABLES)[number];

/** One queued local change. `k` is `${table}:${id}`; `mt` is when it happened (ms). */
export interface OutboxRow { k: string; tbl: string; id: string; mt: number; del?: true }

let listener: (() => void) | undefined;
/** Called after any local change is queued (core/sync schedules a push from it). */
export function onOutbox(fn: (() => void) | undefined) { listener = fn; }

const SYNCED = new Set<string>(SYNC_TABLES);

export const outboxKey = (tbl: string, id: string) => `${tbl}:${id}`;

/** IDs an add/put/delete request touches. */
function keysOf(table: DBCoreTable, req: Exclude<DBCoreMutateRequest, { type: 'deleteRange' }>): unknown[] {
  if (req.keys) return req.keys;
  if (req.type === 'delete') return [];
  if (req.type === 'put' && req.updates) return req.updates.keys;
  const extract = table.schema.primaryKey.extractKey;
  return extract ? req.values.map(extract) : [];
}

export const outboxMiddleware: Middleware<{ stack: 'dbcore' } & DBCore> = {
  stack: 'dbcore',
  name: 'bolbol-outbox',
  create(down: DBCore): Partial<DBCore> {
    return {
      ...down,
      // Widen every read-write transaction that touches a synced table so the outbox write can join it.
      transaction(stores: string[], mode, options): DBCoreTransaction {
        const widen = mode === 'readwrite' && !stores.includes('outbox') && stores.some((s) => SYNCED.has(s));
        return down.transaction(widen ? [...stores, 'outbox'] : stores, mode, options);
      },
      table(name: string): DBCoreTable {
        const table = down.table(name);
        if (!SYNCED.has(name)) return table;
        return {
          ...table,
          // No async/await here: Dexie tracks its transaction through its own promises, and a native
          // await would lose it. Everything chains on the promises Dexie returns.
          mutate(req: DBCoreMutateRequest) {
            const run = (keys: unknown[]) => table.mutate(req).then((res) => {
              const ok = keys.filter((_, i) => !(i in res.failures));
              if (!ok.length) return res;
              const mt = Date.now();
              const del = req.type === 'delete' || req.type === 'deleteRange';
              const values: OutboxRow[] = ok.map((id) => {
                const row: OutboxRow = { k: outboxKey(name, String(id)), tbl: name, id: String(id), mt };
                if (del) row.del = true;
                return row;
              });
              return down.table('outbox').mutate({ type: 'put', trans: req.trans, values }).then(() => {
                listener?.();
                return res;
              });
            });
            if (req.type !== 'deleteRange') return run(keysOf(table, req));
            // A range delete (e.g. table.clear()) names no keys: look them up first.
            return table.query({ trans: req.trans, values: false, query: { index: table.schema.primaryKey, range: req.range } })
              .then((r) => run(r.result));
          },
        };
      },
    };
  },
};
