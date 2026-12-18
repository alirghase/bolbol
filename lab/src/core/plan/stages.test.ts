import { describe, expect, it } from 'vitest';
import { STAGES, currentStage, daysUntil, stagePassed } from './stages';
import { normalise } from '../fa';

describe('stages', () => {
  it('has six stages in order, each with a speaking task and a writing task', () => {
    expect(STAGES.map((s) => s.n)).toEqual([1, 2, 3, 4, 5, 6]);
    for (const s of STAGES) {
      expect(Object.keys(s.prompts)).toContain('w');
      expect(Object.keys(s.prompts).some((t) => t.startsWith('s'))).toBe(true);
    }
    expect(STAGES.at(-1)!.testDate).toBe('2027-06-09');
  });
  it('keeps Persian lines in Persian letters (ی and ک, never Arabic ي/ك)', () => {
    for (const s of STAGES) for (const p of Object.values(s.prompts)) for (const l of p!.lines ?? []) expect(normalise(l)).toBe(l);
  });
  it('opens the stage after the highest one passed', () => {
    expect(currentStage([]).n).toBe(1);
    expect(currentStage([1]).n).toBe(2);
    expect(currentStage([1, 2, 3]).n).toBe(4);
    expect(currentStage([1, 2, 3, 4, 5, 6]).n).toBe(6);
  });
  it('passes at speaking 3.5 with no task below 3', () => {
    expect(stagePassed(3.5, [3.5, 3.5, 3])).toBe(true);
    expect(stagePassed(3.4, [4, 3, 3])).toBe(false);
    expect(stagePassed(4, [4, 4, 2.5])).toBe(false);
    expect(stagePassed(undefined, [])).toBe(false);
  });
  it('counts days to the test', () => {
    expect(daysUntil('2026-12-18', '2027-01-16')).toBe(29);
  });
});
