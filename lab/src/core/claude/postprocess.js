import { hasArabicLetters, normalise, repair } from '../fa';
/**
 * Normalise every Persian string in Claude's output (letters, ZWNJ after می/نمی), and report
 * how many strings needed fixing so evals can track it (docs/core/claude.md, convention 6).
 */
export function normaliseDeep(value, stats = { fixed: 0, arabic: 0 }) {
    const walk = (v) => {
        if (typeof v === 'string') {
            if (!/[؀-ۿ]/.test(v))
                return v;
            if (hasArabicLetters(v))
                stats.arabic++;
            const out = repair(normalise(v)).text;
            if (out !== v)
                stats.fixed++;
            return out;
        }
        if (Array.isArray(v))
            return v.map(walk);
        if (v && typeof v === 'object')
            return Object.fromEntries(Object.entries(v).map(([k, x]) => [k, walk(x)]));
        return v;
    };
    return walk(value);
}
