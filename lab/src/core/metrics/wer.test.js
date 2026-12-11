import { describe, expect, it } from 'vitest';
import { wer } from './wer';
describe('wer', () => {
    it('is 0 for identical text, ignoring ZWNJ, punctuation and Arabic letters', () => {
        expect(wer('نمی‌دونم، چی کار کنم؟', 'نميدونم چی کار کنم').wer).toBe(0);
    });
    it('counts substitutions, deletions and insertions', () => {
        const r = wer('من دیروز رفتم خونه', 'من دیروز میرم خونه باز');
        expect([r.s, r.d, r.i, r.n]).toEqual([1, 0, 1, 4]);
        expect(r.wer).toBe(0.5);
        const d = wer('من دیروز رفتم خونه', 'من رفتم خونه');
        expect([d.s, d.d, d.i]).toEqual([0, 1, 0]);
    });
    it('treats written variants as the same word', () => {
        expect(wer('اره یه کم', 'آره یکم').wer).toBe(0);
    });
    it('aligns for display', () => {
        expect(wer('سلام خوبی', 'سلام خوب').align.map((a) => a.op)).toEqual(['ok', 'sub']);
    });
});
