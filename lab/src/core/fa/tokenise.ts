import { ARABIC_SCRIPT, LATIN } from './chars';
import { key } from './normalise';
import variants from './variants.json';

export interface Token {
  text: string;
  /** fa.key() of the text after the variant map; for a variant that expands to two words, the joined key */
  key: string;
  /** Keys of the words a variant expands to (e.g. «یکم» → «یه», «کم»); same as [key] otherwise */
  keys: string[];
  start: number;
  end: number;
  isPersian: boolean;
  isLatin: boolean;
  isNumber: boolean;
}

/** Split characters, from Persian 1000's tools/coverage.py, plus a few common extras. */
const SPLIT = /[\s‎‏؟?!.،,«»"…:؛;()\-/[\]]+/g;
const VARIANTS = variants as Record<string, string>;

export function variantOf(k: string): string | undefined {
  return VARIANTS[k];
}

export function tokenise(s: string): Token[] {
  const out: Token[] = [];
  let last = 0;
  const push = (start: number, end: number) => {
    const text = s.slice(start, end);
    if (!text) return;
    const raw = key(text);
    if (!raw) return;
    const v = VARIANTS[raw];
    const keys = v ? v.split(' ').map(key) : [raw];
    out.push({
      text,
      key: keys.join(''),
      keys,
      start,
      end,
      isPersian: ARABIC_SCRIPT.test(text),
      isLatin: LATIN.test(text) && !ARABIC_SCRIPT.test(text),
      isNumber: /^[0-9۰-۹٠-٩]+$/.test(text),
    });
  };
  for (const m of s.matchAll(SPLIT)) {
    push(last, m.index);
    last = m.index + m[0].length;
  }
  push(last, s.length);
  return out;
}

/** Count of words (Persian or Latin), the denominator of every per-100-words metric. */
export function wordCount(s: string): number {
  return tokenise(s).filter((t) => !t.isNumber).length;
}
