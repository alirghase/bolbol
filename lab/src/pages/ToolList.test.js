import { describe, expect, it } from 'vitest';
import { planTools } from './ToolList';
describe('focus mode', () => {
    it("keeps the day's tools in Practice and folds the rest with the week they're next used", () => {
        const { now, nextWeek } = planTools('2026-12-16'); // week 1
        for (const t of ['phrases', 'verb-ladder', 'mirror', 'debrief', 'sara', 'listening', 'daftar'])
            expect(now.has(t)).toBe(true);
        for (const t of ['use-it', 'mine', 'popup-reader', 'reader', 'register'])
            expect(now.has(t)).toBe(false);
        expect(nextWeek.get('register')).toBeGreaterThan(1);
    });
});
