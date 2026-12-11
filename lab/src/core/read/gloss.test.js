// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, DEFAULT_SETTINGS } from '../db';
import { glossInput, layout, localGloss, lookupsPer100, prefetch, sentenceCard, wordState } from './gloss';
const settings = { ...DEFAULT_SETTINGS, keys: { anthropic: 'sk-ant-test' } };
const c = { known: new Set(['من', 'کتاب', 'خوب', 'گفتن', 'میگه']), seen: new Set(['پارک']), targets: new Set(['چتر']) };
let calls = [];
function reply(obj) {
    return new Response(JSON.stringify({
        id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5',
        content: [{ type: 'text', text: JSON.stringify(obj) }], stop_reason: 'end_turn', stop_sequence: null,
        usage: { input_tokens: 500, output_tokens: 300, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
}
beforeEach(async () => {
    await db.delete();
    await db.open();
    calls = [];
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
        const u = String(url instanceof Request ? url.url : url);
        if (u.includes('api.anthropic.com')) {
            const body = String(init?.body ?? '');
            calls.push(body);
            const n = (body.match(/\(sentence \d+\)/g) ?? []).length;
            return reply({ words: Array.from({ length: n }, (_, i) => ({ i, gloss: `gloss ${i}`, vowelled: 'کِتاب', tr: 'ketaab', lemma: 'کتاب', ezafe: i === 0 })) });
        }
        if (u.endsWith('glossary.json'))
            return new Response(JSON.stringify({ 'باران': 'rain' }), { status: 200 });
        return new Response('{}', { status: 404 });
    }));
});
afterEach(() => vi.unstubAllGlobals());
describe('layout', () => {
    it('marks words known, seen, unknown and target, and keeps the text exactly', () => {
        const text = 'من کتاب خوب دارم. پارک و چتر و درخت.';
        const v = layout(text, c);
        const by = Object.fromEntries(v.words.map((w) => [w.text, w.state]));
        expect(by['کتاب']).toBe('known');
        expect(by['پارک']).toBe('seen');
        expect(by['چتر']).toBe('target');
        expect(by['درخت']).toBe('unknown');
        const rendered = v.paragraphs.map((p) => p.sentences.map((s) => s.parts.map((x) => (typeof x === 'string' ? x : x.text)).join('')).join('')).join('\n');
        expect(rendered).toBe(text);
        const q = 'گفت: «یه نون بگیر.» آرش رفت.';
        expect(layout(q, c).paragraphs[0].sentences.map((x) => x.parts.map((y) => (typeof y === 'string' ? y : y.text)).join('')).join('')).toBe(q);
        expect(v.sentences).toHaveLength(2);
    });
    it('counts a formal word as known when its spoken form is', () => {
        expect(wordState('میگوید', 'می‌گوید', c)).toBe('known');
    });
});
describe('lookups', () => {
    it('opening a long text makes at most one prefetch call, and caches every gloss', async () => {
        const words = Array.from({ length: 500 }, (_, i) => (i % 5 === 0 ? `واژه${String.fromCharCode(0x0627 + (i % 30))}${i}` : 'کتاب')).join(' ');
        const v = layout(words, c);
        const out = await prefetch(v.words, v.sentences, settings, 'popup-reader');
        expect(calls).toHaveLength(1);
        expect(Object.keys(out).length).toBe(100);
        expect(await db.glosses.count()).toBe(100);
        // Opening it again: everything is cached, no call.
        await prefetch(v.words, v.sentences, settings, 'popup-reader');
        expect(calls).toHaveLength(1);
    });
    it('a cached word is served locally, then the glossary, by stem', async () => {
        await db.glosses.put({ key: 'درخت', form: 'درخت', gloss: 'tree', vowelled: 'دِرَخت', tr: 'derakht', lemma: 'درخت', at: 1 });
        const t0 = performance.now();
        expect((await localGloss({ key: 'درخت' }))?.gloss).toBe('tree');
        expect(performance.now() - t0).toBeLessThan(100);
        expect(await localGloss({ key: 'بارانها' })).toMatchObject({ gloss: 'rain', from: 'glossary', lemma: 'باران' });
    });
    it('sends each sentence once and numbers the words', () => {
        const s = glossInput([{ i: 0, word: 'درخت', sentence: 'یک درخت.' }, { i: 1, word: 'یک', sentence: 'یک درخت.' }]);
        expect(s.match(/یک درخت/g)).toHaveLength(1);
        expect(s).toContain('1. یک (sentence 0)');
    });
    it('lookups per 100 words', () => {
        expect(lookupsPer100(3, 200)).toBe(1.5);
        expect(lookupsPer100(0, 0)).toBe(0);
    });
});
describe('sentence cards', () => {
    it('carry both registers, the source URL and the looked-up word', () => {
        const card = sentenceCard({ original: 'او می‌گوید که باران می‌آید.', en: 'She says it is raining.', spoken: 'اون می‌گه بارون میاد.', formal: 'او می‌گوید که باران می‌آید.', tr: 'oon mige baroon miyaad' }, { tool: 'popup-reader', url: 'https://www.bbc.com/persian', title: 'BBC', word: { form: 'باران', gloss: 'rain' } });
        expect(card).toMatchObject({ fa: 'اون می‌گه بارون میاد.', formal: 'او می‌گوید که باران می‌آید.', kind: 'sentence', source: { tool: 'popup-reader', url: 'https://www.bbc.com/persian' } });
        expect(card.note).toBe('باران = rain');
    });
});
