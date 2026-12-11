import { key } from '../fa';
import { wer } from '../metrics/wer';
import { isKnown } from '../srs/vocab';
export const MISS_TAGS = [
    { id: 'unknown', label: 'New word', hint: "I didn't know it" },
    { id: 'sound', label: 'Missed sound', hint: 'Knew it, didn’t hear it' },
    { id: 'speed', label: 'Too fast', hint: 'Lost it in the speed' },
];
/** Default tag (acceptance 4): a word the learner doesn't know yet is "new word", otherwise "missed sound". */
export function defaultTag(k, known) {
    return isKnown(k, known) ? 'sound' : 'unknown';
}
/** Check what was typed against the segment: the counts and one miss per reference word not heard. */
export function check(reference, typed, known) {
    const r = wer(reference, typed);
    const seen = new Set();
    const misses = [];
    for (const op of r.align) {
        if (op.op !== 'del' && op.op !== 'sub')
            continue;
        const k = key(op.ref);
        if (!k || seen.has(k))
            continue;
        seen.add(k);
        misses.push({ form: op.ref, key: k, tag: defaultTag(k, known) });
    }
    return { s: r.s, d: r.d, ins: r.i, n: r.n, misses, align: r.align };
}
export function summarise(results) {
    const typed = results.filter((r) => r.mode === 'typed');
    const n = typed.reduce((a, r) => a + r.n, 0);
    const err = typed.reduce((a, r) => a + r.s + r.d + r.ins, 0);
    const tags = { unknown: 0, sound: 0, speed: 0 };
    const quick = { got: 0, partly: 0, lost: 0 };
    const fresh = new Map();
    for (const r of results) {
        if (r.quick)
            quick[r.quick]++;
        for (const m of r.misses) {
            tags[m.tag]++;
            if (m.tag === 'unknown')
                fresh.set(m.key, m);
        }
    }
    return {
        wer: typed.length && n ? err / n : undefined, typed: typed.length, quick, tags,
        starred: results.filter((r) => r.starred).map((r) => r.i), newWords: [...fresh.values()],
    };
}
