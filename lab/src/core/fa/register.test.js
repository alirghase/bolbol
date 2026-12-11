import { describe, expect, it } from 'vitest';
import { readFileSync } from 'node:fs';
import { convert, registerScore, spokenOf, RULES } from './register';
import { tokenise } from './tokenise';
import { REGISTER_PAIRS } from './register-corpus';
// Persian 1000's glossary, the same known-word list the app uses.
const gl = JSON.parse(readFileSync('../glossary.json', 'utf8'));
const lex = { has: (k) => k in gl, gloss: (k) => gl[k] };
const same = (a, b) => tokenise(a).map((t) => t.key).join(' ') === tokenise(b).map((t) => t.key).join(' ');
/** [rule, spoken, formal, which way(s) the rule must hold] */
const GOLDEN = [
    ['stem.short', 'می‌گم', 'می‌گویم', 'both'], ['stem.short', 'می‌شه', 'می‌شود', 'both'], ['stem.short', 'نمی‌خوام', 'نمی‌خواهم', 'both'],
    ['stem.short', 'بیام', 'بیایم', 'both'],
    ['d.e', 'می‌ره', 'می‌رود', 'both'], ['d.e', 'داره', 'دارد', 'both'], ['d.e', 'می‌کنه', 'می‌کند', 'both'],
    ['endings.in', 'می‌رین', 'می‌روید', 'both'], ['endings.in', 'رفتین', 'رفتید', 'both'], ['endings.in', 'می‌کنن', 'می‌کنند', 'both'],
    ['endings.in', 'خورده‌م', 'خورده‌ام', 'both'],
    ['future', 'فردا می‌رم', 'فردا خواهم رفت', 's'], ['future', 'می‌بینیم', 'خواهیم دید', 's'], ['future', 'میاد', 'خواهد آمد', 's'],
    ['an.un', 'خونه', 'خانه', 'both'], ['an.un', 'نمی‌دونم', 'نمی‌دانم', 'both'], ['an.un', 'تهرون', 'تهران', 'both'], ['an.un', 'خوندم', 'خواندم', 'both'],
    ['an.un', 'خونه‌ها', 'خانه‌ها', 'both'],
    ['in.un', 'اونجا', 'آنجا', 'both'], ['in.un', 'اونا رفتن.', 'آن‌ها رفتند.', 'both'], ['in.un', 'اون کتاب', 'آن کتاب', 'both'],
    ['in.un', 'اون رفت', 'او رفت', 'both'], ['in.un', 'اینا', 'این‌ها', 'both'],
    ['ra.ro', 'اینو بخور', 'این را بخور', 'both'], ['ra.ro', 'کتاب رو خوندم', 'کتاب را خواندم', 'both'], ['ra.ro', 'منو دید', 'مرا دید', 'both'],
    ['ra.ro', 'کتابو بده', 'کتاب را بده', 'f'], ['ra.ro', 'کیفمو برداشتم', 'کیفم را برداشتم', 's'],
    ['pron.suffix', 'بهش گفتم', 'به او گفتم', 'both'], ['pron.suffix', 'باهاش رفتم', 'با او رفتم', 'both'], ['pron.suffix', 'ازش پرسیدم', 'از او پرسیدم', 'both'],
    ['pron.suffix', 'بهم بگو', 'به من بگو', 'f'],
    ['pron.clitic', 'خونه‌مون', 'خانه‌مان', 'both'], ['pron.clitic', 'دوستشون', 'دوستشان', 'both'], ['pron.clitic', 'غذاش', 'غذایش', 'both'],
    ['yek.ye', 'یه روز', 'یک روز', 'both'], ['yek.ye', 'یه کتاب خریدم', 'یک کتاب خریدم', 'both'], ['yek.ye', 'یه بار', 'یک بار', 'both'],
    ['ast.e', 'هوا سرده.', 'هوا سرد است.', 'both'], ['ast.e', 'خیلی قشنگه.', 'خیلی قشنگ است.', 'both'], ['ast.e', 'خسته‌ست.', 'خسته است.', 'both'],
    ['ast.e', 'کجاست؟', 'کجا است؟', 's'],
    ['prep.tu', 'توی خونه', 'در خانه', 'f'], ['prep.tu', 'تو تهرون', 'در تهران', 's'], ['prep.tu', 'تو ماشین', 'در ماشین', 's'],
    ['prep.ru', 'رو میز', 'روی میز', 'both'], ['prep.ru', 'گذاشتم رو میز', 'گذاشتم روی میز', 'both'], ['prep.ru', 'رو صندلی نشست', 'روی صندلی نشست', 'both'],
    ['vocab', 'آره', 'بله', 'both'], ['vocab', 'اگه بیای', 'اگر بیایی', 'both'], ['vocab', 'دیگه نه', 'دیگر نه', 'both'], ['vocab', 'یه کم', 'کمی', 'both'],
    ['plural.a', 'کتابا', 'کتاب‌ها', 'both'], ['plural.a', 'دوستام', 'دوست‌هایم', 'both'], ['plural.a', 'کتابای من', 'کتاب‌های من', 'both'],
];
describe('register rules', () => {
    it.each(GOLDEN.filter((g) => g[3] !== 's'))('%s: %s → formal', (rule, spoken, formal) => {
        const r = convert(spoken, 'toFormal', lex);
        expect(r.text).toBe(formal);
        expect(r.changes.flatMap((c) => c.rules)).toContain(rule);
    });
    it.each(GOLDEN.filter((g) => g[3] !== 'f'))('%s: %s → spoken', (rule, spoken, formal) => {
        const r = convert(formal, 'toSpoken', lex);
        expect(r.text).toBe(spoken);
        expect(r.changes.flatMap((c) => c.rules)).toContain(rule);
    });
    it('has at least three golden tests per rule', () => {
        for (const id of Object.keys(RULES))
            expect(GOLDEN.filter((g) => g[0] === id).length, id).toBeGreaterThanOrEqual(3);
    });
});
describe('guards: uncertain cases are left alone', () => {
    it.each([
        ['رفتن به مدرسه سخته.', 'رفتن'], // infinitive or "they went"
        ['میدونه.', 'میدونه'], // "knows" or "is a square"
        ['تو کجایی؟', 'تو'], // "you", not "in"
        ['همه اومدن.', 'همه'], // a word ending in ه, not a copula
        ['خونه', 'خانه'],
    ])('%s', (spoken, keep) => {
        expect(convert(spoken, 'toFormal', lex).text).toContain(keep);
    });
    it('keeps Latin, numbers and punctuation exactly', () => {
        expect(convert('ساعت 5 میام، OK?', 'toFormal', lex).text).toBe('ساعت 5 می‌آیم، OK?');
    });
    it('keeps «یک» before numbers and as a time', () => {
        expect(convert('ساعت یک می‌آیم.', 'toSpoken', lex).text).toBe('ساعت یک میام.');
    });
});
describe('output', () => {
    it('maps every change to a rule id (none unexplained)', () => {
        const r = convert('اون فردا میاد خونه‌مون، اینو بهش بگو.', 'toFormal', lex);
        expect(r.changes.length).toBeGreaterThan(4);
        for (const c of r.changes) {
            expect(c.rules.length).toBeGreaterThan(0);
            for (const id of c.rules)
                expect(RULES[id]).toBeDefined();
        }
        expect(r.pieces.map((p) => p.text).join('')).toBe(r.text);
    });
    it('writes Persian letters and ZWNJ', () => {
        const t = convert('نمی‌دونم چی کار کنم', 'toFormal', lex).text;
        expect(t).toBe('نمی‌دانم چه کار کنم');
        expect(/[يك]/.test(convert('كتابا رو بده', 'toFormal', lex).text)).toBe(false);
    });
    it('suggests a direction from the register score', () => {
        expect(registerScore('من نمی‌دونم اون کجاست، بهش بگو بیاد.', lex).suggest).toBe('toFormal');
        expect(registerScore('او در خانه است و نمی‌داند کجا خواهد رفت.', lex).suggest).toBe('toSpoken');
    });
    it('gives the spoken form of one formal word', () => {
        expect(spokenOf('می‌گوید', lex)).toBe('می‌گه');
        expect(spokenOf('کتاب', lex)).toBeUndefined();
    });
});
describe('sentence-pair corpus (synthetic, waiting for a native check)', () => {
    const rows = REGISTER_PAIRS.map((p) => [p.spoken, p.formal]);
    it('rules engine exact match ≥ 70% each way', () => {
        const toFormal = rows.filter(([s, f]) => same(convert(s, 'toFormal', lex).text, f)).length / rows.length;
        const toSpoken = rows.filter(([s, f]) => same(convert(f, 'toSpoken', lex).text, s)).length / rows.length;
        expect(toFormal).toBeGreaterThanOrEqual(0.7);
        expect(toSpoken).toBeGreaterThanOrEqual(0.7);
    });
});
