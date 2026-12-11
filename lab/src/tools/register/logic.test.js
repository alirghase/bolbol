import 'fake-indexeddb/auto';
import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../core/db';
import { convert, REGISTER_PAIRS } from '../../core/fa';
import { checkFlip, engineCoverage, pairCard, polishInput, practiceSet, savePair, savePracticeRound } from './logic';
const pair = REGISTER_PAIRS.find((p) => p.spoken.startsWith('اینو بهش'));
beforeEach(async () => {
    await db.delete();
    await db.open();
});
describe('flip it yourself', () => {
    it('accepts the target, ignoring half-spaces and punctuation', () => {
        expect(checkFlip(pair, 'toFormal', 'این را به او بده').correct).toBe(true);
        expect(checkFlip(pair, 'toSpoken', 'اینو بهش بده!').correct).toBe(true);
    });
    it('names the rules a wrong flip missed', () => {
        const c = checkFlip(pair, 'toFormal', 'اینو به او بده');
        expect(c.correct).toBe(false);
        expect(c.missed.map((m) => m.rule)).toEqual(['ra.ro']);
    });
    it('logs missed rules as register errors, a score, and habit 7 after three flips', async () => {
        const items = [0, 1, 2].map((n) => ({ pair, dir: 'toFormal', answer: n ? 'این را به او بده' : 'اینو به او بده', check: checkFlip(pair, 'toFormal', n ? 'این را به او بده' : 'اینو به او بده') }));
        await savePracticeRound(items, Date.UTC(2026, 11, 7, 12));
        const errors = await db.errors.toArray();
        expect(errors).toHaveLength(1);
        expect(errors[0]).toMatchObject({ type: 'register.too-casual', channel: 'writing', wrong: 'اینو', right: 'این را', source: { tool: 'register' } });
        expect((await db.metrics.where('name').equals('register.practice').first())?.value).toBe(67);
        expect(Object.keys((await db.habits.toArray())[0].done)).toContain('7');
    });
    it('logs bookish forms when flipping to spoken', async () => {
        const c = checkFlip(pair, 'toSpoken', 'این را بهش بده');
        await savePracticeRound([{ pair, dir: 'toSpoken', answer: 'این را بهش بده', check: c }]);
        expect((await db.errors.toArray()).map((e) => e.type)).toEqual(['register.bookish']);
    });
    it('makes a practice set of five, short ones first', () => {
        const s = practiceSet(5, 42);
        expect(s).toHaveLength(5);
        for (let i = 1; i < s.length; i++)
            expect(s[i].spoken.length).toBeGreaterThanOrEqual(s[i - 1].spoken.length);
    });
});
describe('cards and polish', () => {
    it('saves a pair once, spoken on the front, with the source set', async () => {
        expect(await savePair(pair.spoken, pair.formal, pair.en)).toBe('saved');
        expect(await savePair(pair.spoken, pair.formal, pair.en)).toBe('exists');
        const c = (await db.cards.toArray())[0];
        expect(c).toMatchObject({ fa: pair.spoken, formal: pair.formal, kind: 'sentence', source: { tool: 'register' } });
        expect(pairCard('كتاب', 'كتاب', '').fa).toBe('کتاب');
    });
    it('sends the original, the target and the rules draft, and nothing above it', () => {
        const draft = convert(pair.spoken, 'toFormal');
        const input = polishInput(pair.spoken, 'toFormal', draft.text);
        expect(input).toContain('<target_register>formal written Persian</target_register>');
        expect(input).toContain(`<draft>\n${draft.text}\n</draft>`);
    });
    it('reports the share of changes the rules made', () => {
        expect(engineCoverage(3, 1)).toBe(75);
        expect(engineCoverage(0, 0)).toBe(100);
    });
});
