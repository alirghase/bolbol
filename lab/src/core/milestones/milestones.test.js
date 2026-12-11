import { beforeEach, describe, expect, it } from 'vitest';
import { db, recordMetric, setHabit } from '../db';
import { ALL_STEPS, FAMILIES, isReached, newlyReached, nextStep, toCelebrate } from './defs';
import { measureAll, passMarks, phrasesKnown } from './measure';
beforeEach(async () => {
    await db.delete();
    await db.open();
    localStorage.clear();
});
describe('milestone definitions', () => {
    it('have unique ids and targets in order within each family', () => {
        expect(new Set(ALL_STEPS.map((s) => s.id)).size).toBe(ALL_STEPS.length);
        for (const f of FAMILIES) {
            const t = f.steps.map((s) => s.target);
            expect(t).toEqual([...t].sort((a, b) => (f.lowerIsBetter ? b - a : a - b)));
        }
    });
    it('line up with the plan pass marks: 600 phrases, 60/80/100 wpm', () => {
        expect(ALL_STEPS.find((s) => s.id === 'phrases.600')?.passMark).toMatch(/Self-test 1/);
        expect(ALL_STEPS.filter((s) => s.family === 'pace').map((s) => s.target)).toEqual([60, 80, 100]);
    });
    it('treat verb time as lower-is-better', () => {
        const step = ALL_STEPS.find((s) => s.id === 'verbs.2000');
        expect(isReached(step, { verbs: 1900 })).toBe(true);
        expect(isReached(step, { verbs: 2100 })).toBe(false);
        expect(isReached(step, {})).toBe(false);
    });
});
describe('newly reached', () => {
    const m = { streak: 8, phrases: 120, tests: [1] };
    it('finds steps not yet stored, skipping switched-off families', () => {
        const ids = newlyReached(m, { 'streak.3': 1 }).map((s) => s.id);
        expect(ids).toEqual(['streak.7', 'phrases.100', 'tests.1']);
        expect(newlyReached(m, {}, ['streak']).map((s) => s.id)).toEqual(['phrases.100', 'tests.1']);
    });
    it('celebrates only the biggest step per family', () => {
        expect(toCelebrate(newlyReached(m, {})).map((s) => s.id)).toEqual(['streak.7', 'phrases.100', 'tests.1']);
    });
    it('shows progress toward the next step', () => {
        expect(nextStep('phrases', m, { 'phrases.100': 1 })).toMatchObject({ step: { id: 'phrases.250' }, progress: 120 / 250 });
        expect(nextStep('verbs', { verbs: 3000 }, {}).progress).toBeCloseTo(0.5);
    });
});
describe('measuring', () => {
    it('counts Persian 1000 phrases past learning in both the Leitner and the FSRS format', () => {
        expect(phrasesKnown({ a: [0, 1, 0], b: [1, 2, 0], c: [3, 9, 1], d: [5, 0, 0, { t: 1 }], e: [0, 0, 0, { t: 2 }], f: 'junk' })).toBe(3);
    });
    it('scores the self-test monologue against each phase pass mark', () => {
        expect(passMarks({ durationSec: 180, maxPauseSec: 4.2, wpm: 55, errorsPerMin: 5 })).toEqual([1]);
        expect(passMarks({ durationSec: 180, maxPauseSec: 6, wpm: 82, errorsPerMin: 3 })).toEqual([2, 3]);
        expect(passMarks({ durationSec: 180, maxPauseSec: 2, wpm: 104, errorsPerMin: 1.5 })).toEqual([1, 2, 3, 4]);
    });
    it('reads every family from the local database', async () => {
        localStorage.setItem('p1000-progress', JSON.stringify({ cards: { x: [2, 0, 0], y: [0, 0, 0] } }));
        await setHabit(2, true);
        await recordMetric('verbs.medianMs', 2400, { tool: 'verb-ladder' });
        await recordMetric('verbs.medianMs', 900, { tool: 'verb-ladder', tags: { form: 'past' } }); // per-form rows don't count
        await recordMetric('verbs.medianMs', 1800, { tool: 'verb-ladder' });
        await recordMetric('speech.wpm', 64, { tool: 'mirror' });
        await recordMetric('write.words', 120, { tool: 'daftar' });
        await recordMetric('write.words', 80, { tool: 'daftar' });
        await db.sessions.bulkPut([
            { id: 's1', tool: 'mirror', startedAt: 1, status: 'done', durationSec: 180, mode: 'self-test', metrics: { wpm: 62, errorsPerMin: 3 }, updatedAt: 1 },
            { id: 's2', tool: 'debrief', startedAt: 2, status: 'analysed', durationSec: 120, updatedAt: 2 },
            { id: 's3', tool: 'daftar', startedAt: 3, status: 'done', durationSec: 999, updatedAt: 3 },
        ]);
        await recordMetric('speech.maxPauseSec', 3.1, { tool: 'mirror', sessionId: 's1' });
        const m = await measureAll();
        expect(m).toMatchObject({ streak: 1, phrases: 1, verbs: 1800, pace: 64, speaking: 5, writing: 200, tests: [1, 2] });
        expect(m.used).toBeUndefined();
    });
});
