import { z } from 'zod';
import { recordUses, todaysThree } from './useit-today';
import { key, tokenise } from '../fa';
import { VERBS, conjugate, formsOf, personsOf } from '../fa/verbs';
import { parse } from '../claude/client';
/**
 * Use-It Tracker core (docs/tools/04-use-it-tracker.md): today's 3 phrases, detection of real
 * use in what the learner says and writes, and promotion to `active`. Lives in core because
 * Debrief, Daftar, Sara and Mirror all call it.
 */
export * from './useit-today';
// ---------- matching ----------
/** Function words that don't make a phrase (kept short on purpose: a false "used" is worse than a miss). */
export const STOP = new Set([
    'که', 'و', 'را', 'رو', 'به', 'از', 'در', 'تو', 'توی', 'با', 'این', 'اون', 'آن', 'یه', 'یک', 'هم', 'من', 'او', 'ما', 'شما', 'اونا',
    'آنها', 'است', 'هست', 'ه', 'ی', 'برای', 'واسه', 'تا', 'اگه', 'اگر', 'ولی', 'اما', 'یا', 'چی', 'چه', 'خیلی', 'دیگه', 'الان', 'آره', 'نه',
].map(key));
/** Clitics and suffixes a word may carry and still be the same word (کتابم، دیدمش، خونه‌ای). */
export const CLITICS = [
    'م', 'ت', 'ش', 'مون', 'تون', 'شون', 'و', 'رو', 'ه', 'ی', 'ها', 'های', 'هام', 'هات', 'هاش', 'ای', 'ام', 'اش', 'یم', 'ین', 'ن',
    'مو', 'تو', 'شو', 'مونو', 'تونو', 'شونو', 'هامو', 'هاتو', 'هاشو', 'هارو', 'امو', 'اتو', 'اشو',
];
let verbMap;
/** Every single-word verb form → verb id, so «می‌خوام» and «می‌خواست» both mean خواستن. */
export function verbOf(k) {
    if (!verbMap) {
        verbMap = new Map();
        for (const v of VERBS) {
            if (v.compound)
                continue;
            for (const f of formsOf(v))
                for (const p of personsOf(f)) {
                    const c = conjugate(v, f, p);
                    for (const form of [c.spoken, c.formal, ...c.variants]) {
                        const words = form.split(' ');
                        // Skip the helper in «دارم می‌رم» / «رفته بودم» so it isn't read as داشتن / بودن.
                        const main = f === 'presProg' || f === 'pastProg' ? words.slice(1) : f === 'pastPerfect' || f === 'subjunctive' ? words.slice(0, 1) : words;
                        for (const w of main)
                            if (!verbMap.has(key(w)))
                                verbMap.set(key(w), v.id);
                    }
                }
        }
    }
    return verbMap.get(k);
}
/** A phrase or line as comparable units: verbs as verb ids, other content words as keys. */
export function units(text) {
    return tokenise(text).filter((t) => t.isPersian).flatMap((t) => t.keys).map((k) => {
        const v = verbOf(k);
        return v ? `V:${v}` : k;
    });
}
function same(patternUnit, textUnit) {
    if (patternUnit === textUnit)
        return true;
    if (patternUnit.startsWith('V:') || textUnit.startsWith('V:'))
        return false;
    if (!textUnit.startsWith(patternUnit) || patternUnit.length < 2)
        return false;
    return CLITICS.includes(textUnit.slice(patternUnit.length));
}
/**
 * How much of a phrase a line uses, 0–1: 70% for its content words being there at all, 30% for
 * them coming in order with at most 2 words in between.
 */
export function matchScore(phrase, line) {
    const all = units(phrase);
    const pattern = all.filter((u) => !STOP.has(u));
    // «چه خبر؟» is one content word without its function word: keep the whole phrase then.
    const pat = pattern.length >= 2 || pattern.length === all.length ? pattern : all;
    if (!pat.length)
        return 0;
    const text = units(line);
    const found = pat.filter((p) => text.some((t) => same(p, t))).length;
    // Longest in-order run allowing gaps ≤ 2.
    let best = 0;
    for (let start = 0; start < text.length; start++) {
        let i = 0;
        let j = start;
        let n = 0;
        let gap = 0;
        while (i < pat.length && j < text.length && gap <= 2) {
            if (same(pat[i], text[j])) {
                n++;
                i++;
                gap = 0;
            }
            else if (n > 0)
                gap++;
            j++;
            if (n === 0 && j > start)
                break;
        }
        best = Math.max(best, n);
    }
    return 0.7 * (found / pat.length) + 0.3 * (best / pat.length);
}
export const USED = 0.9;
export const BORDERLINE = 0.6;
/** Which phrases the learner's lines use: sure hits and borderline ones for Claude to confirm. */
export function detect(lines, phrases) {
    const used = [];
    const borderline = [];
    for (const phrase of phrases) {
        let best;
        for (const line of lines) {
            const score = matchScore(phrase.fa, line);
            if (!best || score > best.score)
                best = { phrase, line, score };
        }
        if (!best)
            continue;
        if (best.score >= USED)
            used.push(best);
        else if (best.score >= BORDERLINE)
            borderline.push(best);
    }
    return { used, borderline };
}
const BorderlineOut = z.object({
    items: z.array(z.object({ i: z.number().int(), used: z.boolean(), correct: z.boolean(), note: z.string().optional() })),
});
const BORDERLINE_SYSTEM = `For each item, decide whether the learner's line uses the target phrase: same meaning and the same key words, any person, tense or clitic. Then decide whether it was used correctly in spoken Tehrani.`;
/** All borderline cases of one session in one cheap call (Haiku, extract route). */
export async function confirmBorderline(hits, settings, tool) {
    if (!hits.length)
        return [];
    const input = `<items>\n${hits.map((h, i) => `${i}. target: ${h.phrase.fa}\n   line: ${h.line}`).join('\n')}\n</items>`;
    const r = await parse({ route: 'extract', tool, settings, system: BORDERLINE_SYSTEM, schema: BorderlineOut, input });
    return r.data.items.filter((x) => x.used && hits[x.i]).map((x) => ({ ...hits[x.i], correct: x.correct }));
}
/**
 * The one call tools make when they finish: detect today's phrases (and other phrases being
 * worked on) in the learner's lines, confirm borderline ones in one batch, record the uses.
 */
export async function detectAndRecord(lines, ctx) {
    const { phrases } = await todaysThree();
    const { used, borderline } = detect(lines, phrases);
    let confirmed = [];
    try {
        if (ctx.settings.keys.anthropic)
            confirmed = await confirmBorderline(borderline, ctx.settings, ctx.tool);
    }
    catch {
        // Borderline matches are a bonus; a failed call must never block saving a session.
    }
    const all = [...used.map((h) => ({ ...h, correct: true })), ...confirmed];
    await recordUses(all.map((h) => ({ cardId: h.phrase.id, where: ctx.where, evidence: h.line, sessionId: ctx.sessionId, auto: true, correct: h.correct })));
    return all;
}
