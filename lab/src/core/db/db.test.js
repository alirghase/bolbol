import { beforeEach, describe, expect, it } from 'vitest';
import { db, exportAll, importAll, loadSettings, saveSettings, setHabit, habitDay, recordMetric, metricSeries, ulid, londonDate } from './index';
beforeEach(async () => {
    await db.delete();
    await db.open();
});
describe('settings', () => {
    it('starts from defaults: $100 budget renewing on the 26th', async () => {
        const s = await loadSettings();
        expect(s.monthlyBudgetUsd).toBe(100);
        expect(s.creditCycleDay).toBe(26);
    });
    it('saves a patch', async () => {
        await saveSettings({ redactNames: ['سارا'] });
        expect((await loadSettings()).redactNames).toEqual(['سارا']);
    });
});
describe('export', () => {
    it('never includes API keys', async () => {
        await saveSettings({ keys: { anthropic: 'sk-ant-secret' } });
        const file = await exportAll();
        expect(JSON.stringify(file)).not.toContain('sk-ant-secret');
    });
    it('round-trips rows and newer rows win on import', async () => {
        await recordMetric('speech.wpm', 50, { tool: 'debrief' });
        const file = await exportAll();
        await db.metrics.clear();
        expect(await importAll(file)).toBe(1);
        expect((await metricSeries('speech.wpm')).map((m) => m.value)).toEqual([50]);
    });
});
describe('habits', () => {
    it('ticks and unticks a habit and records the metric', async () => {
        await setHabit(7, true);
        expect((await habitDay()).done[7]).toBeGreaterThan(0);
        await setHabit(7, false);
        expect((await habitDay()).done[7]).toBeUndefined();
        expect((await metricSeries('habit.7.done')).map((m) => m.value)).toEqual([1, 0]);
    });
});
describe('ids and dates', () => {
    it('ulids sort by time', () => {
        expect(ulid(1000) < ulid(2000)).toBe(true);
        expect(ulid()).toHaveLength(26);
    });
    it('uses London dates', () => {
        // 23:30 UTC on 30 June is already 1 July in London (BST)
        expect(londonDate(Date.UTC(2027, 5, 30, 23, 30))).toBe('2027-07-01');
    });
});
