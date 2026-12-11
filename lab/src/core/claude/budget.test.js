import { describe, expect, it, beforeEach } from 'vitest';
import { cycleStart, cycleEnd, spendThisCycle } from './budget';
import { db } from '../db/schema';
describe('credit cycle', () => {
    it('runs from the 26th to the 25th', () => {
        expect(cycleStart(new Date(2026, 11, 7)).toDateString()).toBe(new Date(2026, 10, 26).toDateString());
        expect(cycleStart(new Date(2026, 11, 26, 9)).toDateString()).toBe(new Date(2026, 11, 26).toDateString());
        expect(cycleEnd(new Date(2026, 11, 7)).toDateString()).toBe(new Date(2026, 11, 26).toDateString());
        expect(cycleStart(new Date(2027, 0, 3)).toDateString()).toBe(new Date(2026, 11, 26).toDateString());
    });
});
describe('spend', () => {
    beforeEach(async () => {
        await db.delete();
        await db.open();
    });
    it('warns at 70% and pauses at 90%', async () => {
        const now = new Date(2026, 11, 7);
        const add = (usd, at) => db.apiLog.add({ id: String(Math.random()), at, tool: 'daftar', provider: 'anthropic', model: 'm', costUsd: usd, ok: true });
        await add(50, new Date(2026, 10, 20).getTime()); // previous cycle: ignored
        await add(71, new Date(2026, 11, 1).getTime());
        expect((await spendThisCycle(100, 26, now)).level).toBe('warn');
        await add(20, new Date(2026, 11, 2).getTime());
        const s = await spendThisCycle(100, 26, now);
        expect(s.level).toBe('pause');
        expect(s.usd).toBe(91);
    });
});
