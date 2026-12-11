// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, DEFAULT_SETTINGS, habitDay, londonDate, metricSeries, ulid } from '../db';
import { newFsrs } from './cards';
import cases from './__fixtures__/useit-detect.json';
import { BORDERLINE, USED, detectAndRecord, matchScore, pickThree, recordUses, swap, todaysThree } from './useit';
const settings = { ...DEFAULT_SETTINGS, keys: { anthropic: 'sk-ant-test' } };
let calls = 0;
function card(id, fa, cat, kind = 'phrase') {
    const now = Date.now();
    return { id, fa, en: id, cat, kind, words: [], source: { tool: 'debrief' }, tags: [], fsrs: newFsrs(now), ladder: 'recognised', useCount: 0, suspended: false, createdAt: now, updatedAt: now };
}
beforeEach(async () => {
    await db.delete();
    await db.open();
    calls = 0;
    // No Persian 1000 files in unit tests; Claude answers "used" for every borderline item.
    vi.stubGlobal('fetch', vi.fn(async (u, init) => {
        const url = String(u);
        if (!url.includes('anthropic'))
            return new Response('{}', { status: 404 });
        calls++;
        const n = (String(init?.body).match(/target:/g) ?? []).length;
        return new Response(JSON.stringify({
            id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5',
            content: [{ type: 'text', text: JSON.stringify({ items: Array.from({ length: n }, (_, i) => ({ i, used: true, correct: true })) }) }],
            stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 10, output_tokens: 10, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
    }));
    await db.cards.bulkPut([
        card('a', 'دلم برات تنگ شده', 'feelings'), card('b', 'زنگ می‌زنم', 'phone'), card('c', 'خوش گذشت', 'feelings'),
        card('d', 'حوصله ندارم', 'feelings', 'fix'), card('e', 'دیر می‌رسم', 'transport', 'fix'), card('f', 'بریم بیرون', 'plans'),
    ]);
});
describe('detection (criterion 2)', () => {
    it('agrees with ≥ 95% of the 40 labelled pairs outside the borderline band', () => {
        let n = 0;
        let ok = 0;
        for (const [phrase, line, label] of cases) {
            const s = matchScore(phrase, line);
            if (s >= BORDERLINE && s < USED)
                continue;
            n++;
            if ((s >= USED) === label)
                ok++;
        }
        expect(cases).toHaveLength(40);
        expect(n).toBeGreaterThanOrEqual(35);
        expect(ok / n).toBeGreaterThanOrEqual(0.95);
    });
});
describe("today's 3 (criterion 1)", () => {
    it('is stable for the day and diverse: no repeated category, at most one fix', async () => {
        const a = await todaysThree('2026-12-07');
        const b = await todaysThree('2026-12-07');
        expect(a.phrases.map((p) => p.id)).toEqual(b.phrases.map((p) => p.id));
        expect(a.phrases).toHaveLength(3);
        expect(new Set(a.phrases.map((p) => p.cat)).size).toBe(3);
        expect(a.phrases.filter((p) => p.kind === 'fix').length).toBeLessThanOrEqual(1);
    });
    it('pickThree is deterministic for a seed', () => {
        const c = ['a', 'b', 'c', 'd'].map((id, i) => ({ phrase: { id, fa: id, en: id, cat: `c${i}`, kind: 'phrase' }, score: 0.5 }));
        expect(pickThree(c, 'x').map((p) => p.id)).toEqual(pickThree(c, 'x').map((p) => p.id));
    });
    it('swap replaces one phrase and never brings it back', async () => {
        const { phrases } = await todaysThree('2026-12-07');
        const out = phrases[0].id;
        await swap(out, '2026-12-07');
        const after = await todaysThree('2026-12-07');
        expect(after.phrases.map((p) => p.id)).not.toContain(out);
    });
});
describe('recording uses (criteria 3 and 5)', () => {
    it('active only after 3 correct uses in 2 places; one manual tick a day', async () => {
        await recordUses([{ cardId: 'b', where: 'text', auto: false, correct: true }], '2026-12-01');
        await recordUses([{ cardId: 'b', where: 'text', auto: false, correct: true }], '2026-12-01'); // same day, ignored
        expect((await db.cards.get('b'))?.useCount).toBe(1);
        await recordUses([{ cardId: 'b', where: 'text', auto: false, correct: true }], '2026-12-02');
        await recordUses([{ cardId: 'b', where: 'text', auto: true, sessionId: 's1', correct: false }], '2026-12-02'); // incorrect: attempt only
        expect((await db.cards.get('b'))?.ladder).toBe('recognised');
        await recordUses([{ cardId: 'b', where: 'journal', auto: true, sessionId: 's2', correct: true }], '2026-12-03');
        expect((await db.cards.get('b'))).toMatchObject({ useCount: 3, ladder: 'active' });
        expect((await metricSeries('use.activePhrases')).at(-1)?.value).toBe(1);
    });
    it('detects today’s phrases in a session, batching borderline ones into one call, and ticks habit 3', async () => {
        const date = londonDate();
        await db.usage.put({ date, cardIds: ['a', 'b', 'f'], uses: [] });
        const hits = await detectAndRecord(['خیلی دلم برات تنگ شده بود', 'فردا بهت زنگ می‌زنم', 'بیرون سرد بود ولی رفتیم'], { where: 'text', sessionId: ulid(), tool: 'debrief', settings });
        expect(hits.map((h) => h.phrase.id).sort()).toEqual(['a', 'b', 'f']);
        expect(calls).toBeLessThanOrEqual(1);
        expect((await habitDay(date)).done[3]).toBeTruthy();
        expect((await todaysThree(date)).phrases.every((p) => p.used)).toBe(true);
    });
});
