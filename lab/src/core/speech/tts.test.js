import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db } from '../db/schema';
import { azureCharsThisMonth, billableChars, FREE_TIER_CHARS, freeTierLevel, speakAzure, ssml, VOICES } from './tts';
describe('ssml', () => {
    it('puts one voice around escaped text, with an optional break', () => {
        expect(ssml('سلام <تو> & من', VOICES.female, 300)).toBe('<speak version="1.0" xml:lang="fa-IR"><voice name="fa-IR-DilaraNeural">سلام &lt;تو&gt; &amp; من<break time="300ms"/></voice></speak>');
    });
    it('bills the text, counting Persian letters and half-spaces once each', () => {
        expect(billableChars('می‌خوام')).toBe(7);
    });
});
describe('speakAzure cache (Graded Listening acceptance 2)', () => {
    const cred = { key: 'k', region: 'uksouth' };
    let calls = 0;
    beforeEach(async () => {
        await db.delete();
        await db.open();
        calls = 0;
        vi.stubGlobal('fetch', vi.fn(async () => { calls++; return new Response(new Uint8Array([1, 2, 3]), { status: 200 }); }));
    });
    afterEach(() => vi.unstubAllGlobals());
    it('renders once, then plays from the cache with no Azure call', async () => {
        const a = await speakAzure('سلام، خوبی؟', VOICES.male, cred, { tool: 'listening' });
        const b = await speakAzure('سلام، خوبی؟', VOICES.male, cred, { tool: 'listening' });
        expect(calls).toBe(1);
        expect(a.cached).toBe(false);
        expect(b.cached).toBe(true);
        expect(b.key).toBe(a.key);
        expect(await azureCharsThisMonth()).toBe(billableChars('سلام، خوبی؟'));
    });
    it('treats another voice as another render', async () => {
        await speakAzure('سلام', VOICES.male, cred, { tool: 'listening' });
        await speakAzure('سلام', VOICES.female, cred, { tool: 'listening' });
        expect(calls).toBe(2);
    });
    it('explains a missing key without calling Azure', async () => {
        await expect(speakAzure('سلام', VOICES.male, undefined, { tool: 'listening' })).rejects.toThrow(/Azure Speech key/);
        expect(calls).toBe(0);
    });
    it('explains a refused key', async () => {
        vi.stubGlobal('fetch', vi.fn(async () => new Response('', { status: 401 })));
        await expect(speakAzure('سلام', VOICES.male, cred, { tool: 'listening' })).rejects.toThrow(/refused/);
    });
});
describe('free tier (Graded Listening acceptance 5)', () => {
    it('warns at 80% and flags over 100%', () => {
        expect(freeTierLevel(FREE_TIER_CHARS * 0.5)).toBe('ok');
        expect(freeTierLevel(FREE_TIER_CHARS * 0.8)).toBe('warn');
        expect(freeTierLevel(FREE_TIER_CHARS)).toBe('over');
    });
});
