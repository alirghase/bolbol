// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, DEFAULT_SETTINGS, metricSeries } from '../../core/db';
import { addLookup, checkText, createRead, finishRead, prefetchOnce, SAMPLE, st } from './logic';
let calls = 0;
beforeEach(async () => {
    await db.delete();
    await db.open();
    calls = 0;
    vi.stubGlobal('fetch', vi.fn(async (url) => {
        const u = String(url instanceof Request ? url.url : url);
        if (u.includes('api.anthropic.com')) {
            calls++;
            return new Response(JSON.stringify({ id: 'm', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [{ type: 'text', text: '{"words":[]}' }], stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 1, output_tokens: 1 } }), { status: 200, headers: { 'content-type': 'application/json' } });
        }
        return new Response('{}', { status: 404 });
    }));
});
afterEach(() => vi.unstubAllGlobals());
describe('Popup Reader', () => {
    it('needs some Persian', () => {
        expect(checkText('hello')).toBeTruthy();
        expect(checkText(SAMPLE)).toBeUndefined();
    });
    it('stores the text as content, guesses the register, and prefetches once', async () => {
        const s = await createRead({ text: SAMPLE, url: 'https://example.org/a' });
        expect((await db.content.get(st(s).contentId))?.register).toBe('formal');
        const settings = { ...DEFAULT_SETTINGS, keys: { anthropic: 'k' } };
        const c = { known: new Set(), seen: new Set() };
        const s2 = await prefetchOnce(s, SAMPLE, c, settings);
        await prefetchOnce(s2, SAMPLE, c, settings);
        expect(calls).toBe(1);
    });
    it('counts each tapped word once and records lookups per 100 words and habit 8', async () => {
        let s = await createRead({ text: SAMPLE });
        s = await addLookup(s, '0:1');
        s = await addLookup(s, '0:1');
        s = await addLookup(s, '1:3');
        s = await finishRead(s, st(s).openedAt + 5 * 60_000);
        const per100 = (await metricSeries('read.lookupsPer100'))[0].value;
        expect(per100).toBeCloseTo((200 / st(s).words), 1);
        expect((await metricSeries('read.wpm'))[0].value).toBe(Math.round(st(s).words / 5));
        expect(Object.keys((await db.habits.toArray())[0].done)).toContain('8');
    });
});
