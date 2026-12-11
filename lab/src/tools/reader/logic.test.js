// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { readFileSync } from 'node:fs';
import { db, DEFAULT_SETTINGS, metricSeries } from '../../core/db';
import { key, tokenise } from '../../core/fa';
import { layout } from '../../core/read';
import { alignedSentences, finishStory, generateStory, libraryContent, loadLibrary, mineSentence, nextBudget, openStory, rs, storyCoverage, targetCounts, } from './logic';
import { LibraryStory } from './schema';
const settings = { ...DEFAULT_SETTINGS, keys: { anthropic: 'sk-ant-test' } };
const LIB = 'public/data/graded/';
const story = (f) => LibraryStory.parse(JSON.parse(readFileSync(LIB + f, 'utf8')));
const files = JSON.parse(readFileSync(`${LIB}index.json`, 'utf8')).stories;
// Node has no localStorage; the budget lives there in the browser.
const store = new Map();
vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), clear: () => store.clear() });
let replies = [];
let bodies = [];
beforeEach(async () => {
    await db.delete();
    await db.open();
    localStorage.clear();
    bodies = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
        const u = String(url instanceof Request ? url.url : url);
        if (u.includes('api.anthropic.com')) {
            bodies.push(String(init?.body ?? ''));
            const obj = replies.shift();
            return new Response(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text: JSON.stringify(obj) }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 100, output_tokens: 100 } }), { status: 200, headers: { 'content-type': 'application/json' } });
        }
        if (u.startsWith('data/graded/'))
            return new Response(readFileSync(LIB + u.slice('data/graded/'.length), 'utf8'), { status: 200 });
        return new Response('{}', { status: 404 });
    }));
});
afterEach(() => { vi.unstubAllGlobals(); vi.stubGlobal('localStorage', { getItem: (k) => store.get(k) ?? null, setItem: (k, v) => store.set(k, v), clear: () => store.clear() }); });
// A learner who knows the everyday words of the starter stories (as the glossary would say).
const knownFrom = (texts) => new Set(texts.flatMap((t) => tokenise(t).map((x) => x.key)));
describe('the shared library', () => {
    it('loads every story, valid, with aligned paragraphs and 3 questions', async () => {
        const lib = await loadLibrary();
        expect(lib.length).toBe(files.length);
        for (const s of lib) {
            expect(s.paragraphs.length).toBeGreaterThan(1);
            expect(s.questions).toHaveLength(3);
            for (const p of s.paragraphs)
                expect(p.spoken && p.formal && p.en).toBeTruthy();
            expect(/[يك]/.test(JSON.stringify(s))).toBe(false);
        }
    });
    it('uses every target word at least twice in the spoken text', () => {
        for (const f of files) {
            const s = story(f);
            for (const [t, n] of Object.entries(targetCounts(s.paragraphs, s.targets)))
                expect(n, `${s.id}: ${t}`).toBeGreaterThanOrEqual(2);
        }
    });
    it('lets each paragraph be read in either register (same count, sentences aligned where they match)', () => {
        for (const f of files) {
            const s = story(f);
            for (const p of s.paragraphs)
                expect(alignedSentences(p).length).toBeGreaterThan(0);
        }
    });
});
describe('coverage', () => {
    it('counts formal words as known through their spoken form, and targets as known', () => {
        const s = story(files[0]);
        const c = { known: knownFrom(s.paragraphs.map((p) => p.spoken)), seen: new Set() };
        const cov = storyCoverage(s.paragraphs, c, s.targets);
        expect(cov.spoken).toBe(1);
        expect(cov.formal).toBeGreaterThan(0.8);
    });
    it('underlines unknown words that are not targets', () => {
        const c = { known: new Set(['من']), seen: new Set(), targets: new Set(['کلید']) };
        const states = layout('من کلید و فندق دارم', c).words.map((w) => w.state);
        expect(states).toEqual(['known', 'target', 'known', 'unknown', 'known']);
    });
});
describe('generation', () => {
    const para = (spoken, formal) => ({ spoken, formal, en: 'x' });
    const out = (words) => ({
        title: 'کلید', titleEn: 'The key', targetsUsed: ['کلید'], names: ['مینا'],
        paragraphs: [para(`مینا کلید رو پیدا کرد. ${words}`, `مینا کلید را پیدا کرد. ${words}`), para('کلید تو کیف بود.', 'کلید در کیف بود.')],
        questions: [{ q: 'چی؟', a: 'کلید' }, { q: 'کجا؟', a: 'کیف' }, { q: 'کی؟', a: 'مینا' }],
    });
    const c = { known: new Set(['رو', 'را', 'پیدا', 'کرد', 'تو', 'در', 'کیف', 'بود', 'خوب', 'خیلی', 'بسیار'].map(key)), seen: new Set() };
    it('asks for a rewrite with the too-hard words, then accepts a story that meets the thresholds', async () => {
        replies = [out('آسمان نیلگون و درخشان بود.'), out('خیلی خوب بود.')];
        const g = await generateStory({ theme: 'family', length: 150, budget: 3, register: 'both' }, c, settings);
        expect(bodies).toHaveLength(2);
        expect(bodies[1]).toContain('<too_hard_words>');
        expect(bodies[1]).toContain('نیلگون');
        expect(g.revisions).toBe(1);
        expect(g.warning).toBeUndefined();
        expect(g.coverage.spoken).toBeGreaterThanOrEqual(0.95);
        expect(g.content.paragraphs).toHaveLength(2);
        expect(g.content.targets).toContain('کلید');
    });
    it('gives up after two rewrites and marks the leftovers as extra targets', async () => {
        replies = [out('آسمان نیلگون بود.'), out('آسمان نیلگون بود.'), out('آسمان نیلگون بود.')];
        const g = await generateStory({ theme: 'family', length: 150, budget: 3, register: 'both' }, c, settings);
        expect(bodies).toHaveLength(3);
        expect(g.warning).toMatch(/extra targets/);
        expect(g.content.targets).toContain('نیلگون');
    });
});
describe('reading', () => {
    it('records lookups, reading time, words, comprehension, the next budget and habit 8', async () => {
        const content = await libraryContent(story(files[0]));
        let s = await openStory(content, 1_000_000);
        s = { ...s, analysis: { ...rs(s), lookups: ['0:1', '0:2', '100:3'] } };
        s = await finishStory(s, content, [true, true, false], 'easy', 1_000_000 + 3 * 60_000);
        const per100 = (await metricSeries('read.lookupsPer100'))[0].value;
        expect(per100).toBeCloseTo(300 / s.wordCount, 1);
        expect((await metricSeries('read.comprehension'))[0].value).toBe(67);
        expect((await metricSeries('read.wpm'))[0].value).toBe(Math.round(s.wordCount / 3));
        expect(localStorage.getItem('bolbol-reader-budget')).toBe('6');
        expect((await db.content.get(content.id))?.status).toBe('done');
        expect(Object.keys((await db.habits.toArray())[0].done)).toContain('8');
    });
    it('mines a sentence as a card with both registers and the story as source', async () => {
        const content = await libraryContent(story(files[0]));
        const s = await openStory(content);
        const sent = alignedSentences(content.paragraphs[0]).at(-1);
        replies = [{ en: 'The queue was very long.', spoken: sent.spoken, formal: sent.formal, tr: 'saf kheyli boland bood' }];
        expect(await mineSentence(s, content, 0, sent, settings)).toBe('saved');
        const card = (await db.cards.toArray())[0];
        expect(card).toMatchObject({ fa: sent.spoken, formal: sent.formal, en: 'The queue was very long.', kind: 'sentence', source: { tool: 'reader', note: content.title } });
        expect(rs((await db.sessions.get(s.id))).mined).toHaveLength(1);
    });
    it('tunes the new-word budget between 3 and 8', () => {
        expect(nextBudget(5, 'easy')).toBe(6);
        expect(nextBudget(3, 'hard')).toBe(3);
        expect(nextBudget(8, 'easy')).toBe(8);
    });
});
