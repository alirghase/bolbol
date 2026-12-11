import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, londonDate, setHabit } from '../core/db';
import { celebrations, checkNow } from './milestones';
import { initSettings, settings, updateSettings } from './state';
function day(n) {
    const t = new Date(`${londonDate()}T12:00:00Z`);
    t.setUTCDate(t.getUTCDate() - n);
    return t.toISOString().slice(0, 10);
}
beforeEach(async () => {
    await db.delete();
    await db.open();
    await initSettings();
    celebrations.value = [];
    vi.restoreAllMocks();
});
describe('milestone check', () => {
    it('records what is already done on first run without a celebration', async () => {
        for (const n of [0, 1, 2])
            await setHabit(2, true, day(n));
        await checkNow();
        expect(settings.value.milestones?.reached['streak.3']).toBeGreaterThan(0);
        expect(celebrations.value).toEqual([]);
    });
    it('celebrates a new step and sends one generic phone notification', async () => {
        const f = vi.spyOn(globalThis, 'fetch').mockImplementation(async () => new Response('{}'));
        await updateSettings({ notify: { server: 'https://ntfy.sh', topic: 'bolbol-t', milestones: true, details: false, nudge: false, nudgeTime: '20:00' } });
        await checkNow(); // seeds
        for (const n of [0, 1, 2])
            await setHabit(2, true, day(n));
        await checkNow();
        expect(celebrations.value.map((s) => s.id)).toEqual(['streak.3']);
        await vi.waitFor(() => expect(f).toHaveBeenCalled());
        const body = JSON.parse(f.mock.calls[0][1].body);
        expect(body.message).not.toMatch(/streak/i); // details off: nothing about progress leaves the phone
        await checkNow();
        expect(celebrations.value).toHaveLength(1); // not celebrated twice
    });
    it('stays quiet for a switched-off family', async () => {
        await updateSettings({ milestones: { off: ['streak'], reached: {}, seeded: true } });
        for (const n of [0, 1, 2])
            await setHabit(2, true, day(n));
        await checkNow();
        expect(celebrations.value).toEqual([]);
    });
});
