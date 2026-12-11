import { describe, expect, it } from 'vitest';
import { MAX_SEC, MIN_SEC, segmentWords, spreadTimes } from './segment';
/** A synthetic stream: one word every 0.45 s, a longer pause after each sentence end. */
function stream(n, pauseEvery = 9) {
    const out = [];
    let t = 0.2;
    for (let i = 0; i < n; i++) {
        const end = (i + 1) % pauseEvery === 0;
        out.push({ w: end ? `کلمه${i}.` : `کلمه${i}`, start: t, end: t + 0.35 });
        t += end ? 1.1 : 0.45;
    }
    return out;
}
describe('segmentWords (Clip Miner acceptance 3)', () => {
    it('keeps every segment within 5–15 s except a short final one', () => {
        for (const n of [12, 40, 97, 230]) {
            const segs = segmentWords(stream(n));
            segs.slice(0, -1).forEach((s) => {
                expect(s.end - s.start).toBeGreaterThanOrEqual(MIN_SEC);
                expect(s.end - s.start).toBeLessThanOrEqual(MAX_SEC);
            });
            expect(segs.at(-1).end - segs.at(-1).start).toBeLessThanOrEqual(MAX_SEC);
        }
    });
    it('never splits or drops a word', () => {
        const words = stream(120);
        const segs = segmentWords(words);
        expect(segs.flatMap((s) => s.words)).toEqual(words);
        expect(segs.map((s) => s.text).join(' ')).toBe(words.map((w) => w.w).join(' '));
    });
    it('breaks at a sentence end and pause rather than mid-phrase', () => {
        const segs = segmentWords(stream(60));
        expect(segs.slice(0, -1).every((s) => s.words.at(-1).w.endsWith('.'))).toBe(true);
    });
    it('takes what fits when there is no pause at all', () => {
        const flat = Array.from({ length: 80 }, (_, i) => ({ w: `w${i}`, start: i * 0.4, end: i * 0.4 + 0.4 }));
        const segs = segmentWords(flat);
        segs.slice(0, -1).forEach((s) => expect(s.end - s.start).toBeLessThanOrEqual(MAX_SEC));
        expect(segs.flatMap((s) => s.words).length).toBe(80);
    });
    it('joins a tiny tail onto the segment before', () => {
        const words = stream(9 * 2 + 1);
        const segs = segmentWords(words);
        expect(segs.at(-1).end - segs.at(-1).start).toBeGreaterThan(2);
    });
});
describe('spreadTimes', () => {
    it('spreads words in order across the stretch', () => {
        const w = spreadTimes('سلام خوبی چه خبر', 10, 14);
        expect(w.map((x) => x.w)).toEqual(['سلام', 'خوبی', 'چه', 'خبر']);
        expect(w[0].start).toBe(10);
        expect(w.at(-1).end).toBeLessThanOrEqual(14);
        for (let i = 1; i < w.length; i++)
            expect(w[i].start).toBeGreaterThan(w[i - 1].start);
    });
});
