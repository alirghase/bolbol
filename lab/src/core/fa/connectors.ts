import { key } from './normalise';

/**
 * Spoken linking words that turn single sentences into a story (Daily Three's story ladder).
 * Matched on fa.key() token sequences, so ZWNJ and diacritics don't matter. Longest match first,
 * so «بعدش» counts once, not as «بعد» too.
 */
export const CONNECTORS: { fa: string; en: string }[] = [
  { fa: 'برای همین', en: 'so, that\'s why' },
  { fa: 'واسه همین', en: 'so, that\'s why' },
  { fa: 'تا اینکه', en: 'until' },
  { fa: 'آخر سر', en: 'in the end' },
  { fa: 'یه دفعه', en: 'suddenly' },
  { fa: 'اولش', en: 'at first' },
  { fa: 'اول', en: 'first' },
  { fa: 'بعدش', en: 'after that' },
  { fa: 'بعد', en: 'then' },
  { fa: 'ولی', en: 'but' },
  { fa: 'اما', en: 'but' },
  { fa: 'چون', en: 'because' },
  { fa: 'وقتی', en: 'when' },
  { fa: 'یهو', en: 'suddenly' },
  { fa: 'آخرش', en: 'in the end' },
  { fa: 'خلاصه', en: 'anyway, in short' },
];

const SEQS = CONNECTORS.map((c) => ({ fa: c.fa, keys: c.fa.split(' ').map(key) })).sort((a, b) => b.keys.length - a.keys.length);

/** How often each linking word appears in a text, and the total. */
export function countConnectors(text: string): { total: number; used: Record<string, number> } {
  const words = text.split(/[\s،,.!?؟؛:«»"()]+/).map(key).filter(Boolean);
  const used: Record<string, number> = {};
  let total = 0;
  for (let i = 0; i < words.length; ) {
    const hit = SEQS.find((s) => s.keys.every((k, j) => words[i + j] === k));
    if (hit) {
      used[hit.fa] = (used[hit.fa] ?? 0) + 1;
      total++;
      i += hit.keys.length;
    } else i++;
  }
  return { total, used };
}
