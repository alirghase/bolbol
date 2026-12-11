import { beforeEach, describe, expect, it } from 'vitest';
import { db, metricSeries, ulid } from '../../core/db';
import { cellId, verbById } from '../../core/fa/verbs';
import { Queue, buildErrorReplay, buildLadder, buildMixed, gradeFor, openRungs, recordAnswer, rungStatus, saveSession, summarise, verbReviews, } from './logic';
beforeEach(async () => {
    await db.delete();
    await db.open();
});
const raftan = verbById('raftan');
async function answerRung(form, correct, ms, times = 1) {
    for (let t = 0; t < times; t++)
        for (const p of ['1s', '2s', '3s', '1p', '2p', '3p'])
            await recordAnswer(cellId('raftan', form, p), correct, ms);
}
describe('answers', () => {
    it('creates the cell card lazily and logs elapsedMs (criterion 4)', async () => {
        const id = cellId('raftan', 'present', '1s');
        await recordAnswer(id, true, 1234);
        const card = await db.cards.get(id);
        expect(card?.kind).toBe('verb-form');
        expect(card?.fa).toBe('می‌رم');
        const [r] = await verbReviews();
        expect(r).toMatchObject({ cardId: id, elapsedMs: 1234, rating: 3, tool: 'verb-ladder' });
    });
    it('grades slow answers as Hard and misses as Again', () => {
        expect(gradeFor(true, 900)).toBe(3);
        expect(gradeFor(true, 2500)).toBe(2);
        expect(gradeFor(false, 500)).toBe(1);
    });
});
describe('rung unlock (criterion 6)', () => {
    it('needs ≥ 80% and a median under 1.5 s', async () => {
        expect(openRungs(raftan, []).open).toEqual(['present']);
        await answerRung('present', true, 2500); // right but slow
        let rv = await verbReviews();
        expect(rungStatus(raftan, 'present', rv).passed).toBe(false);
        expect(openRungs(raftan, rv).current.need).toMatch(/more fast correct answer/);
        await answerRung('present', true, 900);
        await answerRung('present', true, 900);
        rv = await verbReviews();
        expect(rungStatus(raftan, 'present', rv).passed).toBe(true);
        expect(openRungs(raftan, rv).open).toEqual(['present', 'past']);
    });
    it('stays locked when accuracy is low', async () => {
        await answerRung('present', false, 800, 2);
        expect(openRungs(raftan, await verbReviews()).open).toEqual(['present']);
    });
});
describe('queue (criterion 3)', () => {
    it('never shows a cell more than twice unless it was answered wrong', () => {
        const ids = ['a', 'b', 'a', 'c', 'a', 'a', 'b'];
        const q = new Queue(ids);
        const shown = [];
        for (let i = 0; i < 50 && q.next(); i++) {
            const x = q.next();
            shown.push(x);
            q.answer(x, true);
        }
        expect(shown.filter((x) => x === 'a').length).toBeLessThanOrEqual(2);
    });
    it('brings a missed cell back a few items later', () => {
        const q = new Queue(['a', 'b', 'c', 'd', 'e']);
        q.answer('a', false);
        expect(q.items.indexOf('a')).toBe(3);
    });
});
describe('sessions', () => {
    it('mixed sessions have 30 items from open rungs only', async () => {
        const ids = await buildMixed(Date.now(), 30, () => 0.3);
        expect(ids).toHaveLength(30);
        expect(new Set(ids).size).toBe(30);
        expect(ids.every((id) => id.split(':')[2] === 'present')).toBe(true);
    });
    it('ladder drills the current rung for each person, twice', async () => {
        const ids = await buildLadder('raftan', () => 0.5);
        expect(ids.slice(0, 6)).toEqual(['1s', '2s', '3s', '1p', '2p', '3p'].map((p) => cellId('raftan', 'present', p)));
    });
    it('verb errors from Debrief become Error-replay drills (criterion 5)', async () => {
        await db.errors.add({
            id: ulid(), at: Date.now(), source: { tool: 'debrief' }, channel: 'speech', type: 'verb.subjunctive', wrong: 'می‌خوام می‌رم',
            right: 'می‌خوام برم', context: '', explanation: '', severity: 2, selfCorrected: false, friendCorrected: false, correctUsesSince: 0,
        });
        const { ids } = await buildErrorReplay();
        expect(ids).toContain(cellId('raftan', 'subjunctive', '1s'));
    });
    it('saves verbs.medianMs and verbs.accuracy per tense (criterion 7)', async () => {
        const answers = [
            { id: cellId('raftan', 'present', '1s'), correct: true, ms: 800, at: 1 },
            { id: cellId('raftan', 'present', '2s'), correct: false, ms: 3000, at: 2 },
            { id: cellId('raftan', 'past', '1s'), correct: true, ms: 1200, at: 3 },
        ];
        const s = summarise(answers);
        expect(s).toMatchObject({ n: 3, right: 2, medianMs: 1000, slowOn: 'present' });
        await saveSession(answers);
        const acc = await metricSeries('verbs.accuracy');
        expect(acc.find((r) => !r.tags)?.value).toBeCloseTo(2 / 3);
        expect(acc.find((r) => r.tags?.form === 'present')?.value).toBe(0.5);
        expect((await metricSeries('verbs.medianMs')).length).toBe(3);
    });
});
