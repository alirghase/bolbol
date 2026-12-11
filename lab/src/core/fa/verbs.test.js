import { describe, expect, it } from 'vitest';
import { VERBS, accepts, conjugate, englishCue, formsOf, identify, parseCellId, personsOf, verbById, cellId } from './verbs';
const v = (id) => verbById(id);
const sp = (id, f, p) => conjugate(v(id), f, p).spoken.replaceAll('‌', '|');
const fo = (id, f, p) => conjugate(v(id), f, p).formal.replaceAll('‌', '|');
describe('conjugation engine', () => {
    // Hand-checked forms; | marks ZWNJ.
    it.each([
        ['raftan', 'present', '1s', 'می|رم', 'می|روم'],
        ['raftan', 'present', '3s', 'می|ره', 'می|رود'],
        ['raftan', 'subjunctive', '1s', 'برم', 'بروم'],
        ['raftan', 'imperative', '2s', 'برو', 'برو'],
        ['raftan', 'presPerfect', '1s', 'رفته|م', 'رفته|ام'],
        ['raftan', 'presPerfect', '3s', 'رفته', 'رفته است'],
        ['raftan', 'pastPerfect', '1s', 'رفته بودم', 'رفته بودم'],
        ['raftan', 'pastProg', '1s', 'داشتم می|رفتم', 'داشتم می|رفتم'],
        ['amadan', 'present', '1s', 'میام', 'می|آیم'],
        ['amadan', 'present', '3s', 'میاد', 'می|آید'],
        ['amadan', 'subjunctive', '1s', 'بیام', 'بیایم'],
        ['amadan', 'imperfect', '1s', 'میومدم', 'می|آمدم'],
        ['amadan', 'negPast', '1s', 'نیومدم', 'نیامدم'],
        ['amadan', 'negPresent', '3s', 'نمیاد', 'نمی|آید'],
        ['amadan', 'imperative', '2s', 'بیا', 'بیا'],
        ['amadan', 'imperative', '2p', 'بیاین', 'بیایید'],
        ['khastan', 'present', '1s', 'می|خوام', 'می|خواهم'],
        ['khastan', 'present', '3s', 'می|خواد', 'می|خواهد'],
        ['goftan', 'imperative', '2s', 'بگو', 'بگو'],
        ['goftan', 'present', '3p', 'می|گن', 'می|گویند'],
        ['dadan', 'imperative', '2s', 'بده', 'بده'],
        ['avardan', 'present', '1s', 'میارم', 'می|آورم'],
        ['avardan', 'subjunctive', '1s', 'بیارم', 'بیاورم'],
        ['avardan', 'negPast', '1s', 'نیاوردم', 'نیاوردم'],
        ['gozashtan', 'subjunctive', '1s', 'بذارم', 'بگذارم'],
        ['neshastan', 'imperative', '2s', 'بشین', 'بنشین'],
        ['danestan', 'negPresent', '1s', 'نمی|دونم', 'نمی|دانم'],
        ['tavanestan', 'subjunctive', '1s', 'بتونم', 'بتوانم'],
        ['kaar-kardan', 'subjunctive', '1s', 'کار کنم', 'کار کنم'],
        ['kaar-kardan', 'presProg', '1s', 'دارم کار می|کنم', 'دارم کار می|کنم'],
        ['harf-zadan', 'subjunctive', '1p', 'حرف بزنیم', 'حرف بزنیم'],
        ['zang-zadan', 'imperative', '2s', 'زنگ بزن', 'زنگ بزن'],
        ['gush-dadan', 'imperative', '2s', 'گوش بده', 'گوش بده'],
        ['yad-gereftan', 'negPast', '3s', 'یاد نگرفت', 'یاد نگرفت'],
        ['dashtan', 'present', '3s', 'داره', 'دارد'],
        ['dashtan', 'negPresent', '1s', 'ندارم', 'ندارم'],
        ['dashtan', 'subjunctive', '1s', 'داشته باشم', 'داشته باشم'],
        ['budan', 'present', '3s', 'هست', 'است'],
        ['budan', 'negPresent', '1s', 'نیستم', 'نیستم'],
        ['budan', 'subjunctive', '3s', 'باشه', 'باشد'],
        ['residan', 'subjunctive', '1p', 'برسیم', 'برسیم'],
        ['residan', 'present', '3s', 'می|رسه', 'می|رسد'],
        ['porsidan', 'negPast', '1s', 'نپرسیدم', 'نپرسیدم'],
        ['tavanestan', 'negPast', '1s', 'نتونستم', 'نتوانستم'],
        ['tavanestan', 'past', '3s', 'تونست', 'توانست'],
        ['peyda-kardan', 'subjunctive', '3s', 'پیدا کنه', 'پیدا کند'],
        ['peyda-kardan', 'negPast', '1s', 'پیدا نکردم', 'پیدا نکردم'],
        ['neshun-dadan', 'imperative', '2s', 'نشون بده', 'نشان بده'],
        ['neshun-dadan', 'subjunctive', '3s', 'نشون بده', 'نشان بدهد'],
        ['esterahat-kardan', 'present', '1s', 'استراحت می|کنم', 'استراحت می|کنم'],
    ])('%s %s %s → %s / %s', (id, f, p, spoken, formal) => {
        expect(sp(id, f, p)).toBe(spoken);
        expect(fo(id, f, p)).toBe(formal);
    });
    it('matches the golden table for every verb, form and person', async () => {
        const lines = [];
        for (const verb of VERBS)
            for (const f of formsOf(verb))
                for (const p of personsOf(f)) {
                    const c = conjugate(verb, f, p);
                    lines.push(`${verb.id}\t${f}\t${p}\t${c.spoken}\t${c.formal}\t${c.variants.join('،')}`);
                }
        await expect(lines.join('\n') + '\n').toMatchFileSnapshot('./__fixtures__/verbs.golden.tsv');
    });
    it('never produces Arabic letters or doubled ZWNJ', () => {
        for (const verb of VERBS)
            for (const f of formsOf(verb))
                for (const p of personsOf(f)) {
                    const c = conjugate(verb, f, p);
                    for (const s of [c.spoken, c.formal, ...c.variants]) {
                        expect(s).not.toMatch(/[يك]/);
                        expect(s).not.toMatch(/‌‌|‌ | ‌/);
                    }
                }
    });
    it('stative verbs have no progressive and some have no command', () => {
        expect(formsOf(v('khastan'))).not.toContain('presProg');
        expect(formsOf(v('danestan'))).not.toContain('imperative');
        expect(formsOf(v('raftan'))).toContain('presProg');
        expect(personsOf('imperative')).toEqual(['2s', '2p']);
    });
});
describe('accepts', () => {
    const c = conjugate(v('khastan'), 'present', '1s');
    it('takes the spoken form with or without ZWNJ, and the formal form', () => {
        expect(accepts(c, 'می‌خوام')).toBe(true);
        expect(accepts(c, 'میخوام')).toBe(true);
        expect(accepts(c, 'می‌خواهم')).toBe(true);
        expect(accepts(c, 'می‌خوای')).toBe(false);
    });
    it('takes both میام and می‌آم, and رفتم for spoken رفته‌م', () => {
        expect(accepts(conjugate(v('amadan'), 'present', '1s'), 'می‌آم')).toBe(true);
        expect(accepts(conjugate(v('raftan'), 'presPerfect', '1s'), 'رفتم')).toBe(true);
    });
    it('does not take another person’s form as a variant', () => {
        expect(accepts(conjugate(v('amadan'), 'present', '1p'), 'می‌آیم')).toBe(false);
    });
    it('normalises Arabic ي/ك from speech recognition', () => {
        expect(accepts(conjugate(v('kardan'), 'present', '1s'), 'مي‌كنم')).toBe(true);
    });
});
describe('identify and cell ids', () => {
    it('finds the verb form in a correction', () => {
        expect(identify('نیومدم')).toMatchObject({ verb: { id: 'amadan' }, form: 'negPast', person: '1s' });
        expect(identify('باید برم خونه')).toMatchObject({ verb: { id: 'raftan' }, form: 'subjunctive', person: '1s' });
        expect(identify('سلام')).toBeUndefined();
    });
    it('round-trips cell ids', () => {
        expect(parseCellId(cellId('raftan', 'past', '3p'))).toMatchObject({ verb: { id: 'raftan' }, form: 'past', person: '3p' });
        expect(parseCellId('v:nope:past:1s')).toBeUndefined();
    });
});
describe('English cues', () => {
    it('include person and time so the answer is unique', () => {
        expect(englishCue(v('raftan'), 'past', '1p')).toBe('We went (yesterday)');
        expect(englishCue(v('raftan'), 'present', '3s')).toBe('He/she goes (in general)');
        expect(englishCue(v('khordan'), 'presProg', '2s')).toBe('You are eating right now');
        expect(englishCue(v('tavanestan'), 'negPresent', '1s')).toBe('I am not able to');
        expect(englishCue(v('raftan'), 'imperative', '2p')).toBe('Go! (to a group, or politely)');
    });
});
