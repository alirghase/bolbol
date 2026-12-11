import { describe, expect, it } from 'vitest';
import { normalise } from '../fa';
import { INTENSIVE, LIGHT, MISSIONS, PLACEMENT, WEEKS, speakShare, total, weekFor } from './plan';
import { SCENARIOS } from '../../tools/sara/prompts';

describe('personal plan', () => {
  it('has 26 consecutive Monday weeks ending in the re-sit week', () => {
    expect(WEEKS).toHaveLength(26);
    WEEKS.forEach((w, i) => {
      expect(w.n).toBe(i + 1);
      expect(new Date(`${w.start}T00:00:00Z`).getUTCDay()).toBe(1);
      if (i) expect(Date.parse(w.start) - Date.parse(WEEKS[i - 1]!.start)).toBe(7 * 86_400_000);
    });
    expect(weekFor('2027-06-09')?.week.n).toBe(26);
    expect(weekFor('2027-06-14')).toBeNull();
  });

  it('gives a friend topic for every day', () => {
    for (const w of WEEKS) expect(w.topics).toHaveLength(7);
  });

  it('puts each monthly mini-test in the week that holds the 9th', () => {
    for (const [date, n] of [['2027-01-09', 4], ['2027-02-09', 9], ['2027-03-09', 13], ['2027-04-09', 17], ['2027-05-09', 21]] as const) {
      const w = weekFor(date)!.week;
      expect(w.n).toBe(n);
      expect(w.event).toMatch(/Mini-test/);
    }
  });

  it('shows week 1 as upcoming before it starts and picks the weekday topic', () => {
    expect(weekFor('2026-12-11')).toMatchObject({ upcoming: true, week: { n: 1 } });
    expect(weekFor('2026-12-16')).toMatchObject({ upcoming: false, day: 2, week: { n: 1 } });
  });

  it('stores Persian with Persian letters (rule 1)', () => {
    for (const w of WEEKS) for (const t of [w.title, w.drill.spoken, w.drill.formal]) expect(t).toBe(normalise(t));
  });

  it('records the four skills from the placement exam', () => {
    expect(PLACEMENT.results.map((r) => r.skill)).toEqual(['Speaking', 'Listening', 'Reading', 'Writing']);
  });

  it('keeps the full day at 2 hours, mostly speaking, and the 1-hour day as its first blocks', () => {
    expect(total(INTENSIVE)).toBe(120);
    expect(speakShare(INTENSIVE)).toBeGreaterThanOrEqual(0.55);
    expect(total(LIGHT)).toBe(60);
    expect(LIGHT).toEqual(INTENSIVE.slice(0, LIGHT.length));
    expect(INTENSIVE[0]!.what).toBe('Daily Three');
  });

  it('points every early mission at two real Sara scenarios', () => {
    const ids = SCENARIOS.map((s) => s.id);
    for (const m of Object.values(MISSIONS)) for (const id of m.sara) expect(ids).toContain(id);
  });
});
