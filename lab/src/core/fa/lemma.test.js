import { describe, expect, it } from 'vitest';
import { splitWord } from './lemma';
const KNOWN = new Set(['کتاب', 'خونه', 'خانه', 'این', 'دوست', 'بزرگ', 'ماشین', 'دختر']);
const known = (k) => KNOWN.has(k);
const s = (w) => splitWord(w, known);
describe('splitWord (lemma splitting, docs/tools/14-popup-reader.md AC 3)', () => {
    it.each([
        // plural
        ['کتاب‌ها', ['کتاب', 'ها'], 'کتاب'],
        ['کتابا', ['کتاب', 'ا'], 'کتاب'],
        ['دوستان', ['دوست', 'ان'], 'دوست'],
        // clitics
        ['کتابم', ['کتاب', 'م'], 'کتاب'],
        ['کتاب‌هایش', ['کتاب', 'ها', 'یش'], 'کتاب'],
        ['خونه‌مون', ['خونه', 'مون'], 'خونه'],
        ['ماشینشان', ['ماشین', 'شان'], 'ماشین'],
        // ezafe «ی»
        ['خونه‌ی', ['خونه', 'ی'], 'خونه'],
        ['خانه‌ی', ['خانه', 'ی'], 'خانه'],
        // object «رو / ـو»
        ['اینو', ['این', 'و'], 'این'],
        ['کتابو', ['کتاب', 'و'], 'کتاب'],
        ['دخترو', ['دختر', 'و'], 'دختر'],
        // comparative
        ['بزرگ‌تر', ['بزرگ', 'تر'], 'بزرگ'],
        ['بزرگترین', ['بزرگ', 'ترین'], 'بزرگ'],
    ])('%s', (w, parts, lemma) => {
        const r = s(w);
        expect(r.parts).toEqual(parts);
        expect(r.lemma).toBe(lemma);
    });
    it.each([
        ['می‌رم', 'رفتن'], ['نمی‌دونم', 'دانستن'], ['می‌گوید', 'گفتن'], ['بخورم', 'خوردن'], ['نرفتم', 'رفتن'],
    ])('verb prefixes: %s → %s', (w, inf) => {
        expect(s(w).lemma).toBe(inf);
        expect(s(w).verb?.inf).toBe(inf);
    });
    it('leaves a plain known word whole', () => {
        expect(s('کتاب').parts).toEqual(['کتاب']);
        expect(s('دوست').parts).toEqual(['دوست']);
    });
    it('shows the می prefix of an unknown verb', () => {
        expect(s('می‌نگرند').parts[0]).toBe('می');
    });
});
