import { beforeAll, expect, it } from 'vitest';
import { db } from '../../src/core/db';
import { convert, key, REGISTER_PAIRS, tokenise } from '../../src/core/fa';
import { polish } from '../../src/tools/register/logic';
import { evalSettings, freshDb, hasArabicLetters, report, serveStatic, spent } from '../harness';
import { FIXTURES } from './fixtures';
/**
 * evals/register: Claude's polish of the rules engine's draft (docs/tools/17-register-switcher.md).
 * 16 property fixtures, plus every corpus pair the engine alone gets wrong (the cases polish is for):
 * those pass when the result is the reference or one word away from it.
 */
const words = (s) => tokenise(s).filter((t) => t.isPersian).map((t) => key(t.text));
/**
 * Spelling variants that are both standard, folded to one form before comparing to a corpus
 * reference: «تو است» = «توست» (است after a long vowel) and «کیفم رو» = «کیفمو» (spoken رو after a consonant).
 */
function canonical(ws) {
    const out = [];
    for (const w of ws) {
        const prev = out[out.length - 1];
        if (prev && w === 'است' && /[اوی]$/.test(prev))
            out[out.length - 1] = `${prev}ست`;
        else if (prev && w === 'رو' && !/[اوه]$/.test(prev))
            out[out.length - 1] = `${prev}و`;
        else
            out.push(w);
    }
    return out;
}
const padded = (s) => ` ${words(s).join(' ')} `;
const hasWords = (text, w) => padded(text).includes(` ${words(w).join(' ')} `);
function tokenDistance(a, b) {
    let prev = Array.from({ length: b.length + 1 }, (_, j) => j);
    for (let i = 1; i <= a.length; i++) {
        const row = [i];
        for (let j = 1; j <= b.length; j++)
            row.push(Math.min(prev[j] + 1, row[j - 1] + 1, prev[j - 1] + (a[i - 1] === b[j - 1] ? 0 : 1)));
        prev = row;
    }
    return prev[b.length];
}
function common(out, notes) {
    if (hasArabicLetters(out.text))
        notes.push('Arabic ي/ك in the result');
    if (!out.en.trim())
        notes.push('no English');
    const long = out.changes.filter((c) => c.why.trim().split(/\s+/).length > 25);
    if (long.length)
        notes.push(`${long.length} explanation(s) over 25 words`);
}
beforeAll(async () => { serveStatic(); await freshDb(); });
it('polishes the engine draft into the target register', async () => {
    const settings = evalSettings();
    const results = [];
    for (const f of FIXTURES) {
        const out = await polish(f.input, f.dir, convert(f.input, f.dir), settings);
        const notes = [];
        for (const group of f.must)
            if (!group.some((w) => hasWords(out.text, w)))
                notes.push(`missing ${group.join(' / ')}`);
        for (const w of f.mustNot)
            if (hasWords(out.text, w))
                notes.push(`still has ${w}`);
        common(out, notes);
        if (notes.length)
            notes.push(`got «${out.text}»`);
        results.push({ id: f.id, pass: !notes.length, notes });
    }
    let exact = 0;
    let corpus = 0;
    for (const [i, p] of REGISTER_PAIRS.entries()) {
        for (const dir of ['toFormal', 'toSpoken']) {
            const [src, ref] = dir === 'toFormal' ? [p.spoken, p.formal] : [p.formal, p.spoken];
            const draft = convert(src, dir);
            if (words(draft.text).join(' ') === words(ref).join(' '))
                continue;
            corpus++;
            const out = await polish(src, dir, draft, settings);
            const dist = tokenDistance(canonical(words(out.text)), canonical(words(ref)));
            if (dist === 0)
                exact++;
            const notes = [];
            if (dist > 1)
                notes.push(`${dist} words from «${ref}», got «${out.text}»`);
            common(out, notes);
            results.push({ id: `corpus-${i + 1}-${dir}`, pass: !notes.length, notes });
        }
    }
    const model = (await db.apiLog.orderBy('at').last())?.model ?? '?';
    const rate = report('register', results, await spent('register'), model, [
        `${FIXTURES.length} property fixtures + ${corpus} corpus pairs the engine alone misses (${exact} of those now exact)`,
    ]);
    expect(rate).toBeGreaterThanOrEqual(0.9);
});
