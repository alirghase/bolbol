import { beforeEach, describe, expect, it } from 'vitest';
import { db, rawDb } from '../db/schema';
import { saveSettings, loadSettings, setHabit } from '../db/repos';
import { syncOnce, toRemote } from './engine';
/** The server's rules in memory: keep an incoming record if its mt is at least the stored one. */
class FakeServer {
    rows = new Map();
    seq = 0;
    pushes = [];
    async push(rows) {
        this.pushes.push(rows);
        for (const r of rows) {
            const k = `${r.tbl}:${r.id}`;
            const cur = this.rows.get(k);
            if (!cur || r.mt >= cur.mt)
                this.rows.set(k, { ...structuredClone(r), seq: ++this.seq });
        }
    }
    async pull(after, limit) {
        return [...this.rows.values()].filter((r) => r.seq > after).sort((a, b) => a.seq - b.seq).slice(0, limit).map((r) => structuredClone(r));
    }
    get(tbl, id) { return this.rows.get(`${tbl}:${id}`); }
}
class MemP1000 {
    s;
    constructor(s = null) {
        this.s = s;
    }
    read() { return this.s ? structuredClone(this.s) : null; }
    write(s) { this.s = structuredClone(s); }
}
const card = (id, fa, updatedAt) => ({
    id, fa, en: 'x', kind: 'phrase', words: [], source: { tool: 'manual' }, tags: [],
    fsrs: { due: 0, stability: 0, difficulty: 0, state: 0, reps: 0, lapses: 0 }, ladder: 'new', useCount: 0, suspended: false,
    createdAt: updatedAt, updatedAt,
});
/** A fresh device: wipe this browser's database (the server keeps its copy). */
async function newDevice() {
    await db.delete();
    await db.open();
}
beforeEach(newDevice);
describe('change tracking', () => {
    it('queues every kind of write to a synced table', async () => {
        await db.cards.put(card('a', 'سلام', 1));
        await db.cards.update('a', { en: 'hi' });
        await setHabit(1, true); // a transaction over habits + metrics
        await db.cards.put(card('b', 'خوبی', 1));
        await db.cards.where('id').equals('b').delete();
        const out = await rawDb.outbox.toArray();
        const keys = out.map((o) => o.k);
        expect(keys).toContain('cards:a');
        expect(keys.some((k) => k.startsWith('habits:'))).toBe(true);
        expect(keys.some((k) => k.startsWith('metrics:'))).toBe(true);
        expect(out.find((o) => o.k === 'cards:b')?.del).toBe(true);
    });
    it('does not queue rows written by sync itself, or audio', async () => {
        await rawDb.cards.put(card('a', 'سلام', 1));
        await db.audio.put({ sessionId: 's', blob: new Blob(['x']), mime: 'audio/webm', at: 1, marks: [] });
        expect(await rawDb.outbox.count()).toBe(0);
    });
});
describe('sync', () => {
    it('uploads existing local data the first time, with its own timestamps, and never the keys', async () => {
        await rawDb.cards.put(card('a', 'سلام', 111));
        await saveSettings({ keys: { anthropic: 'sk-ant-secret' }, friendName: 'Sara' });
        const server = new FakeServer();
        const r = await syncOnce(server, new MemP1000());
        expect(r.pushed).toBeGreaterThanOrEqual(2);
        expect(server.get('cards', 'a')?.mt).toBe(111);
        expect(JSON.stringify([...server.rows.values()])).not.toContain('sk-ant-secret');
        expect(await rawDb.outbox.count()).toBe(0);
    });
    it('merges two devices: newer change per record wins, nothing is lost', async () => {
        const server = new FakeServer();
        // Phone: cards a (newer here) and b.
        await rawDb.cards.bulkPut([card('a', 'phone', 200), card('b', 'only on phone', 100)]);
        await syncOnce(server, new MemP1000());
        // Mac: its own older copy of a, and c.
        await newDevice();
        await rawDb.cards.bulkPut([card('a', 'mac', 150), card('c', 'only on mac', 100)]);
        await syncOnce(server, new MemP1000());
        expect((await db.cards.get('a'))?.fa).toBe('phone');
        expect((await db.cards.toArray()).map((c) => c.id).sort()).toEqual(['a', 'b', 'c']);
        expect(server.get('cards', 'c')).toBeDefined();
    });
    it('keeps an unpushed local change that is newer than the pulled one', async () => {
        const server = new FakeServer();
        await server.push([{ tbl: 'cards', id: 'a', mt: 100, deleted: false, data: card('a', 'old', 100) }]);
        await rawDb.syncMeta.put({ key: 'offered', value: true });
        await db.cards.put(card('a', 'new', 200)); // queued with mt = now
        await syncOnce(server, new MemP1000());
        expect((await db.cards.get('a'))?.fa).toBe('new');
        expect((server.get('cards', 'a')?.data).fa).toBe('new');
    });
    it('sends deletes and applies them on the other device', async () => {
        const server = new FakeServer();
        await db.cards.put(card('a', 'x', 1));
        await syncOnce(server, new MemP1000());
        await db.cards.delete('a');
        await syncOnce(server, new MemP1000());
        expect(server.get('cards', 'a')?.deleted).toBe(true);
        await newDevice();
        await rawDb.cards.put(card('a', 'x', 1));
        await rawDb.syncMeta.put({ key: 'offered', value: true });
        await syncOnce(server, new MemP1000());
        expect(await db.cards.get('a')).toBeUndefined();
    });
    it("keeps this device's keys and transcriber when settings arrive from another", async () => {
        const server = new FakeServer();
        await saveSettings({ dailyNew: 7, transcriber: 'azure' });
        await syncOnce(server, new MemP1000());
        await newDevice();
        await saveSettings({ keys: { anthropic: 'sk-mac' }, transcriber: 'bridge', dailyNew: 20 });
        await rawDb.syncMeta.put({ key: 'offered', value: true });
        await rawDb.outbox.clear(); // this device's settings are older than the phone's
        await syncOnce(server, new MemP1000());
        const s = await loadSettings();
        expect(s.dailyNew).toBe(7);
        expect(s.keys.anthropic).toBe('sk-mac');
        expect(s.transcriber).toBe('bridge');
    });
    it('never uploads the real names behind redactions', () => {
        const t = { id: 't', sessionId: 's', provider: 'openai', model: 'm', language: 'fa', speakers: [], segments: [], redactions: [{ placeholder: '[P1]', original: 'Sara' }] };
        expect(JSON.stringify(toRemote('transcripts', t))).not.toContain('Sara');
    });
    it("merges the phrase screen's progress per phrase and per day", async () => {
        const server = new FakeServer();
        const phone = new MemP1000({
            cards: { 'c-1': [3, 0, 0, { s: 5, d: 5, t: 2, r: 3, l: 0, due: 9e12, last: 2000 }], 'c-2': [1, 0, 0, { s: 1, d: 5, t: 2, r: 1, l: 0, due: 9e12, last: 1000 }] },
            days: { '2026-12-10': 12 }, intro: {},
        });
        await syncOnce(server, phone);
        await newDevice();
        const mac = new MemP1000({
            cards: { 'c-1': [2, 0, 0, { s: 3, d: 5, t: 2, r: 2, l: 0, due: 9e12, last: 1500 }], 'c-3': [1, 0, 0, { s: 1, d: 5, t: 2, r: 1, l: 0, due: 9e12, last: 3000 }] },
            days: { '2026-12-10': 4, '2026-12-11': 9 }, intro: {},
        });
        await syncOnce(server, mac);
        expect(mac.s?.cards['c-1']?.[3]?.last).toBe(2000); // phone reviewed it later
        expect(Object.keys(mac.s?.cards ?? {}).sort()).toEqual(['c-1', 'c-2', 'c-3']);
        expect(mac.s?.days).toEqual({ '2026-12-10': 12, '2026-12-11': 9 });
        // Next phone sync picks up the Mac's phrase and day.
        await syncOnce(server, phone);
        expect(phone.s?.cards['c-3']).toBeDefined();
        expect(phone.s?.days['2026-12-11']).toBe(9);
    });
    it('a second sync with no changes moves nothing', async () => {
        const server = new FakeServer();
        await db.cards.put(card('a', 'x', 1));
        await syncOnce(server, new MemP1000());
        const r = await syncOnce(server, new MemP1000());
        expect(r).toMatchObject({ pushed: 0, changed: 0 });
    });
});
