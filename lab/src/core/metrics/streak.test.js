import { describe, expect, it } from 'vitest';
import { lastDates, streak } from './streak';
describe('never-miss-twice streak', () => {
    it('counts days with a habit and forgives one missed day', () => {
        expect(streak(['2026-12-01', '2026-12-02', '2026-12-04', '2026-12-05'], '2026-12-05').days).toBe(4);
    });
    it('ends after two missed days in a row', () => {
        expect(streak(['2026-12-01', '2026-12-04', '2026-12-05'], '2026-12-05').days).toBe(2);
    });
    it("doesn't break before today is over", () => {
        const s = streak(['2026-12-03', '2026-12-04'], '2026-12-05');
        expect(s.days).toBe(2);
        expect(s.missedYesterday).toBe(false);
    });
    it('warns after one miss', () => {
        const s = streak(['2026-12-03'], '2026-12-05');
        expect(s.days).toBe(1);
        expect(s.missedYesterday).toBe(true);
        expect(streak([], '2026-12-05').days).toBe(0);
    });
    it('lists the last n dates', () => {
        expect(lastDates('2026-12-02', 3)).toEqual(['2026-11-30', '2026-12-01', '2026-12-02']);
    });
});
