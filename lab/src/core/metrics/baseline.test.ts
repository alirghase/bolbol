import { describe, expect, it } from 'vitest';
import { baseline, days, markOn, nextCheck, verdict, type Telling } from './baseline';

const t = (date: string, wpm: number, epm = 6, english?: number, retell = false): Telling => ({ date, at: Date.parse(`${date}T09:00:00Z`) + (retell ? 1 : 0), wpm, epm, ...(english !== undefined ? { english } : {}), ...(retell ? { retell } : {}) });
const week = ['2026-12-14', '2026-12-15', '2026-12-16', '2026-12-17', '2026-12-18', '2026-12-19', '2026-12-20'];

describe('baseline from the Daily Three', () => {
  it('waits for 7 days and says how many are left', () => {
    expect(baseline([t(week[0]!, 40)])).toEqual({ ready: false, days: 1, need: 6 });
    // Two tellings on one day count once; a retell never counts as a day.
    expect(days([t(week[0]!, 40), t(week[0]!, 50), t(week[1]!, 45, 6, undefined, true)])).toHaveLength(1);
  });

  it('takes the median of days 3–7 and a noise band from the spread and the retells', () => {
    const ws = [30, 31, 40, 44, 42, 50, 46];
    const b = baseline([...week.map((d, i) => t(d, ws[i]!, 6, 1)), t(week[4]!, 52, 5, 1, true)]);
    if (!b.ready) throw new Error('not ready');
    expect(b.from).toBe('2026-12-20');
    expect(b.lines.wpm!.base).toBe(44);
    expect(b.lines.wpm!.band).toBe(10); // retell 52 vs telling 42 beats the day-to-day spread
    expect(b.lines.english!.band).toBeCloseTo(0.2); // floor when nothing moves
  });

  it('draws a straight line to June and never fails inside the noise band', () => {
    const l = { key: 'wpm' as const, base: 40, band: 5, from: '2026-12-20' };
    expect(markOn(l, '2026-12-20')).toBe(40);
    expect(markOn(l, '2027-06-09')).toBe(100);
    const mid = markOn(l, '2027-03-15');
    expect(mid).toBeGreaterThan(60);
    expect(mid).toBeLessThan(80);
    expect(verdict(l, mid - 4, '2027-03-15').verdict).toBe('on-track');
    expect(verdict(l, mid - 6, '2027-03-15').verdict).toBe('retake');
    expect(verdict(l, mid + 6, '2027-03-15').verdict).toBe('ahead');
    // Errors: lower is better, and a baseline already under 3 is never asked to get worse.
    const e = { key: 'epm' as const, base: 2, band: 0.5, from: '2026-12-20' };
    expect(markOn(e, '2027-06-09')).toBe(2);
  });

  it('puts the checks on the 9th', () => {
    expect(nextCheck('2026-12-20')).toBe('2027-01-09');
    expect(nextCheck('2027-01-10')).toBe('2027-02-09');
  });
});
