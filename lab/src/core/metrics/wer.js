import { tokenise } from '../fa/tokenise';
/** Words compared on fa.key (no ZWNJ, no harakat, variant map applied), keeping display forms. */
function words(s) {
    return tokenise(s).flatMap((tok) => tok.keys.length > 1 ? tok.keys.map((k) => ({ k, t: k })) : [{ k: tok.key, t: tok.text }]);
}
/**
 * Word error rate: (S + D + I) ÷ reference words, on fa.key tokens (metrics.md, listen.wer),
 * with the alignment so the UI can show what was missed.
 */
export function wer(reference, hypothesis) {
    return align(words(reference), words(hypothesis));
}
/**
 * A word diff for display: one item per written word, keeping its spelling (half-spaces
 * included), compared on fa.key. Used for corrections, where the learner must see the ZWNJ.
 */
export function wordDiff(before, after) {
    const w = (s) => tokenise(s).map((t) => ({ k: t.key, t: t.text }));
    return align(w(before), w(after)).align;
}
function align(r, h) {
    const n = r.length;
    const m = h.length;
    // dp[i][j] = edits to turn r[0..i) into h[0..j)
    const dp = Array.from({ length: n + 1 }, (_, i) => Array.from({ length: m + 1 }, (_, j) => (i === 0 ? j : j === 0 ? i : 0)));
    for (let i = 1; i <= n; i++) {
        for (let j = 1; j <= m; j++) {
            const same = r[i - 1].k === h[j - 1].k ? 0 : 1;
            dp[i][j] = Math.min(dp[i - 1][j - 1] + same, dp[i - 1][j] + 1, dp[i][j - 1] + 1);
        }
    }
    const align = [];
    let i = n;
    let j = m;
    let s = 0, d = 0, ins = 0;
    while (i > 0 || j > 0) {
        if (i > 0 && j > 0 && dp[i][j] === dp[i - 1][j - 1] + (r[i - 1].k === h[j - 1].k ? 0 : 1)) {
            const ok = r[i - 1].k === h[j - 1].k;
            align.push({ op: ok ? 'ok' : 'sub', ref: r[i - 1].t, hyp: h[j - 1].t });
            if (!ok)
                s++;
            i--;
            j--;
        }
        else if (i > 0 && dp[i][j] === dp[i - 1][j] + 1) {
            align.push({ op: 'del', ref: r[i - 1].t });
            d++;
            i--;
        }
        else {
            align.push({ op: 'ins', hyp: h[j - 1].t });
            ins++;
            j--;
        }
    }
    align.reverse();
    return { wer: n === 0 ? (m === 0 ? 0 : 1) : (s + d + ins) / n, s, d, i: ins, n, align };
}
