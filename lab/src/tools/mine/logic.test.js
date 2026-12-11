// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, DEFAULT_SETTINGS, habitDay, metricSeries } from '../../core/db';
import { key } from '../../core/fa';
import { dueCards } from '../../core/srs/review';
import { MAX_MINE, buildCards, clozeForms, clozeParts, createMine, decide, glossAndSave, glossInput, openWords, review, saveReviewRound, } from './logic';
const settings = { ...DEFAULT_SETTINGS, keys: { anthropic: 'sk-ant-test' } };
const KNOWN = new Set(['دوست', 'کافه', 'قیمت', 'گارسون', 'جدید', 'دانشجو', 'کلی', 'زد', 'گفت'].map(key));
const TEXT = 'دوستم گفت این کافه پاتوق دانشجوهاست.\nقیمت‌هاش یه کم سرسام‌آور بود.\nگارسونش کلی باهامون گپ زد.\nاین کافه پاتوق دانشجوهاست.';
let reply;
let bodies = [];
beforeEach(async () => {
    await db.delete();
    await db.open();
    bodies = [];
    vi.stubGlobal('fetch', vi.fn(async (_u, init) => {
        if (typeof init?.body === 'string')
            bodies.push(init.body);
        return new Response(JSON.stringify({
            id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [{ type: 'text', text: JSON.stringify(reply) }],
            stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
        }), { status: 200, headers: { 'content-type': 'application/json' } });
    }));
});
const st = async (id) => (await db.sessions.get(id)).analysis;
describe('Sentence mining', () => {
    it('finds one-new-word sentences, skips repeats, and stores the source locally with its link', async () => {
        const s = await createMine({ text: TEXT, title: 'Test', url: 'https://example.com/x' }, KNOWN);
        const m = s.analysis;
        expect(m.items.map((i) => i.fresh.map((f) => f.form).join(' ')).sort()).toEqual(['پاتوق', 'پاتوق', 'کم سرسام‌آور', 'گپ'].sort());
        // A sentence pasted twice is offered once.
        const again = await createMine({ text: `${TEXT}\n${TEXT}`, title: 'T' }, KNOWN);
        expect(again.analysis.items).toHaveLength(m.items.length);
        const c = await db.content.get(s.id);
        expect(c).toMatchObject({ kind: 'article', url: 'https://example.com/x', title: 'Test' });
        expect(c.coverage.knownShare).toBeGreaterThan(0.5);
    });
    it('mining a sentence marks its other words known; a word decided once is not asked again', async () => {
        let s = await createMine({ text: 'گارسونش کلی خوش‌برخورد بود و گپ زد.\nبا رفیقش گپ زد و رفت.', title: 'T' }, KNOWN);
        let m = s.analysis;
        expect(openWords(m, 0).map((w) => w.form)).toEqual(['خوش‌برخورد', 'گپ']);
        s = await decide(s, { kind: 'mine', targets: [key('گپ')] });
        m = s.analysis;
        expect(m.picks).toEqual([{ i: 0, targets: [{ form: 'گپ', key: key('گپ') }] }]);
        expect((await db.lexicon.get(key('خوش‌برخورد')))?.status).toBe('known');
        // The second sentence's only open word was گپ (رفیق is new there) — گپ is handled now.
        expect(openWords(m, 1).map((w) => w.form)).not.toContain('گپ');
    });
    it('"I know these" marks all open words known; Skip records nothing; the haul ends at the last sentence', async () => {
        let s = await createMine({ text: TEXT, title: 'T' }, KNOWN);
        const n = s.analysis.items.length;
        s = await decide(s, { kind: 'known' });
        for (let i = 1; i < n; i++)
            s = await decide(s, { kind: 'skip' });
        const m = s.analysis;
        expect(m.stage).toBe('done');
        expect(m.skipped).toBe(n - 1);
        expect(m.markedKnown).toBeGreaterThan(0);
    });
    it('stops picking at MAX_MINE', async () => {
        const lines = Array.from({ length: MAX_MINE + 3 }, (_, i) => `دوستم گفت کافه واژه${'ابپتثجچحخدذرزژسشص'[i]}ها خوبه.`).join('\n');
        let s = await createMine({ text: lines, title: 'T' }, KNOWN);
        for (let i = 0; i < MAX_MINE; i++)
            s = await decide(s, { kind: 'mine', targets: openWords(s.analysis, s.analysis.at).map((w) => w.key) });
        expect(s.analysis.stage).toBe('glossing');
        expect(s.analysis.picks).toHaveLength(MAX_MINE);
    });
    it('glosses in one Haiku call and saves sentence cards with cloze targets, a spoken form and the formal original', async () => {
        let s = await createMine({ text: 'قیمت‌هایش اندکی سرسام‌آور بود.', title: 'T', url: 'https://example.com/a' }, KNOWN);
        s = await decide(s, { kind: 'mine', targets: [key('سرسام‌آور')] });
        expect(glossInput(s.analysis)).toContain('targets: سرسام‌آور');
        reply = {
            items: [{ i: 0, register: 'formal', spoken: 'قیمت‌هاش یه کم سرسام‌آور بود.', en: 'Its prices were a bit outrageous.', tr: "gheymat-hāsh ye kam sarsām-āvar bud",
                    targets: [{ word: 'سرسام‌آور', inSpoken: 'سرسام‌آور', lemma: 'سرسام‌آور', gloss: 'outrageous, dizzying', tr: 'sarsām-āvar' }] }],
        };
        s = await glossAndSave(s, settings);
        expect(bodies).toHaveLength(1);
        expect(JSON.parse(bodies[0]).model).toBe('claude-haiku-5-5');
        const m = await st(s.id);
        expect(m.stage).toBe('done');
        const card = (await db.cards.get(m.cardIds[0]));
        expect(card).toMatchObject({ kind: 'sentence', fa: 'قیمت‌هاش یه کم سرسام‌آور بود.', formal: 'قیمت‌هایش اندکی سرسام‌آور بود.', source: { tool: 'mine', url: 'https://example.com/a' } });
        expect(clozeForms(card)).toEqual(['سرسام‌آور']);
        expect(card.note).toBe('سرسام‌آور = outrageous, dizzying');
        expect((await db.lexicon.get(key('سرسام‌آور')))).toMatchObject({ status: 'seen', gloss: 'outrageous, dizzying', cardIds: [card.id] });
        expect((await metricSeries('mine.sentences')).at(-1)?.value).toBe(1);
        expect((await habitDay()).done[8]).toBeDefined();
    });
    it('a failed call keeps the picks and the error, ready to retry', async () => {
        let s = await createMine({ text: TEXT, title: 'T' }, KNOWN);
        s = await decide(s, { kind: 'mine', targets: openWords(s.analysis, 0).map((w) => w.key) });
        reply = { nothing: 'useful' }; // fails schema validation
        s = await glossAndSave({ ...s, analysis: { ...s.analysis, stage: 'glossing' } }, settings);
        const m = await st(s.id);
        expect(m.error).toBeTruthy();
        expect(m.picks).toHaveLength(1);
        expect(await db.cards.count()).toBe(0);
    });
    it('skips a card that already exists', () => {
        const m = { picks: [{ i: 0, targets: [{ form: 'گپ', key: key('گپ') }] }], items: [{ fa: 'گپ زدیم.', fresh: [], words: 2 }], title: 'T' };
        const out = { items: [{ i: 0, register: 'spoken', spoken: 'گپ زدیم.', en: 'We chatted.', tr: 'gap zadim', targets: [] }] };
        expect(buildCards(m, out, 's', new Set([key('گپ زدیم.')])).cards).toHaveLength(0);
        expect(buildCards(m, out, 's', new Set()).cards).toHaveLength(1);
    });
    it('blanks the target in a cloze by key, through ZWNJ and clitics', () => {
        const parts = clozeParts('قیمت‌هاش یه کم سرسام‌آور بود.', ['سرسام آور']);
        expect(parts.filter((p) => p.gap).map((p) => p.text)).toEqual(['سرسام‌آور']);
        expect(clozeParts('گپ‌مون طول کشید', ['گپ']).filter((p) => p.gap).map((p) => p.text)).toEqual(['گپ‌مون']);
        expect(parts.map((p) => p.text).join('')).toBe('قیمت‌هاش یه کم سرسام‌آور بود.');
    });
    it('reviews mined cards with FSRS, logs them, and ticks Memorise after 10', async () => {
        const now = Date.now();
        const cards = Array.from({ length: 12 }, (_, i) => ({
            id: `c${i}`, fa: `جمله ${i}`, en: 'x', kind: 'sentence', words: [], source: { tool: 'mine' }, tags: ['mine'],
            fsrs: { due: now - 1000, stability: 0, difficulty: 0, state: 0, reps: 0, lapses: 0 }, ladder: 'new', useCount: 0, suspended: false, createdAt: now + i, updatedAt: now,
        }));
        await db.cards.bulkPut(cards);
        const due = await dueCards('mine', now);
        expect(due).toHaveLength(10); // new cards capped per day
        const after = await review(due[0], 3, 4000, now);
        expect(after.fsrs.due).toBeGreaterThan(now);
        expect(after.ladder).toBe('seen');
        expect(await db.reviews.where('cardId').equals('c0').count()).toBe(1);
        await saveReviewRound([3, 3, 1, 3, 4, 3, 3, 2, 3, 3]);
        expect((await metricSeries('mine.recall')).at(-1)?.value).toBe(90);
        expect((await habitDay()).done[2]).toBeDefined();
    });
});
