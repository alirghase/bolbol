import { beforeEach, describe, expect, it } from 'vitest';
import { db, rawDb } from '../db/schema';
import { saveSettings, loadSettings, setHabit } from '../db/repos';
import type { CardRow, TranscriptRow } from '../db/types';
import { KEY_TBL, syncOnce, toRemote, type P1000State, type P1000Store } from './engine';
import type { OutgoingRecord, Remote, RemoteRecord } from './remote';

/** The server's rules in memory: keep an incoming record if its mt is at least the stored one. */
class FakeServer implements Remote {
  rows = new Map<string, RemoteRecord>();
  seq = 0;
  pushes: OutgoingRecord[][] = [];
  async push(rows: OutgoingRecord[]) {
    this.pushes.push(rows);
    for (const r of rows) {
      const k = `${r.tbl}:${r.id}`;
      const cur = this.rows.get(k);
      if (!cur || r.mt >= cur.mt) this.rows.set(k, { ...structuredClone(r), seq: ++this.seq });
    }
  }
  async pull(after: number, limit: number) {
    return [...this.rows.values()].filter((r) => r.seq > after).sort((a, b) => a.seq - b.seq).slice(0, limit).map((r) => structuredClone(r));
  }
  get(tbl: string, id: string) { return this.rows.get(`${tbl}:${id}`); }
}

class MemP1000 implements P1000Store {
  constructor(public s: P1000State | null = null) {}
  read() { return this.s ? structuredClone(this.s) : null; }
  write(s: P1000State) { this.s = structuredClone(s); }
}

const card = (id: string, fa: string, updatedAt: number): CardRow => ({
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
  it('uploads existing local data the first time, with its own timestamps, and keeps keys out of settings', async () => {
    await rawDb.cards.put(card('a', 'سلام', 111));
    await saveSettings({ keys: { anthropic: 'sk-ant-secret', openai: 'sk-openai' }, friendName: 'Sara' });
    const server = new FakeServer();
    const r = await syncOnce(server, new MemP1000());
    expect(r.pushed).toBeGreaterThanOrEqual(2);
    expect(server.get('cards', 'a')?.mt).toBe(111);
    expect(JSON.stringify(server.get('settings', 'settings'))).not.toContain('sk-');
    // Only the Claude key travels, in its own record.
    const others = [...server.rows.values()].filter((x) => x.tbl !== KEY_TBL);
    expect(JSON.stringify(others)).not.toContain('sk-');
    expect(JSON.stringify([...server.rows.values()])).not.toContain('sk-openai');
    expect(await rawDb.outbox.count()).toBe(0);
  });

  it('copies the Claude key to a device that has none, and the newest key wins', async () => {
    const server = new FakeServer();
    await saveSettings({ keys: { anthropic: 'sk-ant-phone' } });
    await syncOnce(server, new MemP1000());
    await newDevice();
    await saveSettings({ keys: {}, transcriber: 'bridge' });
    await syncOnce(server, new MemP1000());
    expect((await loadSettings()).keys.anthropic).toBe('sk-ant-phone');
    expect((await loadSettings()).transcriber).toBe('bridge');
    // A second sync doesn't push it back.
    expect((await syncOnce(server, new MemP1000())).pushed).toBe(0);
    // A new key on this device goes up and wins.
    await saveSettings({ keys: { anthropic: 'sk-ant-new' } });
    await syncOnce(server, new MemP1000());
    expect((server.get(KEY_TBL, 'anthropic')?.data as { key: string }).key).toBe('sk-ant-new');
  });

  it('keeps the Claude key on the device when sharing is switched off', async () => {
    const server = new FakeServer();
    await saveSettings({ keys: { anthropic: 'sk-ant-private' }, shareClaudeKey: false });
    await syncOnce(server, new MemP1000());
    expect(JSON.stringify([...server.rows.values()])).not.toContain('sk-ant-private');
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
    expect((server.get('cards', 'a')?.data as CardRow).fa).toBe('new');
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
    const t: TranscriptRow = { id: 't', sessionId: 's', provider: 'openai', model: 'm', language: 'fa', speakers: [], segments: [], redactions: [{ placeholder: '[P1]', original: 'Sara' }] };
    expect(JSON.stringify(toRemote('transcripts', t as unknown as Record<string, unknown>))).not.toContain('Sara');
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
