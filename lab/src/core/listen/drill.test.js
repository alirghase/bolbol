import { describe, expect, it } from 'vitest';
import { key } from '../fa';
import { check, defaultTag, summarise } from './drill';
const known = new Set(['خواستن', 'رفتن', 'خونه', 'فردا', 'بازار'].map(key));
describe('check (Clip Miner acceptance 2)', () => {
    it('ignores ZWNJ and variant spellings: میخوام = می‌خوام', () => {
        const r = check('من فردا می‌خوام برم بازار.', 'من فردا میخوام برم بازار', known);
        expect(r.s + r.d + r.ins).toBe(0);
        expect(r.misses).toEqual([]);
    });
    it('ignores Arabic letters and Persian punctuation', () => {
        expect(check('اینو کی گفت؟', 'اينو كی گفت', known).misses).toEqual([]);
    });
    it('lists each missed reference word once, with a default tag', () => {
        const r = check('فردا با مامانم میریم بازار، شاید هم پاساژ', 'فردا با میریم بازار', known);
        expect(r.misses.map((m) => m.form)).toEqual(['مامانم', 'شاید', 'هم', 'پاساژ']);
        expect(r.misses.find((m) => m.form === 'هم').tag).toBe('sound'); // function word: always known
        expect(r.misses.find((m) => m.form === 'پاساژ').tag).toBe('unknown');
        expect([r.n, r.d]).toEqual([8, 4]);
    });
    it('counts a heard-wrong word as a miss of the reference word', () => {
        const r = check('من خونه‌ام', 'من خونم', known);
        expect(r.s).toBe(1);
        expect(r.misses[0].form).toBe('خونه‌ام');
    });
});
describe('defaultTag (acceptance 4)', () => {
    it('is "new word" for an unknown word and "missed sound" for a known one', () => {
        expect(defaultTag(key('پاساژ'), known)).toBe('unknown');
        expect(defaultTag(key('خونه'), known)).toBe('sound');
        expect(defaultTag(key('خونه‌ام'), known)).toBe('sound'); // clitic stripped
    });
});
describe('summarise', () => {
    it('computes WER over typed segments only, and counts tags and new words', () => {
        const rs = [
            { i: 0, mode: 'typed', s: 1, d: 1, ins: 0, n: 10, misses: [{ form: 'پاساژ', key: key('پاساژ'), tag: 'unknown' }, { form: 'خونه', key: key('خونه'), tag: 'sound' }], starred: true },
            { i: 1, mode: 'quick', quick: 'lost', s: 0, d: 0, ins: 0, n: 0, misses: [], starred: false },
            { i: 2, mode: 'typed', s: 0, d: 0, ins: 0, n: 10, misses: [], starred: false },
        ];
        const s = summarise(rs);
        expect(s.wer).toBe(0.1);
        expect(s.tags).toEqual({ unknown: 1, sound: 1, speed: 0 });
        expect(s.quick.lost).toBe(1);
        expect(s.starred).toEqual([0]);
        expect(s.newWords.map((w) => w.form)).toEqual(['پاساژ']);
    });
    it('has no WER when nothing was typed', () => {
        expect(summarise([{ i: 0, mode: 'quick', quick: 'got', s: 0, d: 0, ins: 0, n: 0, misses: [], starred: false }]).wer).toBeUndefined();
    });
});
