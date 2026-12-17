import { describe, expect, it } from 'vitest';
import { pickUrl, WATCH, WATCH_ROUTINE } from './watch';

describe('watch list', () => {
  it('has 5–8 picks, easiest first', () => {
    expect(WATCH.length).toBeGreaterThanOrEqual(5);
    expect(WATCH.length).toBeLessThanOrEqual(8);
    for (let i = 1; i < WATCH.length; i++) expect(WATCH[i]!.level).toBeGreaterThanOrEqual(WATCH[i - 1]!.level);
  });

  it('uses well-formed, unique YouTube ids', () => {
    const ids = WATCH.map((p) => p.start);
    expect(new Set(ids).size).toBe(ids.length);
    for (const p of WATCH) {
      expect(p.start).toMatch(/^[\w-]{11}$/);
      if (p.playlist) expect(p.playlist).toMatch(/^PL[\w-]+$/);
      expect(pickUrl(p)).toMatch(/^https:\/\/www\.youtube\.com\/watch\?v=/);
      expect(p.subs.length).toBeGreaterThan(0);
    }
  });

  it('only ever links, never embeds', () => {
    for (const p of WATCH) expect(pickUrl(p)).not.toContain('/embed/');
  });

  it('starts with something that has real Persian subtitles', () => {
    expect(WATCH[0]!.subs).toContain('fa');
    expect(WATCH_ROUTINE.length).toBe(4);
  });

  it('keeps Persian titles in Persian letters', () => {
    for (const p of WATCH) {
      expect(p.fa).not.toMatch(/[يك]/); // Arabic yeh/kaf
      expect(p.fa).not.toMatch(/[۰-۹]/); // no Persian digits in stored data
    }
  });
});
