import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkAzureKey, checkOpenAIKey, cleanRegion, quietWav } from './keycheck';
function mockFetch(handler) {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (input, init) => {
        const url = String(input);
        calls.push(url);
        return handler(url, init);
    }));
    return calls;
}
const ok = (body = {}) => new Response(JSON.stringify(body), { status: 200 });
const status = (s, body = '') => new Response(body, { status: s });
describe('Azure key test', () => {
    afterEach(() => vi.unstubAllGlobals());
    it('tidies region names', () => {
        expect(cleanRegion(' UK South ')).toBe('uksouth');
        expect(cleanRegion('west-europe')).toBe('westeurope');
    });
    it('makes a valid one-second WAV', async () => {
        const b = quietWav();
        expect(b.type).toBe('audio/wav');
        expect(b.size).toBe(44 + 16_000 * 2);
        const head = new TextDecoder().decode((await b.arrayBuffer()).slice(0, 4));
        expect(head).toBe('RIFF');
    });
    it('passes when the token endpoint and fast transcription both answer', async () => {
        const calls = mockFetch((url) => (url.includes('issueToken') ? new Response('token', { status: 200 }) : ok({ durationMilliseconds: 1000, phrases: [], combinedPhrases: [] })));
        const r = await checkAzureKey(' abc ', 'UK South');
        expect(r.ok).toBe(true);
        expect(calls[0]).toBe('https://uksouth.api.cognitive.microsoft.com/sts/v1.0/issueToken');
        expect(calls[1]).toMatch(/^https:\/\/uksouth\.api\.cognitive\.microsoft\.com\/speechtotext\/transcriptions:transcribe\?api-version=/);
    });
    it('sends the key in the Azure header', async () => {
        let header = null;
        mockFetch((_url, init) => { header = new Headers(init?.headers).get('Ocp-Apim-Subscription-Key'); return status(401); });
        await checkAzureKey('secret', 'uksouth');
        expect(header).toBe('secret');
    });
    it('explains a wrong key or region', async () => {
        mockFetch(() => status(401));
        const r = await checkAzureKey('bad', 'uksouth');
        expect(r.ok).toBe(false);
        expect(r.message).toMatch(/refused this key/);
        expect(r.message).toMatch(/Location\/Region/);
    });
    it('explains an unreachable region', async () => {
        mockFetch(() => { throw new TypeError('Failed to fetch'); });
        expect((await checkAzureKey('k', 'nowhere')).message).toMatch(/Couldn't reach Azure in "nowhere"/);
    });
    it('flags a region where fast transcription is blocked or missing', async () => {
        mockFetch((url) => { if (url.includes('issueToken'))
            return new Response('t'); throw new TypeError('Failed to fetch'); });
        const r = await checkAzureKey('k', 'uksouth');
        expect(r.ok).toBe(false);
        expect(r.message).toMatch(/fast transcription isn't available/);
        mockFetch((url) => (url.includes('issueToken') ? new Response('t') : status(404, 'Resource not found')));
        expect((await checkAzureKey('k', 'uksouth')).message).toMatch(/fast transcription isn't available/);
    });
    it('flags a pricing tier without fast transcription, but accepts a 400 about the test audio', async () => {
        mockFetch((url) => (url.includes('issueToken') ? new Response('t') : status(400, 'This feature is not supported for the F0 tier')));
        expect((await checkAzureKey('k', 'uksouth')).message).toMatch(/Standard S0/);
        mockFetch((url) => (url.includes('issueToken') ? new Response('t') : status(400, 'Audio contains no speech')));
        expect((await checkAzureKey('k', 'uksouth')).ok).toBe(true);
    });
    it('asks for a region', async () => {
        expect((await checkAzureKey('k', ' ')).message).toMatch(/region/);
    });
});
describe('OpenAI key test', () => {
    afterEach(() => vi.unstubAllGlobals());
    it('passes, refuses, and spots no credit', async () => {
        mockFetch(() => ok({ data: [] }));
        expect((await checkOpenAIKey('sk-x')).ok).toBe(true);
        mockFetch(() => status(401));
        expect((await checkOpenAIKey('sk-x')).message).toMatch(/refused/);
        mockFetch(() => status(429));
        expect((await checkOpenAIKey('sk-x')).message).toMatch(/no credit/);
    });
});
