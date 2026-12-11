import { db } from '../db/schema';
import { key, tokenise } from '../fa';
import { loadGlossary, loadP1000, p1000Progress } from './p1000';
import { CLITICS, STOP, verbOf } from './useit';
import { wordKeys } from './cards';
/** Extra function words the useit STOP list leaves out on purpose (it wants content words only). */
const COMMON = [
    'بود', 'بودن', 'شد', 'میشه', 'نیست', 'هستم', 'هستی', 'هستن', 'اینجا', 'اونجا', 'همه', 'هیچ', 'چون', 'وقتی', 'بعد', 'قبل',
    'خب', 'باشه', 'آقا', 'خانم', 'روز', 'امروز', 'دیروز', 'فردا', 'کار', 'خونه', 'چیز', 'چیزی', 'کی', 'کجا', 'چرا', 'چطور', 'چند',
    'ها', 'مگه', 'فقط', 'حتی', 'همین', 'همون', 'اینو', 'اونو', 'منو', 'تورو', 'خودم', 'خودت', 'خودش', 'بیشتر', 'کمی', 'یکم',
].map(key);
const SUFFIXES = [...new Set([...CLITICS, 'ست', 'است', 'ش', 'یش', 'ای', 'یی'].map(key))].sort((a, b) => b.length - a.length);
/** Every form a word might be known under: itself, without a clitic, without a verb prefix. */
export function candidates(k) {
    const out = new Set([k]);
    const strip = (w) => {
        for (const c of SUFFIXES)
            if (w.length > c.length + 1 && w.endsWith(c))
                out.add(w.slice(0, -c.length));
    };
    // Two rounds, so «دانشجوهاست» (دانشجو + ها + ست) and «کتاب‌هامو» both get back to the word.
    strip(k);
    for (const w of [...out])
        strip(w);
    for (const p of ['نمی', 'می', 'ن', 'ب']) {
        if (k.length > p.length + 1 && k.startsWith(p))
            out.add(k.slice(p.length));
    }
    return [...out];
}
/** Is this word key known, given the known set? Function words and the 41 drilled verbs always are. */
export function isKnown(k, known) {
    if (STOP.has(k) || COMMON.includes(k))
        return true;
    if (verbOf(k))
        return true;
    return candidates(k).some((c) => known.has(c) || STOP.has(c));
}
/** Split text into sentences at . ! ? ؟ … and line breaks, keeping the end mark. */
export function splitSentences(text) {
    const out = [];
    for (const line of text.split(/\n+/)) {
        for (const m of line.matchAll(/[^.!?؟…]+[.!?؟…]*/g)) {
            const s = m[0].trim();
            if (s)
                out.push(s);
        }
    }
    return out;
}
/** One sentence: which words look new. Numbers, Latin and repeats are left out. */
export function analyseSentence(fa, known) {
    const toks = tokenise(fa).filter((t) => t.isPersian && !t.isNumber);
    const fresh = [];
    const seen = new Set();
    for (const t of toks) {
        if (seen.has(t.key) || isKnown(t.key, known) || t.keys.every((k) => isKnown(k, known)))
            continue;
        seen.add(t.key);
        fresh.push({ form: t.text, key: t.key });
    }
    return { fa, fresh, words: toks.length };
}
export const MIN_WORDS = 3;
export const MAX_WORDS = 25;
export const MAX_NEW = 3;
/** Below this many good sentences, harder ones are offered too. */
export const FEW = 5;
/**
 * The sentences worth mining from a text, best first: one new word, then two, then three.
 * Too short, too long, fully known or repeated sentences are dropped; harder ones only fill up to FEW.
 */
export function rankSentences(text, known) {
    const seen = new Set();
    const picks = [];
    const hard = [];
    let knownAll = 0;
    for (const fa of splitSentences(text)) {
        const k = key(fa);
        if (seen.has(k))
            continue;
        seen.add(k);
        const s = analyseSentence(fa, known);
        if (s.words < MIN_WORDS || s.words > MAX_WORDS)
            continue;
        if (!s.fresh.length)
            knownAll++;
        else if (s.fresh.length > MAX_NEW)
            hard.push(s);
        else
            picks.push(s);
    }
    // A dense text (or an empty lexicon on day one) still gives something to mine: the least hard first.
    const extra = picks.length < FEW ? hard.sort((a, b) => a.fresh.length - b.fresh.length).slice(0, FEW - picks.length) : [];
    picks.push(...extra);
    picks.sort((a, b) => a.fresh.length - b.fresh.length);
    return { picks, knownAll, tooHard: hard.length - extra.length };
}
/** Share of the text's Persian words (by token) that are known, 0–1. */
export function coverage(text, known) {
    const toks = tokenise(text).filter((t) => t.isPersian && !t.isNumber);
    if (!toks.length)
        return 0;
    return toks.filter((t) => isKnown(t.key, known) || t.keys.every((k) => isKnown(k, known))).length / toks.length;
}
/**
 * The known set: lexicon words marked known, active or being learned (seen), words of every
 * Bolbol card, words of Persian 1000 phrases reviewed on this device, and Persian 1000's
 * glossary. The glossary counts as known because a heritage speaker understands the everyday
 * core far better than they can say it; mining is for the words beyond it.
 */
export async function knownKeys() {
    const out = new Set();
    for (const k of Object.keys(await loadGlossary().catch(() => ({}))))
        out.add(k);
    for (const w of await db.lexicon.toArray())
        out.add(w.key);
    for (const c of await db.cards.toArray()) {
        for (const w of c.words)
            out.add(w);
        for (const w of wordKeys(c.fa))
            out.add(w);
    }
    const progress = p1000Progress();
    const p1000 = await loadP1000().catch(() => []);
    for (const p of p1000)
        if ((progress[p.id]?.[0] ?? 0) >= 1)
            for (const w of wordKeys(p.fa))
                out.add(w);
    return out;
}
/** Mark words as known (the learner said so). Never downgrades an active word. */
export async function markKnown(words, now = Date.now()) {
    await db.transaction('rw', db.lexicon, async () => {
        for (const w of words) {
            const row = await db.lexicon.get(w.key);
            if (row) {
                if (row.status === 'seen')
                    await db.lexicon.put({ ...row, status: 'known' });
            }
            else {
                await db.lexicon.put({ key: w.key, form: w.form, status: 'known', firstSeen: now, produceCount: 0, cardIds: [] });
            }
        }
    });
}
/** Record words being learned from a card (status seen), with their gloss. */
export async function markLearning(words, cardId, now = Date.now()) {
    await db.transaction('rw', db.lexicon, async () => {
        for (const w of words) {
            const row = await db.lexicon.get(w.key);
            const next = row
                ? { ...row, cardIds: [...new Set([...row.cardIds, cardId])] }
                : { key: w.key, form: w.form, status: 'seen', firstSeen: now, produceCount: 0, cardIds: [cardId] };
            if (w.gloss && !next.gloss)
                next.gloss = w.gloss;
            if (w.lemma && !next.lemma)
                next.lemma = w.lemma;
            await db.lexicon.put(next);
        }
    });
}
/** The known set plus Persian 1000's glosses, in the shape the register engine's guards want. */
export async function knownLex() {
    const [known, gl] = await Promise.all([knownKeys(), loadGlossary().catch(() => ({}))]);
    return { has: (k) => known.has(k), gloss: (k) => gl[k] };
}
