import { describe, expect, it } from 'vitest';
import { fluency, roughWpm } from './fluency';
/** Words at a steady pace: each 0.3 s long, 0.1 s apart, with extra gaps inserted before given indexes. */
function speak(words, gaps = {}) {
    let t = 0;
    return words.map((w, i) => {
        t += gaps[i] ?? 0;
        const x = { w, start: t, end: t + 0.3 };
        t += 0.4;
        return x;
    });
}
describe('fluency', () => {
    it('measures words per minute over speaking time', () => {
        const f = fluency(speak(Array(30).fill('خوب')));
        // 30 words: first start 0, last end 29*0.4+0.3 = 11.9 s
        expect(f.speakingSec).toBeCloseTo(11.9);
        expect(f.wpm).toBeCloseTo(30 / (11.9 / 60));
        expect(f.pauses).toBe(0);
        expect(f.mlr).toBe(30);
    });
    it('counts pauses ≥ 250 ms, long pauses ≥ 2 s, the longest pause and mean length of run', () => {
        const ws = speak(['من', 'دیروز', 'رفتم', 'بازار', 'و', 'یه', 'کم', 'میوه', 'خریدم'], { 3: 0.2, 6: 2.5 });
        const f = fluency(ws);
        // gaps: 0.1 everywhere, 0.3 before index 3, 2.6 before index 6
        expect(f.pauses).toBe(2);
        expect(f.longPausesPerMin * (f.speakingSec / 60)).toBeCloseTo(1);
        expect(f.maxPauseSec).toBeCloseTo(2.6);
        expect(f.mlr).toBeCloseTo(3); // runs of 3, 3, 3
        expect(f.longPauses).toHaveLength(1);
        expect(f.longPauses[0]).toMatchObject({ before: 'رفتم بازار و یه', after: 'کم میوه خریدم' });
    });
    it('counts fillers and English separately from Persian words', () => {
        const f = fluency(speak(['من', 'اِم', 'فکر', 'می‌کنم', 'um', 'actually', 'آره']));
        expect(f.words).toBe(4);
        expect(f.filled).toBe(2);
        expect(f.english).toBe(1);
    });
    it('drops words the recogniser is unsure of', () => {
        const ws = speak(['سلام', 'خوبی', 'چطوری']);
        ws[1].p = 0.1;
        expect(fluency(ws).words).toBe(2);
    });
    it('is all zero for no words', () => {
        expect(fluency([]).wpm).toBe(0);
    });
    it('gives a rough wpm from text and duration without timestamps', () => {
        expect(roughWpm('من دیروز اِم رفتم', 30)).toBeCloseTo(6);
    });
});
