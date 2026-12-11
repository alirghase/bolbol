import { describe, expect, it } from 'vitest';
import { normalise } from '../fa';
import { ERROR_TYPES } from '../fa/taxonomy';
import { FOCUS_ERRORS, focusCounts } from './focus';
import { hourFor } from './plan';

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

describe('daily hour', () => {
  it('follows the plan order and the tools already tick these habits', () => {
    expect(hourFor('2026-12-16').map((b) => [b.what, b.habit])).toEqual([
      ['Memorise', 2], ['Converse', 5], ['Listen', 6], ['Write', 7], ['Drill with Claude', 4],
    ]);
  });

  it("uses this week's topic, listening, writing and tool once the plan has started", () => {
    const h = hourFor('2026-12-16'); // week 1, Wednesday
    expect(h[1]!.detail).toContain('Chores you have to do this week');
    expect(h[2]!.detail).toMatch(/Graded Listening/);
    expect(h[3]!.detail).toMatch(/Five sentences/);
    expect(h[4]!.tool).toBe('verb-ladder');
  });

  it('falls back to the generic lines before week 1', () => {
    const h = hourFor('2026-12-11');
    expect(h[1]!.detail).toMatch(/today's topic/);
  });
});
