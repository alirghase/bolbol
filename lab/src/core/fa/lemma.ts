import { ZWNJ } from './chars';
import { key } from './normalise';
import { identify } from './verbs';

/**
 * A word split into its parts, offline (persian.md §3): «کتاب‌هایش» → کتاب + ها + یش.
 * Rule-based and ranked by what the known-word list confirms; good enough to show a learner how a
 * word is built, not a full morphological analyser. Claude's gloss gives the lemma in context.
 */
export interface Split {
  /** Parts in reading order, e.g. ['کتاب', 'ها', 'یش']. */
  parts: string[];
  /** The dictionary form: the stem, or the infinitive for a verb. */
  lemma: string;
  /** What each ending is, in plain English, e.g. ['plural', 'his/her']. */
  labels: string[];
  verb?: { inf: string; en: string };
}

/** Endings, longest first within each group, with what they mean. */
const ENDINGS: [string, string][] = [
  // object marker
  ['رو', 'object (را)'], ['و', 'object (را)'], ['را', 'object'],
  // pronoun clitics, written and spoken
  ['یمان', 'our'], ['یتان', 'your (pl.)'], ['یشان', 'their'], ['مان', 'our'], ['تان', 'your (pl.)'], ['شان', 'their'],
  ['مون', 'our'], ['تون', 'your (pl.)'], ['شون', 'their'], ['یم', 'my'], ['یت', 'your'], ['یش', 'his/her'],
  ['ام', 'my / I am'], ['ات', 'your'], ['اش', 'his/her'], ['م', 'my / I am'], ['ت', 'your'], ['ش', 'his/her/its'],
  // copula
  ['ست', 'is'], ['ه', 'is'],
  // plurals
  ['های', 'plural + ezafe'], ['ها', 'plural'], ['ان', 'plural'], ['ات', 'plural'], ['ا', 'plural (spoken)'],
  // comparative, ezafe, indefinite
  ['ترین', 'most'], ['تر', 'more'], ['ی', 'a / ezafe'],
];

/** Split a written word. `known` says whether a key is a real word (lexicon, glossary). */
export function splitWord(word: string, known: (k: string) => boolean = () => false): Split {
  const clean = word.trim();
  const v = identify(clean);
  if (v && !known(key(clean))) {
    return { parts: [clean], lemma: v.verb.inf, labels: [], verb: { inf: v.verb.inf, en: `to ${v.verb.enBase ?? v.verb.en}` } };
  }
  // A word the learner's list already has (همیشه) is a word, not stem + endings.
  if (known(key(clean))) return { parts: [clean], lemma: clean, labels: [] };
  // Peel endings off the end, at most three, keeping the longest known stem.
  const best = peel(clean, known, 0);
  if (best && best.parts.length > 1) return best;
  // Spoken verbs with a verb prefix and an unknown stem: show the prefix at least.
  const m = /^(ن?می)‌?(.+)$/.exec(clean);
  if (m && m[2]!.length > 1) return { parts: [m[1]!, m[2]!], lemma: clean, labels: [m[1] === 'نمی' ? 'not + ongoing' : 'ongoing (می)'] };
  return { parts: [clean], lemma: clean, labels: [] };
}

function peel(w: string, known: (k: string) => boolean, depth: number): Split | undefined {
  if (depth > 3) return undefined;
  if (depth > 0 && known(key(w))) return { parts: [w.replace(new RegExp(`${ZWNJ}$`), '')], lemma: w.replace(new RegExp(`${ZWNJ}$`), ''), labels: [] };
  for (const [end, label] of ENDINGS) {
    if (!w.endsWith(end)) continue;
    let stem = w.slice(0, -end.length);
    const joined = stem.endsWith(ZWNJ);
    stem = stem.replace(new RegExp(`${ZWNJ}$`), '');
    if (key(stem).length < 2) continue;
    // A one-letter ending must leave a known word (so «کتاب» isn't split as کتا + ب).
    if (end.length === 1 && !joined && depth === 0 && !known(key(stem)) && !peel(stem, known, depth + 1)) continue;
    const inner = peel(stem, known, depth + 1);
    if (inner) return { parts: [...inner.parts, end], lemma: inner.lemma, labels: [...inner.labels, label] };
  }
  return undefined;
}
