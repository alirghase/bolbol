// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, DEFAULT_SETTINGS, habitDay, londonDate, metricSeries, ulid } from '../../core/db';
import { checkEntry, checkScript, counts, createEntry, recallScore, saveEntry, saveRewrite, setDisputed, unexplainedChanges } from './logic';
const settings = { ...DEFAULT_SETTINGS, keys: { anthropic: 'sk-ant-test' } };
const OUT = {
    corrected: 'امروز رفتم بازار و میوه خریدم. خیلی خسته‌ام.',
    errors: [
        { type: 'verb.ending', wrong: 'رفتیم', right: 'رفتم', context: 'امروز رفتم بازار', explanation: 'You went alone: first person singular.', severity: 2, selfCorrected: false },
    ],
    top3: [{ point: 'Match the ending to the person.', type: 'verb.ending' }, { point: 'b', type: 'verb.ending' }, { point: 'c', type: 'verb.ending' }, { point: 'd', type: 'verb.ending' }],
    spoken: 'امروز رفتم بازار، میوه خریدم. خیلی خسته‌م.',
    formal: 'امروز به بازار رفتم و میوه خریدم. خیلی خسته هستم.',
    praise: 'Good use of و to join the sentences.',
    cards: [{ fa: 'امروز رفتم بازار', en: 'I went to the market today', tr: 'emruz raftam bazar', kind: 'fix', wrong: 'امروز رفتیم بازار', words: ['بازار'], why: 'your error' }],
};
let bodies = [];
let reply = OUT;
beforeEach(async () => {
    await db.delete();
    await db.open();
    bodies = [];
    reply = OUT;
    vi.stubGlobal('fetch', vi.fn(async (_u, init) => {
        if (typeof init?.body === 'string')
            bodies.push(init.body);
        return new Response(JSON.stringify({
            id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text: JSON.stringify(reply) }],
            stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
    }));
});
describe('Daftar', () => {
    it('refuses Finglish and English', () => {
        expect(checkScript('emruz raftam bazar')).toMatch(/Persian script/);
        expect(checkScript('امروز رفتم بازار')).toBeUndefined();
    });
    it('applies mechanical fixes locally and never counts them (criterion 1)', async () => {
        const s = await createEntry('امروز رفتیم بازار و ميوه خریدم. خیلی خسته ام.', 'spoken');
        const st = s.analysis;
        expect(st.repaired).toContain('خسته‌ام');
        expect(st.repaired).toContain('میوه'); // Arabic ي normalised
        expect(st.repairs.length).toBeGreaterThan(0);
        const c = await checkEntry(s, settings);
        expect(bodies[0]).toContain('خسته‌ام');
        const cs = c.analysis;
        expect(cs.result?.top3).toHaveLength(3);
        expect(counts(cs).errors).toBe(1);
    });
    it('flags changes no error explains (criterion 3)', () => {
        expect(unexplainedChanges('من رفتیم خونه', 'من رفتم خونه', [{ wrong: 'رفتیم', right: 'رفتم' }])).toEqual([]);
        expect(unexplainedChanges('من رفتیم خونه', 'من رفتم منزل', [{ wrong: 'رفتیم', right: 'رفتم' }])).toEqual(['خونه → منزل']);
    });
    it('scores the rewrite from memory with ZWNJ and RTL text (criterion 4)', () => {
        expect(recallScore('خیلی خسته‌ام', 'خیلی خستهام')).toBe(1);
        expect(recallScore('خیلی خسته‌ام', 'خیلی خسته ام')).toBe(1);
        expect(recallScore('امروز رفتم بازار', 'امروز رفتم')).toBeCloseTo(2 / 3);
    });
    it('saves errors and cards from daftar, flags repeats, ticks habit 7 (criterion 5)', async () => {
        await db.errors.add({
            id: ulid(), at: Date.now() - 86_400_000, source: { tool: 'debrief' }, channel: 'speech', type: 'verb.ending', wrong: 'رفتیم', right: 'رفتم',
            context: '', explanation: '', severity: 2, selfCorrected: false, friendCorrected: false, correctUsesSince: 0,
        });
        let s = await createEntry('امروز رفتیم بازار و میوه خریدم. خیلی خسته‌ام.', 'spoken');
        s = await checkEntry(s, settings);
        expect(s.analysis.result?.errors[0]?.again).toBe(true);
        s = await saveRewrite(s, 'امروز رفتم بازار و میوه خریدم. خیلی خسته‌ام.');
        s = await saveEntry(s, s.analysis.result.cards);
        const errors = await db.errors.where('source.tool').equals('daftar').toArray();
        expect(errors).toHaveLength(1);
        expect(errors[0]?.channel).toBe('writing');
        expect(errors[0]?.cardId).toBeTruthy();
        expect((await db.cards.toArray())[0]?.source.tool).toBe('daftar');
        expect((await habitDay(londonDate())).done[7]).toBeTruthy();
        expect((await metricSeries('write.recallScore'))[0]?.value).toBe(1);
    });
    it('leaves disputed errors out of the metric', async () => {
        let s = await createEntry('امروز رفتیم بازار.', 'spoken');
        s = await checkEntry(s, settings);
        s = await setDisputed(s, [0]);
        expect(counts(s.analysis).errors).toBe(0);
        s = await saveEntry(s, []);
        expect((await db.errors.toArray())[0]?.disputed).toBe(true);
        expect((await metricSeries('write.errorsPer100'))[0]?.value).toBe(0);
    });
    it('credits an earlier correction used right on its own', async () => {
        const id = ulid();
        await db.errors.add({
            id, at: Date.now() - 86_400_000, source: { tool: 'debrief', sessionId: 'old' }, channel: 'speech', type: 'verb.subjunctive', wrong: 'می‌خوام می‌رم',
            right: 'برم', context: '', explanation: '', severity: 2, selfCorrected: false, friendCorrected: false, correctUsesSince: 0,
        });
        reply = { ...OUT, corrected: 'فردا می‌خوام برم بازار.', errors: [], cards: [] };
        let s = await createEntry('فردا می‌خوام برم بازار.', 'spoken');
        s = await checkEntry(s, settings);
        await saveEntry(s, []);
        expect((await db.errors.get(id))?.correctUsesSince).toBe(1);
    });
});
describe('Use-It from Daftar (Use-It criterion 4)', () => {
    it('ticks a phrase of the day used in the entry', async () => {
        const now = Date.now();
        await db.cards.put({ id: 'p', fa: 'خوش گذشت', en: 'It was fun', kind: 'phrase', words: [], source: { tool: 'debrief' }, tags: [], fsrs: { due: now, stability: 0, difficulty: 0, state: 0, reps: 0, lapses: 0 }, ladder: 'recognised', useCount: 0, suspended: false, createdAt: now, updatedAt: now });
        await db.usage.put({ date: londonDate(), cardIds: ['p'], uses: [] });
        let s = await createEntry('دیشب رفتیم بیرون. خیلی خوش گذشت.', 'spoken');
        s = await checkEntry(s, settings);
        await saveEntry(s, [], settings);
        const day = await db.usage.get(londonDate());
        expect(day?.uses[0]).toMatchObject({ cardId: 'p', where: 'journal', auto: true });
        expect((await db.cards.get('p'))?.useCount).toBe(1);
    });
});
