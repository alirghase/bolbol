import { describe, expect, it } from 'vitest';
import { DECK } from './deck';
import { localVerdict, match, missedPrompts, multiplier, nextStreak, points, roundOrder, similarity, squash, summarise, type Answer } from './logic';
import { key, normalise } from '../../core/fa';

const p = (id: string) => DECK.find((x) => x.id === id)!;
const ZWNJ = '‌';

describe('deck', () => {
  it('has unique ids and Persian letters only (no Arabic ي/ك), already normalised', () => {
    expect(new Set(DECK.map((x) => x.id)).size).toBe(DECK.length);
    for (const x of DECK) {
      for (const s of [x.fa, x.formal, ...(x.alts ?? [])]) {
        expect(s).not.toMatch(/[يك]/);
        expect(normalise(s)).toBe(s);
      }
      expect(x.tr).toMatch(/^[a-z' ?\-]+$/);
    }
  });
  it('keeps ZWNJ after می', () => {
    expect(p('dunno').fa).toBe(`نمی${ZWNJ}دونم`);
    expect(p('home').formal.startsWith(`می${ZWNJ}خواهم`)).toBe(true);
  });
});

describe('matching', () => {
  it('ignores spaces, ZWNJ and punctuation, as speech-to-text writes them', () => {
    expect(squash('نمی دونم.')).toBe(squash(`نمی${ZWNJ}دونم`));
    expect(similarity(p('dunno').fa, 'نمیدونم')).toBe(1);
    expect(localVerdict(p('dunno'), 'نمی دونم')).toBe('right');
  });
  it('accepts Arabic letters from a transcriber after normalising', () => {
    expect(localVerdict(p('cant'), 'نمي‌تونم')).toBe('right');
  });
  it('counts the answer inside a longer sentence', () => {
    expect(localVerdict(p('thanks'), 'آره خیلی ممنون')).toBe('right');
  });
  it('accepts listed alternatives', () => {
    expect(localVerdict(p('thanks'), 'دستت درد نکنه')).toBe('right');
  });
  it('marks the formal form as formal, not right', () => {
    expect(localVerdict(p('dunno'), 'نمی‌دانم')).toBe('formal');
    expect(localVerdict(p('home'), 'می‌خواهم به خانه بروم')).toBe('formal');
  });
  it('a one-letter slip is close or right, a different line is a miss', () => {
    expect(['close', 'right']).toContain(localVerdict(p('home'), 'میخوام برم خونش'));
    expect(localVerdict(p('home'), 'سلام')).toBe('miss');
    expect(localVerdict(p('home'), '')).toBe('miss');
  });
  it('gives both scores', () => {
    const m = match(p('dunno'), 'نمی‌دونم');
    expect(m.spoken).toBe(1);
    expect(m.formal).toBeLessThan(1);
  });
});

describe('scoring', () => {
  it('rewards speed and streaks', () => {
    expect(points('right', 1500, 0)).toBe(15);
    expect(points('right', 4500, 0)).toBe(13);
    expect(points('right', 20_000, 0)).toBe(10);
    expect(points('right', 1500, 3)).toBe(23); // 15 × 1.5
    expect(points('formal', 1000, 5)).toBe(6);
    expect(points('close', 1000, 0)).toBe(4);
    expect(points('miss', 1000, 0)).toBe(0);
  });
  it('caps the multiplier at ×3', () => {
    expect(multiplier(0)).toBe(1);
    expect(multiplier(6)).toBe(2);
    expect(multiplier(30)).toBe(3);
  });
  it('streaks survive formal answers but not misses', () => {
    expect(nextStreak('right', 2)).toBe(3);
    expect(nextStreak('formal', 2)).toBe(3);
    expect(nextStreak('close', 2)).toBe(0);
    expect(nextStreak('skip', 2)).toBe(0);
  });
});

describe('rounds', () => {
  const a = (id: string, verdict: Answer['verdict'], pts = 0): Answer => ({ id, said: '', verdict, points: pts, ms: 2000 });
  it('summarises score, right answers and best streak', () => {
    const s = summarise([a('dunno', 'right', 15), a('home', 'right', 15), a('name', 'miss'), a('tired', 'formal', 6), a('far', 'skip')]);
    expect(s).toMatchObject({ score: 36, right: 3, tried: 4, bestStreak: 2, spokenSec: 8 });
  });
  it('misses that were later said right are not drilled again', () => {
    const m = missedPrompts([a('dunno', 'miss'), a('home', 'skip'), a('dunno', 'right')]);
    expect(m.map((x) => x.id)).toEqual(['home']);
  });
  it('puts last round\'s misses first and keeps every card', () => {
    const order = roundOrder(['far', 'age'], () => 0.5);
    expect(order.slice(0, 2).map((x) => x.id).sort()).toEqual(['age', 'far']);
    expect(order).toHaveLength(DECK.length);
    expect(new Set(order.map((x) => key(x.fa))).size).toBe(DECK.length);
  });
});
