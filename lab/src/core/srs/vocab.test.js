// @vitest-environment node
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db';
import { key } from '../fa';
import { analyseSentence, candidates, coverage, isKnown, markKnown, markLearning, rankSentences, splitSentences } from './vocab';
const K = (...ws) => new Set(ws.map(key));
beforeEach(async () => {
    await db.delete();
    await db.open();
});
describe('vocab', () => {
    it('splits sentences at Persian and Latin marks and line breaks', () => {
        expect(splitSentences('سلام. خوبی؟ آره!\nمرسی')).toEqual(['سلام.', 'خوبی؟', 'آره!', 'مرسی']);
    });
    it('knows a word under a clitic, a plural or a verb prefix', () => {
        const known = K('کتاب', 'کافه');
        expect(candidates(key('کتاب‌هام'))).toContain(key('کتاب'));
        expect(candidates(key('دانشجوهاست'))).toContain(key('دانشجو'));
        expect(isKnown(key('کتابم'), known)).toBe(true);
        expect(isKnown(key('کافه‌ها'), known)).toBe(true);
        expect(isKnown(key('پاتوق'), known)).toBe(false);
    });
    it('treats function words and the drilled verbs as known', () => {
        expect(isKnown(key('که'), new Set())).toBe(true);
        expect(isKnown(key('می‌خوام'), new Set())).toBe(true);
        expect(isKnown(key('رفتیم'), new Set())).toBe(true);
    });
    it('ZWNJ and Arabic letters do not make a known word new', () => {
        const known = K('کافه');
        expect(analyseSentence('ما رفتیم كافه', known).fresh).toEqual([]);
    });
    it('ranks one-new-word sentences first and drops easy, hard and short ones', () => {
        const known = K('دوست', 'کافه', 'جدید', 'نزدیک', 'میدون', 'قیمت', 'طعم', 'قهوه');
        const text = [
            'دیروز با دوستم رفتیم یه کافه‌ی جدید.', // all known (دیروز is common? no: new) → 1 new
            'قیمت‌هاش سرسام‌آور بود و گارسونش خوش‌برخورد بود.', // 3 new
            'کافه پاتوق بود.', // 1 new
            'ممنون.', // too short
            'شاعر ادیب فیلسوف منتقد مورخ با کافه بود.', // > 3 new
        ].join('\n');
        const r = rankSentences(text, known);
        expect(r.picks.map((p) => p.fresh.length)).toEqual([...r.picks.map((p) => p.fresh.length)].sort((a, b) => a - b));
        expect(r.picks.some((p) => p.fa.startsWith('کافه پاتوق'))).toBe(true);
        expect(r.picks.find((p) => p.fa.startsWith('کافه پاتوق')).fresh.map((f) => f.form)).toEqual(['پاتوق']);
        // Fewer than FEW good sentences: the hard one is offered too, last.
        expect(r.tooHard).toBe(0);
        expect(r.picks.at(-1).fa.startsWith('شاعر')).toBe(true);
        const many = Array.from({ length: 6 }, (_, i) => `کافه پاتوق${'ابپتثج'[i]} بود.`).join('\n') + '\nشاعر ادیب فیلسوف منتقد مورخ با کافه بود.';
        const r2 = rankSentences(many, known);
        expect(r2.tooHard).toBe(1);
        expect(r2.picks).toHaveLength(6);
        expect(r.picks.every((p) => !p.fa.startsWith('ممنون'))).toBe(true);
    });
    it('coverage counts known tokens', () => {
        expect(coverage('کافه پاتوق بود', K('کافه'))).toBeCloseTo(2 / 3);
    });
    it('marks words known and learning in the lexicon without downgrading', async () => {
        await markLearning([{ form: 'پاتوق', key: key('پاتوق'), gloss: 'hangout' }], 'c1');
        await markKnown([{ form: 'پاتوق', key: key('پاتوق') }, { form: 'گپ', key: key('گپ') }]);
        const p = await db.lexicon.get(key('پاتوق'));
        expect(p).toMatchObject({ status: 'known', gloss: 'hangout', cardIds: ['c1'] });
        expect((await db.lexicon.get(key('گپ')))?.status).toBe('known');
    });
});
