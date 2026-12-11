import { describe, expect, it } from 'vitest';
import { fsrsNew, fsrsReview } from './fsrs';
import { newFsrs } from './cards';
describe('fsrs wrapper', () => {
    it('survives a JSON round trip (IndexedDB / export) between reviews', async () => {
        const t0 = Date.UTC(2026, 11, 7, 9);
        let s = await fsrsNew(t0);
        expect(s.due).toBe(t0);
        for (let i = 0; i < 4; i++) {
            s = JSON.parse(JSON.stringify(s));
            s = await fsrsReview(s, 3, s.due);
        }
        expect(s.reps).toBe(4);
        expect(s.due).toBeGreaterThan(t0 + 24 * 3600_000);
        expect(s.stability).toBeGreaterThan(0);
    });
    it('Again keeps the card close, Good pushes it out', async () => {
        const t0 = Date.UTC(2026, 11, 7, 9);
        const n = await fsrsNew(t0);
        const again = await fsrsReview(n, 1, t0);
        const good = await fsrsReview(n, 3, t0);
        expect(again.due).toBeLessThanOrEqual(good.due);
        expect(again.due - t0).toBeLessThan(15 * 60_000);
    });
    it('upgrades placeholder states from before the scheduler existed', async () => {
        const t0 = Date.UTC(2026, 11, 7, 9);
        const s = await fsrsReview(newFsrs(t0), 3, t0);
        expect(s.reps).toBe(1);
        expect(typeof s.due).toBe('number');
    });
});
