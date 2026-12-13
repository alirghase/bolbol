import { describe, expect, it } from 'vitest';
import { countConnectors } from './connectors';

describe('countConnectors', () => {
  it('counts linking words, longest match first', () => {
    const r = countConnectors('دیروز اول رفتم بازار. بعدش بارون اومد، ولی چتر نداشتم. برای همین خیس شدم. آخرش رفتم خونه.');
    expect(r.used).toEqual({ اول: 1, بعدش: 1, ولی: 1, 'برای همین': 1, آخرش: 1 });
    expect(r.total).toBe(5);
  });
  it('ignores ZWNJ, Arabic letters and words that only contain a connector', () => {
    expect(countConnectors('يه دفعه دیدمش').used).toEqual({ 'یه دفعه': 1 });
    expect(countConnectors('اولین بار بعدازظهر').total).toBe(0);
  });
  it('returns zero for an empty text', () => {
    expect(countConnectors('')).toEqual({ total: 0, used: {} });
  });
});
