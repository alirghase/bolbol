import { readFileSync, writeFileSync, existsSync } from 'node:fs';
import { resolve } from 'node:path';
import { beforeAll, expect, it } from 'vitest';
import { z } from 'zod';
import { parse } from '../../src/core/claude/client';
import { key } from '../../src/core/fa';
import { evalSettings, freshDb, hasArabicLetters, report, serveStatic, spent } from '../harness';
/**
 * evals/chips: generates and checks chips.json, the word-by-word strip under each Persian 1000 card.
 * The glossary is one meaning per word, so «در» read "door", «حرف زدم» read "words + I hit" and
 * «یه کاری» read "a + work". Claude segments every phrase in context: compound verbs and set phrases
 * become one chip, homographs get the meaning they have here. A phrase is kept only when its chips
 * spell exactly its words in order. Data generation, not a prompt test: run on demand when the deck
 * grows (about US$4 for 2,000 phrases on Opus).   pnpm eval chips
 */
const ROOT = resolve(__dirname, '..', '..', '..');
const OUT = resolve(ROOT, 'chips.json');
const SYSTEM = `You make the word-by-word strip shown under a spoken Tehrani Persian phrase in a flashcard app, for a heritage learner.
For each phrase, split it into chips in order and gloss each chip in English as it is used in THIS phrase.
- Each word is normally its own chip.
- Join into ONE chip: compound verbs (a noun, adjective or preposition plus a light verb such as زدن، کردن، شدن، دادن، گرفتن، خوردن، کشیدن، داشتن، آوردن، بردن، افتادن، گذاشتن، اومدن، رفتن when the pair has one meaning: حرف زدم = "I talked", زنگ بزن = "call!", یادم رفت = "I forgot", خوشم اومد = "I liked it"), and fixed expressions whose words would mislead one by one (یه کاری = "something", نه بابا = "no way!", خدا رو شکر = "thank God", در این مورد = "about this", دستت درد نکنه = "thank you"). Don't join ordinary word sequences.
- Gloss by context: در in «در این مورد» is "in", not "door"; که as "that" or "when" as used; رو as "[object]" or "on" as used. Show who for verbs and pronoun endings (رفتم = "I went", بهش = "to him/her", کتابمو = "my book [obj]").
- Glosses are short: at most 4 English words, no Persian, no Finglish.
- The chips' Persian must copy the phrase's words exactly (same letters, same half-spaces), in order, with no punctuation and nothing added or left out.`;
const Out = z.object({ phrases: z.array(z.object({ id: z.string(), chips: z.array(z.object({ fa: z.string(), en: z.string() })) })) });
const SPLIT = /[\s.,،!?؟«»"…:؛()/]+/;
export const words = (fa) => fa.split(SPLIT).filter(Boolean);
function load() {
    const out = [];
    const idx = JSON.parse(readFileSync(resolve(ROOT, 'weeks/index.json'), 'utf8'));
    for (const f of ['base.json', ...idx.batches.map((b) => `weeks/${b}`), 'core.json']) {
        const j = JSON.parse(readFileSync(resolve(ROOT, f), 'utf8'));
        out.push(...(Array.isArray(j) ? j : j.items));
    }
    return out;
}
beforeAll(async () => { serveStatic(); await freshDb(); });
it('segments and glosses every phrase in context', async () => {
    const settings = evalSettings();
    const phrases = load();
    const chips = existsSync(OUT) ? JSON.parse(readFileSync(OUT, 'utf8')) : {};
    const todo = phrases.filter((p) => !chips[p.id]);
    const results = [];
    const batches = [];
    for (let i = 0; i < todo.length; i += 40)
        batches.push(todo.slice(i, i + 40));
    const run = async (b) => {
        const input = b.map((p) => JSON.stringify({ id: p.id, fa: p.fa, en: p.en })).join('\n');
        try {
            const r = await parse({ route: 'generate', tool: 'p1000', settings, system: SYSTEM, cacheSystem: true, schema: Out, input: `<phrases>\n${input}\n</phrases>` });
            for (const p of b) {
                const got = r.data.phrases.find((x) => x.id === p.id);
                const notes = [];
                if (!got)
                    notes.push('missing');
                else {
                    const want = words(p.fa).map(key).join(' ');
                    const have = got.chips.flatMap((c) => words(c.fa)).map(key).join(' ');
                    if (want !== have)
                        notes.push(`chips spell «${have}», phrase is «${want}»`);
                    if (got.chips.some((c) => !c.en.trim() || /[؀-ۿ]/.test(c.en)))
                        notes.push('empty or Persian gloss');
                    if (got.chips.some((c) => hasArabicLetters(c.fa)))
                        notes.push('Arabic letters');
                    if (!notes.length)
                        chips[p.id] = got.chips.map((c) => [c.fa, c.en.trim()]);
                }
                results.push({ id: p.id, pass: !notes.length, notes });
            }
        }
        catch (e) {
            for (const p of b)
                results.push({ id: p.id, pass: false, notes: [String(e).slice(0, 120)] });
        }
    };
    for (let i = 0; i < batches.length; i += 4)
        await Promise.all(batches.slice(i, i + 4).map(run));
    const sorted = Object.fromEntries(Object.entries(chips).sort(([a], [b]) => a.localeCompare(b)));
    writeFileSync(OUT, `${JSON.stringify(sorted, null, 0).replace(/\],"/g, '],\n"')}\n`);
    const joined = Object.values(chips).flat().filter(([fa]) => words(fa).length > 1).length;
    const rate = report('chips', results.length ? results : [{ id: 'all cached', pass: true, notes: [] }], await spent('p1000'), 'claude-opus-5-5', [
        `${Object.keys(chips).length} of ${phrases.length} phrases have chips; ${joined} multi-word chips (compound verbs and set phrases)`,
    ]);
    expect(rate).toBeGreaterThanOrEqual(0.9);
});
