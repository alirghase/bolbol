import { normalise } from './normalise';
import { ZWNJ } from './chars';

/**
 * Mechanical repairs on top of normalise: half-spaces after می/نمی, before ها/های and
 * written person suffixes, and Persian punctuation. Daftar shows these separately as
 * "mechanical fixes" so they never count as errors.
 *
 * The spec names Virastar for this. These hand-written rules cover the cases the specs
 * list without the dependency (decisions.md, D-14); Virastar can replace them later.
 * Every rule is conservative: when in doubt, leave the text alone.
 */
export interface Repair { rule: string; from: string; to: string }

// Words that start with می but are not verbs.
const MI_NOUNS = new Set([
  'میز', 'میوه', 'میل', 'میدان', 'میدون', 'میهمان', 'میهمون', 'میش', 'میخ', 'میراث', 'میلیون',
  'میلیارد', 'میکروب', 'میمون', 'مین', 'مینا', 'میگو', 'میانه', 'میون', 'میان',
]);

const PERSIAN_WORD = /^[؀-ۿ]+$/;
const SPLIT = /(\s+)/;

function fixMi(text: string, repairs: Repair[]): string {
  const parts = text.split(SPLIT);
  const out: string[] = [];
  for (let i = 0; i < parts.length; i++) {
    const t = parts[i] ?? '';
    const lead = t.match(/^[«("]*/)?.[0] ?? '';
    const word = t.slice(lead.length);
    // «می رم» → «می‌رم»
    if ((word === 'می' || word === 'نمی') && /^\s+$/.test(parts[i + 1] ?? '')) {
      const next = parts[i + 2] ?? '';
      const nextWord = next.match(/^[؀-ۿ]+/)?.[0] ?? '';
      if (nextWord.length >= 2) {
        const joined = `${t}${ZWNJ}${next}`;
        repairs.push({ rule: 'zwnj.mi', from: `${word} ${nextWord}`, to: `${word}${ZWNJ}${nextWord}` });
        out.push(joined);
        i += 2;
        continue;
      }
    }
    // «میرم» → «می‌رم»
    const m = word.match(/^(ن?می)([؀-ۿ]{2,})(.*)$/);
    if (m && PERSIAN_WORD.test((m[1] ?? '') + (m[2] ?? '')) && !MI_NOUNS.has((m[1] ?? '') + (m[2] ?? '')) && !MI_NOUNS.has('می' + (m[2] ?? ''))) {
      const fixed = `${m[1]}${ZWNJ}${m[2]}${m[3]}`;
      repairs.push({ rule: 'zwnj.mi', from: word, to: fixed });
      out.push(lead + fixed);
      continue;
    }
    out.push(t);
  }
  return out.join('');
}

const RULES: { rule: string; re: RegExp; to: string }[] = [
  // «کتاب ها» → «کتاب‌ها». Joined «کتابها» is left alone (could be a different word).
  { rule: 'zwnj.ha', re: /([؀-ۿ]{2,}) (ها|های|هایی|هام|هات|هاش|هامون|هاتون|هاشون)(?=$|[\s.،؟!؛»)])/g, to: `$1${ZWNJ}$2` },
  // «خسته ام» → «خسته‌ام»: written person suffixes after a final ه
  { rule: 'zwnj.am', re: /([؀-ۿ]+ه) (ام|ای|ایم|اید|اند|است)(?=$|[\s.،؟!؛»)])/g, to: `$1${ZWNJ}$2` },
  // Latin punctuation right after a Persian letter
  { rule: 'punct.question', re: /([؀-ۿ]\s*)\?/g, to: '$1؟' },
  { rule: 'punct.comma', re: /([؀-ۿ]),/g, to: '$1،' },
  { rule: 'punct.semicolon', re: /([؀-ۿ]);/g, to: '$1؛' },
  // no space before punctuation
  { rule: 'space.punct', re: /[ \t]+([؟،؛!.])/g, to: '$1' },
  { rule: 'space.double', re: / {2,}/g, to: ' ' },
];

export function repair(input: string): { text: string; repairs: Repair[] } {
  const repairs: Repair[] = [];
  let text = fixMi(normalise(input), repairs);
  for (const { rule, re, to } of RULES) {
    text = text.replace(re, (...args: unknown[]) => {
      const match = String(args[0]);
      const out = match.replace(new RegExp(re.source), to);
      if (out !== match) repairs.push({ rule, from: match.trim(), to: out.trim() });
      return out;
    });
  }
  return { text, repairs };
}
