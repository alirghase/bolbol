import { ARABIC_SCRIPT, LATIN } from './chars';
import { key } from './normalise';
import variants from './variants.json';
/** Split characters, from Persian 1000's tools/coverage.py, plus a few common extras. */
const SPLIT = /[\s‎‏؟?!.،,«»"…:؛;()\-/[\]]+/g;
const VARIANTS = variants;
export function variantOf(k) {
    return VARIANTS[k];
}
export function tokenise(s) {
    const out = [];
    let last = 0;
    const push = (start, end) => {
        const text = s.slice(start, end);
        if (!text)
            return;
        const raw = key(text);
        if (!raw)
            return;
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
export function wordCount(s) {
    return tokenise(s).filter((t) => !t.isNumber).length;
}
