import { describe, expect, it } from 'vitest';
import type { HabitNo } from '../db/repos';
import { addDays, plannedFor, rampFor, roundsFor, totalMins, NEEDS, ROUNDS, SUNDAY } from './start';
import { EPISODES, episodeOn, watchUrl } from './majid';
import { WEEKS } from './plan';

const full = (d: string, n: number, h: HabitNo[]) => Object.fromEntries(Array.from({ length: n }, (_, i) => [addDays(d, i), h]));

describe('Start: rounds and the earned ramp', () => {
  it('orders the weekday rounds by value and sizes the levels like the plan', () => {
    expect(ROUNDS[0]!.id).toBe('daily3');
    expect(roundsFor('2026-12-15', 10).map((r) => r.id)).toEqual(['daily3']);
    expect(roundsFor('2026-12-15', 30).map((r) => r.id)).toEqual(['daily3', 'rehearse', 'fix', 'hard']);
    expect(totalMins(roundsFor('2026-12-15', 60))).toBe(60);
    expect(totalMins(roundsFor('2026-12-15', 90))).toBe(90);
    expect(totalMins(roundsFor('2026-12-15', 120))).toBe(120);
    expect(roundsFor('2026-12-20', 60).map((r) => r.id)).toEqual(SUNDAY.map((r) => r.id)); // Sunday
    expect(totalMins(SUNDAY)).toBe(45);
  });

  it('plans 60, then 90, then 120 with 60 on Saturdays and 30 at Christmas', () => {
    expect(plannedFor('2026-12-14')).toBe(60);
    expect(plannedFor('2026-12-22')).toBe(90);
    expect(plannedFor('2026-12-25')).toBe(30);
    expect(plannedFor('2026-12-29')).toBe(120);
    expect(plannedFor('2027-01-02')).toBe(60); // Saturday
  });

  it('starts at 60 and only moves up after 5 of 7 days on target', () => {
    expect(rampFor('2026-12-14', {}).mins).toBe(60);
    const r = rampFor('2026-12-18', full('2026-12-14', 4, NEEDS[60])); // 4 days on target so far
    expect(r.earned).toBe(60);
    const good = rampFor('2026-12-22', full('2026-12-14', 8, NEEDS[60]));
    expect(good.earned).toBe(90);
    expect(good.mins).toBe(90);
  });

  it('makes the day after a miss 30 minutes, and two misses drop a level', () => {
    const d = { ...full('2026-12-14', 6, NEEDS[60]) }; // up to 90 on the 18th
    const r = rampFor('2026-12-21', d); // 20th missed (Sunday), 21st: missed yesterday
    expect(r.mins).toBe(30);
    expect(rampFor('2026-12-23', d).earned).toBe(60); // 20th and 21st missed → drop from 90
  });

  it('counts a Sunday with just the Daily Three as on target', () => {
    const d: Record<string, HabitNo[]> = { ...full('2026-12-14', 6, NEEDS[60]), '2026-12-20': [4] };
    expect(rampFor('2026-12-21', d).mins).toBe(90);
  });
});

describe("Majid's episode of the week", () => {
  it('has a real-looking YouTube id for every plan week and links to the original', () => {
    for (const w of WEEKS) expect(EPISODES[w.n]?.id).toMatch(/^[\w-]{11}$/);
    expect(episodeOn('2026-12-16')?.title).toMatch(/Verb\+Verb/);
    expect(watchUrl('0x1Xuqg4ASI')).toBe('https://www.youtube.com/watch?v=0x1Xuqg4ASI');
  });
});
