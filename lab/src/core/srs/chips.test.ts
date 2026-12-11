import { existsSync, readFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { describe, expect, it } from 'vitest';
import { key } from '../fa';

/**
 * Guards chips.json, the word-by-word strip under each Persian 1000 card (made by `pnpm eval chips`).
 * Free and offline: every deck phrase has chips, the chips spell the phrase exactly, and the two
 * classic mistakes the glossary made (light verbs alone, «در» as "door") don't come back.
 */
const ROOT = resolve(__dirname, '..', '..', '..', '..');
const SPLIT = /[\s.,،!?؟«»"…:؛()/]+/;
const words = (s: string) => s.split(SPLIT).filter(Boolean);
interface Phrase { id: string; fa: string }

function deck(): Phrase[] {
  const idx = JSON.parse(readFileSync(resolve(ROOT, 'weeks/index.json'), 'utf8')) as { batches: string[] };
  return ['base.json', ...idx.batches.map((b) => `weeks/${b}`), 'core.json'].flatMap((f) => {
    const j = JSON.parse(readFileSync(resolve(ROOT, f), 'utf8')) as { items: Phrase[] } | Phrase[];
    return Array.isArray(j) ? j : j.items;
  });
}

const file = resolve(ROOT, 'chips.json');
const chips: Record<string, [string, string][]> = existsSync(file) ? JSON.parse(readFileSync(file, 'utf8')) : {};
const phrases = deck();

// Past forms of the light verbs that make compound verbs. Standing alone after a noun, they gloss as nonsense
// («حرف» + «زدم» = "words I hit"). Covers the past stems; present forms are rarer alone and are caught by review.
const LIGHT = /^(ن?)(زد|کرد|شد|داد|گرفت|خورد|کشید)(م|ی|یم|ین|ید|ن|ند)?$/;

describe('chips.json', () => {
  it('covers every phrase in the deck', () => {
    // Weekly batches from the Sunday job arrive without chips (they fall back to the glossary until the next
    // `pnpm eval chips`), so only the fixed sets must be complete: base (0-) and core (c-).
    const missing = phrases.filter((p) => /^(0|c)-/.test(p.id) && !chips[p.id] && words(p.fa).length > 1).map((p) => p.id);
    expect(missing).toEqual([]);
  });

  it('spells each phrase exactly, in order', () => {
    const bad = phrases.filter((p) => chips[p.id]).filter((p) =>
      (chips[p.id] ?? []).flatMap(([fa]) => words(fa)).map(key).join(' ') !== words(p.fa).map(key).join(' '));
    expect(bad.map((p) => p.id)).toEqual([]);
  });

  it('glosses every chip in English', () => {
    const bad = Object.entries(chips).filter(([, cs]) => cs.some(([, en]) => !en.trim() || /[؀-ۿ]/.test(en)));
    expect(bad.map(([id]) => id)).toEqual([]);
  });

  it('keeps compound verbs together (no bare light verb after a noun)', () => {
    const bad: string[] = [];
    for (const [id, cs] of Object.entries(chips)) {
      cs.forEach(([fa], i) => {
        if (i > 0 && LIGHT.test(key(fa)) && !/^(که|و|اگه|وقتی|تا)$/.test(key(cs[i - 1]?.[0] ?? ''))) bad.push(`${id}: ${cs[i - 1]?.[0]} | ${fa}`);
      });
    }
    // A handful are genuine (a verb on its own, e.g. «خیلی خسته شدم» chips «خسته شدم» anyway); allow 2%.
    expect(bad.length, bad.slice(0, 20).join('\n')).toBeLessThan(phrases.length * 0.02);
  });

  it('reads «در این مورد باهاش حرف زدم» right', () => {
    const p = phrases.find((x) => key(x.fa).startsWith(key('در این مورد باهاش حرف زدم')));
    expect(p).toBeDefined();
    const cs = chips[p!.id] ?? [];
    expect(cs.some(([fa]) => key(fa) === key('حرف زدم'))).toBe(true);
    expect(cs.find(([fa]) => key(fa).startsWith(key('در')))?.[1]).not.toMatch(/door/i);
  });
});
