import { describe, expect, it } from 'vitest';
import { dayStart, deckStats } from './p1000-stats';
import type { P1000Card } from './p1000';

const now = new Date(2026, 11, 7, 19, 0).getTime();
const today = Math.floor(Date.UTC(2026, 11, 7) / 864e5);
const fs = (t: number, s: number, due: number, g: number) => ({ s, d: 5, t, r: 1, l: 0, due, g });

describe('deckStats', () => {
  it('maps a day number back to local midnight', () => {
    expect(dayStart(today)).toBe(new Date(2026, 11, 7).getTime());
  });

  it('counts new, learning, young and mature phrases, due counts and last answers', () => {
    const progress: Record<string, P1000Card> = {
      a: [0, today, 1], // old Leitner card, just failed: learning, due today
      b: [5, today + 1, 0], // old card, 35-day box: mature, due tomorrow
      c: [1, today, 0, fs(1, 2.3, now + 10 * 60e3, 3)], // learning step, due later today
      d: [3, today + 5, 0, fs(2, 8, now + 5 * 864e5, 2)], // young review card answered Hard
      e: [5, today + 40, 0, fs(2, 40, now + 40 * 864e5, 4)], // mature, answered Easy
      f: [0, today, 1, fs(3, 0.5, now - 1000, 1)], // relearning after Again
    };
    const s = deckStats(['a', 'b', 'c', 'd', 'e', 'f', 'g', 'h'], progress, now);
    expect(s).toMatchObject({ total: 8, fresh: 2, learning: 3, young: 1, mature: 2, dueToday: 3, dueTomorrow: 1 });
    expect(s.last).toEqual({ again: 1, hard: 1, good: 1, easy: 1 });
  });
});

describe('core set', () => {
  it('recognises core ids only', async () => {
    const { isCore } = await import('./p1000-stats');
    expect(['c-0001', 'c-0754', 'b-001', 'w001-01'].map(isCore)).toEqual([true, true, false, false]);
  });
});
