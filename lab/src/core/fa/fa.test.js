import { describe, expect, it } from 'vitest';
import { normalise, key, repair, tokenise, toFaDigits, mostlyLatin, hasArabicLetters, ZWNJ, wordCount } from './index';
import golden from './__fixtures__/normalise.json';
describe('normalise', () => {
    it.each(golden)('%s', (_name, input, expected) => {
        expect(normalise(input)).toBe(expected);
    });
    it('is idempotent on every fixture', () => {
        for (const [, input] of golden) {
            expect(normalise(normalise(input))).toBe(normalise(input));
        }
    });
    it('never changes colloquial words', () => {
        const s = `نمی${ZWNJ}دونم چی کار کنم، اینو بده`;
        expect(normalise(s)).toBe(s);
    });
});
describe('key', () => {
    it('strips ZWNJ and harakat, like glossary.json keys', () => {
        expect(key(`می${ZWNJ}خوام`)).toBe('میخوام');
        expect(key('کتابِ')).toBe('کتاب');
        expect(key('كتاب')).toBe('کتاب');
        expect(key('Hello')).toBe('hello');
    });
});
describe('repair', () => {
    const r = (s) => repair(s).text;
    it('adds ZWNJ after می / نمی', () => {
        expect(r('میرم خونه')).toBe(`می${ZWNJ}رم خونه`);
        expect(r('نمی دونم')).toBe(`نمی${ZWNJ}دونم`);
        expect(r(`می${ZWNJ}رم`)).toBe(`می${ZWNJ}رم`);
    });
    it('leaves nouns that start with می alone', () => {
        expect(r('میز و میوه')).toBe('میز و میوه');
    });
    it('joins plural and person suffixes', () => {
        expect(r('کتاب ها رو دیدم')).toBe(`کتاب${ZWNJ}ها رو دیدم`);
        expect(r('خسته ام')).toBe(`خسته${ZWNJ}ام`);
    });
    it('uses Persian punctuation', () => {
        expect(r('خوبی?')).toBe('خوبی؟');
        expect(r('آره, خوبم')).toBe('آره، خوبم');
    });
    it('reports each repair', () => {
        const { repairs } = repair('ميرم خونه ,');
        expect(repairs.map((x) => x.rule)).toContain('zwnj.mi');
    });
});
describe('tokenise', () => {
    it('keeps ZWNJ inside tokens and gives offsets', () => {
        const s = `من نمی${ZWNJ}دونم، ok؟`;
        const t = tokenise(s);
        expect(t.map((x) => x.text)).toEqual(['من', `نمی${ZWNJ}دونم`, 'ok']);
        expect(t[1]?.key).toBe('نمیدونم');
        expect(s.slice(t[1].start, t[1].end)).toBe(`نمی${ZWNJ}دونم`);
        expect(t[2]?.isLatin).toBe(true);
        expect(t[0]?.isPersian).toBe(true);
    });
    it('applies the variant map', () => {
        expect(tokenise('اره')[0]?.key).toBe('آره');
        expect(tokenise('یکم')[0]?.keys).toEqual(['یه', 'کم']);
    });
    it('counts words', () => {
        expect(wordCount('دیروز رفتم خونه. 3')).toBe(3);
    });
});
describe('helpers', () => {
    it('formats Persian digits for display', () => expect(toFaDigits(2027)).toBe('۲۰۲۷'));
    it('detects Finglish', () => {
        expect(mostlyLatin('man nemidoonam')).toBe(true);
        expect(mostlyLatin('من نمی‌دونم چی کار کنم ok')).toBe(false);
    });
    it('flags Arabic letters', () => expect(hasArabicLetters('كتاب')).toBe(true));
});
