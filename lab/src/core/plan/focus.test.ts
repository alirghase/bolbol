import { describe, expect, it } from 'vitest';
import { normalise } from '../fa';
import { ERROR_TYPES } from '../fa/taxonomy';
import { FOCUS_ERRORS, MIN_RECENT_ERRORS, focusCounts, focusFor, learnerContext, type ContextError } from './focus';
import type { ErrorType } from '../fa/taxonomy';
import { INTENSIVE, LIGHT, dayFor } from './plan';

const DAY = 86_400_000;
const NOW = Date.parse('2027-01-20T12:00:00Z');

describe('focus errors', () => {
  it('only uses types from the fixed taxonomy and Persian letters', () => {
    for (const f of FOCUS_ERRORS) {
      for (const t of f.types) expect(ERROR_TYPES).toContain(t);
      expect(f.label).toBe(normalise(f.label));
    }
  });

  it('counts the last 14 days against the 14 before, ignoring disputed rows', () => {
    const rows = [
      { type: 'verb.subjunctive' as const, at: NOW - 1 * DAY },
      { type: 'verb.subjunctive' as const, at: NOW - 3 * DAY, disputed: true },
      { type: 'verb.subjunctive' as const, at: NOW - 20 * DAY },
      { type: 'verb.subjunctive' as const, at: NOW - 40 * DAY },
      { type: 'ezafe.extra' as const, at: NOW - 2 * DAY },
      { type: 'ezafe.missing' as const, at: NOW - 2 * DAY },
      { type: 'word.order' as const, at: NOW - 2 * DAY },
    ];
    const c = Object.fromEntries(focusCounts(rows, NOW).map((f) => [f.id, [f.recent, f.before]]));
    expect(c).toEqual({ subjunctive: [1, 1], ezafe: [2, 0], place: [0, 0], taarof: [0, 0], english: [0, 0] });
  });
});

describe('day blocks', () => {
  it('gives every intensive and light block its own habit number', () => {
    for (const track of ['intensive', 'light'] as const) {
      const d = dayFor('2026-12-16', track);
      expect(d).toHaveLength((track === 'light' ? LIGHT : INTENSIVE).length);
      expect(new Set(d.map((b) => b.habit)).size).toBe(d.length);
    }
    expect(dayFor('2026-12-16', 'light').map((b) => b.habit)).toEqual([4, 10, 2]);
    expect(dayFor('2026-12-16').map((b) => b.habit)).toEqual([4, 10, 2, 6, 5, 7]);
  });

  it("uses this week's topic, listening, writing and tool once the plan has started", () => {
    const d = dayFor('2026-12-16'); // week 1, Wednesday
    const by = (h: number) => d.find((b) => b.habit === h)!;
    expect(by(5).detail).toContain('Chores you have to do this week');
    expect(by(6).detail).toMatch(/Graded Listening/);
    expect(by(7).detail).toMatch(/Five sentences/);
    expect(by(10).tool).toBe('sara');
    expect(by(10).detail).toMatch(/^This week: Call your aunt, then the hard run: Call Grandma/);
    expect(by(4).tool).toBe('mirror');
  });

  it('keeps the generic lines before week 1', () => {
    const d = dayFor('2026-12-11');
    expect(d.find((b) => b.habit === 5)!.detail).not.toMatch(/^Today:/);
  });
});

describe('focus for the correcting tools', () => {
  it("names this week's structure and the exam's errors, unless Settings overrides", () => {
    const f = focusFor('2026-12-16');
    expect(f[0]).toMatch(/^this week's structure: Subjunctive/);
    expect(f.slice(1)).toHaveLength(FOCUS_ERRORS.length);
    expect(focusFor('2026-12-11')).toHaveLength(FOCUS_ERRORS.length); // before week 1
    expect(focusFor('2026-12-16', ['ezafe.missing'])).toEqual(['ezafe.missing']);
  });
});

describe('learnerContext: the learner\'s own errors steer the prompts', () => {
  const err = (type: ErrorType, daysAgo: number, wrong = 'x', right = 'y', extra: Partial<ContextError> = {}): ContextError =>
    ({ type, at: NOW - daysAgo * DAY, wrong, right, ...extra });

  it('puts the top 3 recent types first, each with my latest wrong → right, most frequent first', () => {
    const rows = [
      err('verb.subjunctive', 1, 'می‌خوام می‌رم', 'می‌خوام برم'),
      err('verb.subjunctive', 5, 'old', 'old'),
      err('verb.subjunctive', 6),
      err('ezafe.missing', 2, 'خوب دوستم', 'دوستِ خوبم'),
      err('ezafe.missing', 3),
      err('preposition', 1, 'به لندن', 'تو لندن'),
      err('word.order', 2),
    ];
    const c = learnerContext('2027-01-20', rows, NOW);
    const mine = c.filter((l) => l.startsWith('my recent error'));
    expect(mine).toHaveLength(3);
    expect(mine[0]).toContain('verb.subjunctive (3×');
    expect(mine[0]).toContain('«می‌خوام می‌رم», right is «می‌خوام برم»');
    expect(mine[1]).toContain('ezafe.missing (2×');
    expect(mine[2]).toContain('preposition'); // ties broken by most recent
    expect(c.join('\n')).not.toContain('word.order');
  });

  it('ignores disputed, retired and old rows, and lists graduated types', () => {
    const rows = [
      err('verb.subjunctive', 1, 'a', 'b', { disputed: true }),
      err('ezafe.missing', 30),
      err('preposition', 2, 'a', 'b', { retiredAt: NOW - DAY }),
    ];
    const c = learnerContext('2027-01-20', rows, NOW);
    expect(c.some((l) => l.startsWith('my recent error'))).toBe(false);
    expect(c).toContain("graduated, keep using naturally but don't drill: preposition");
  });

  it("falls back to the exam's errors while there is little evidence, without repeating a listed type", () => {
    const c = learnerContext('2026-12-16', [err('verb.subjunctive', 1)], NOW);
    expect(c[0]).toMatch(/^this week's structure: Subjunctive/);
    expect(c.filter((l) => l.includes('verb.subjunctive'))).toHaveLength(1);
    expect(c.length).toBe(1 + 1 + FOCUS_ERRORS.length - 1);
  });

  it('drops the exam list once there are enough recent errors', () => {
    const rows = Array.from({ length: MIN_RECENT_ERRORS }, (_, i) => err('word.order', i % 10));
    const c = learnerContext('2027-01-20', rows, NOW);
    expect(c.some((l) => FOCUS_ERRORS.some((f) => l.endsWith(f.label)))).toBe(false);
  });

  it('keeps the Settings override above everything', () => {
    expect(learnerContext('2026-12-16', [err('verb.subjunctive', 1)], NOW, ['ezafe.missing'])).toEqual(['ezafe.missing']);
  });
});
