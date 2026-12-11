import { z } from 'zod';
import { db, londonDate, recordMetric, setHabit, ulid } from '../../core/db';
import { key, normalise, tokenise } from '../../core/fa';
import { parse } from '../../core/claude/client';
import { layout, lookupsPer100, sentenceCard, saveSentenceCard, translateSentence } from '../../core/read';
import { loadP1000 } from '../../core/srs/p1000';
import { splitSentences } from '../../core/srs/vocab';
import { REVISE_NOTE, STORY_SYSTEM } from './prompts';
import { LibraryStory, StoryOut } from './schema';
/**
 * Graded Reader (docs/tools/09-graded-reader.md): stories where ≥ 95% of the running words are
 * already known, in a Tehrani and a written version with aligned paragraphs.
 */
export const SPOKEN_MIN = 0.95;
export const FORMAL_MIN = 0.92;
export const MAX_REVISIONS = 2;
// ---------- the shared library ----------
/** The starter library ships with the app (public/data/graded) and is cached offline by the service worker. */
export async function loadLibrary(base = 'data/graded/') {
    const index = z.object({ stories: z.array(z.string()) }).parse(await (await fetch(`${base}index.json`)).json());
    const out = [];
    for (const f of index.stories) {
        try {
            const r = await fetch(base + f);
            if (r.ok)
                out.push(LibraryStory.parse(await r.json()));
        }
        catch {
            // A missing or malformed story doesn't block the others.
        }
    }
    return out;
}
/** Store a library story as content (once), so it reads like a generated one. */
export async function libraryContent(s) {
    const existing = await db.content.get(s.id);
    if (existing)
        return existing;
    const row = {
        id: s.id, kind: 'story', title: `${s.titleFa} · ${s.title}`, level: s.level, register: 'spoken', status: 'new', origin: 'library',
        paragraphs: s.paragraphs.map((p) => ({ spoken: normalise(p.spoken), formal: normalise(p.formal), en: p.en })),
        questions: s.questions.map((q) => ({ q: normalise(q.q), a: normalise(q.a) })), targets: s.targets.map(normalise), names: s.names.map(normalise), theme: s.theme,
        text: s.paragraphs.map((p) => normalise(p.spoken)).join('\n\n'), formalText: s.paragraphs.map((p) => normalise(p.formal)).join('\n\n'),
    };
    await db.content.put(row);
    return row;
}
export async function stories() {
    return (await db.content.where('kind').equals('story').toArray()).sort((a, b) => (b.createdAt ?? 0) - (a.createdAt ?? 0));
}
/** Share of running words known, per version; targets and names count as known. */
export function storyCoverage(paragraphs, c, extra = []) {
    const cl = { ...c, known: new Set([...c.known, ...extra.flatMap((w) => tokenise(w).map((t) => t.key))]) };
    const words = (field) => layout(paragraphs.map((p) => p[field]).join('\n'), cl).words;
    const sp = words('spoken');
    const fm = words('formal');
    const ok = (w) => w.state === 'known' || w.state === 'target';
    const unknown = [...new Set([...sp, ...fm].filter((w) => !ok(w)).map((w) => w.text))];
    return {
        spoken: sp.length ? sp.filter(ok).length / sp.length : 1,
        formal: fm.length ? fm.filter(ok).length / fm.length : 1,
        unknown,
    };
}
/** How many times each target appears in the spoken version (matched by key, clitics allowed). */
export function targetCounts(paragraphs, targets) {
    const toks = paragraphs.flatMap((p) => tokenise(p.spoken).map((t) => t.key));
    return Object.fromEntries(targets.map((t) => {
        const k = key(t);
        return [t, toks.filter((x) => x === k || (x.startsWith(k) && x.length - k.length <= 3)).length];
    }));
}
export const THEMES = ['family', 'work', 'Tehran life', 'food', 'travel', 'friends', 'news-like', 'folk tale', 'the diaspora'];
/**
 * The allowed vocabulary: the Persian 1000 deck's words by frequency, plus the learner's known
 * words, at most `limit` (the level profile in the spec, compressed to keep tokens down).
 */
export async function allowedWords(c, limit = 2500) {
    const freq = new Map();
    for (const p of await loadP1000().catch(() => []))
        for (const t of tokenise(p.fa))
            if (t.isPersian)
                freq.set(t.text, (freq.get(t.text) ?? 0) + 1);
    const ranked = [...freq.entries()].sort((a, b) => b[1] - a[1]).map(([w]) => w);
    const lexicon = (await db.lexicon.toArray()).filter((w) => w.status !== 'seen').map((w) => w.form);
    const out = [...new Set([...lexicon, ...ranked])].filter((w) => c.known.has(key(w)) || freq.has(w));
    return out.slice(0, limit);
}
/** Target words: what the learner is learning now (seen in the lexicon), most recent first. */
export async function pickTargets(n) {
    const seen = (await db.lexicon.where('status').equals('seen').toArray()).sort((a, b) => b.firstSeen - a.firstSeen);
    return seen.slice(0, n).map((w) => w.form);
}
export function storyInput(req, allowed, targets, recent, tooHard, previous) {
    const parts = [
        `<theme>${req.theme}</theme>`,
        `<length>about ${req.length} words per version, ${req.length <= 150 ? 3 : req.length <= 300 ? 4 : 6} paragraphs</length>`,
        `<register>${req.register === 'both' ? 'both versions matter equally' : `the learner will mostly read the ${req.register} version`}</register>`,
        `<targets>${targets.join('، ')}</targets>`,
        `<choose_new>${Math.max(0, req.budget - targets.length)}</choose_new>`,
        `<recent_topics>${recent.join(' | ') || 'none'}</recent_topics>`,
        `<allowed_words>\n${allowed.join(' ')}\n</allowed_words>`,
    ];
    if (tooHard?.length && previous) {
        parts.push(`<previous_story>${JSON.stringify(previous)}</previous_story>`, `<too_hard_words>${tooHard.join('، ')}</too_hard_words>`, REVISE_NOTE);
    }
    return parts.join('\n');
}
/**
 * Generate, validate on this device, revise up to twice with the words that were too hard, then
 * accept (marking the leftovers as extra targets if it still fails), and store it.
 */
export async function generateStory(req, c, settings, now = Date.now()) {
    const allowed = await allowedWords(c);
    const targets = await pickTargets(req.budget);
    const recent = (await stories()).slice(0, 5).map((s) => s.title);
    let cost = 0;
    let out;
    let cov;
    let revisions = 0;
    for (let attempt = 0; attempt <= MAX_REVISIONS; attempt++) {
        const tooHard = attempt ? cov.unknown.slice(0, 40) : undefined;
        const r = await parse({ route: 'generate', tool: 'reader', settings, system: STORY_SYSTEM, schema: StoryOut, input: storyInput(req, allowed, targets, recent, tooHard, out) });
        cost += r.costUsd;
        out = r.data;
        const extra = [...out.targetsUsed, ...targets, ...out.names];
        cov = storyCoverage(out.paragraphs, c, extra);
        revisions = attempt;
        if (cov.spoken >= SPOKEN_MIN && cov.formal >= FORMAL_MIN)
            break;
    }
    const story = out;
    const pass = cov.spoken >= SPOKEN_MIN && cov.formal >= FORMAL_MIN;
    const allTargets = [...new Set([...targets, ...story.targetsUsed, ...(pass ? [] : cov.unknown)])].map(normalise);
    const paragraphs = story.paragraphs.map((p) => ({ spoken: normalise(p.spoken), formal: normalise(p.formal), en: p.en }));
    const content = {
        id: ulid(now), kind: 'story', title: `${story.title} · ${story.titleEn}`, level: 'A2', register: 'spoken', status: 'new', origin: 'generated',
        paragraphs, questions: story.questions.slice(0, 3), targets: allTargets, names: story.names.map(normalise), theme: req.theme, createdAt: now,
        text: paragraphs.map((p) => p.spoken).join('\n\n'), formalText: paragraphs.map((p) => p.formal).join('\n\n'),
        coverage: { at: now, knownShare: cov.spoken, unknownKeys: cov.unknown.map(key) },
    };
    await db.content.put(content);
    await recordMetric('read.generated', 1, { tool: 'reader', at: now, tags: { revisions: String(revisions), pass: String(pass) } });
    const res = { content, coverage: cov, revisions, costUsd: cost };
    if (!pass)
        res.warning = `Still ${cov.unknown.length} harder words after ${MAX_REVISIONS} rewrites; they're marked as extra targets.`;
    return res;
}
export const rs = (s) => s.analysis;
export async function openStory(content, now = Date.now()) {
    const open = (await db.sessions.where('tool').equals('reader').toArray()).find((s) => rs(s).contentId === content.id && !rs(s).doneAt);
    if (open)
        return open;
    const words = (content.paragraphs ?? []).reduce((n, p) => n + tokenise(p.spoken).filter((t) => t.isPersian).length, 0);
    const row = { id: ulid(now), tool: 'reader', startedAt: now, status: 'captured', input: content.id, wordCount: words, updatedAt: now,
        analysis: { contentId: content.id, lookups: [], openedAt: now, mined: [] } };
    await db.sessions.put(row);
    if (content.status === 'new')
        await db.content.update(content.id, { status: 'started' });
    return row;
}
async function put(s, st, status) {
    const row = { ...s, analysis: st, status: status ?? s.status, updatedAt: Date.now() };
    await db.sessions.put(row);
    return row;
}
export async function addLookup(s, id) {
    const st = rs(s);
    return st.lookups.includes(id) ? s : put(s, { ...st, lookups: [...st.lookups, id] });
}
/** Sentences of a paragraph in both registers, aligned by position when the counts match. */
export function alignedSentences(p) {
    const a = splitSentences(p.spoken);
    const b = splitSentences(p.formal);
    return a.map((s, i) => (a.length === b.length ? { spoken: s, formal: b[i] } : { spoken: s }));
}
/** ★ a sentence: a card with both registers and the story as source; English from Claude when possible. */
export async function mineSentence(s, content, para, sent, settings) {
    const p = content.paragraphs[para];
    let en = p.en ?? '';
    let tr = '';
    if (settings.keys.anthropic && (typeof navigator === 'undefined' || navigator.onLine !== false)) {
        try {
            const t = await translateSentence(sent.spoken, settings, 'reader');
            en = t.en;
            tr = t.tr;
        }
        catch { /* keep the paragraph's English */ }
    }
    const card = sentenceCard({ original: sent.spoken, spoken: sent.spoken, formal: sent.formal ?? sent.spoken, en, tr }, { tool: 'reader', sessionId: s.id, title: content.title });
    const r = await saveSentenceCard(card);
    if (r === 'saved')
        await put(s, { ...rs(s), mined: [...rs(s).mined, card.id] });
    return r;
}
/** The new-word budget for the next story, tuned by how the last one felt (3–8). */
export function nextBudget(current, rating) {
    const n = rating === 'easy' ? current + 1 : rating === 'hard' ? current - 1 : current;
    return Math.min(8, Math.max(3, n));
}
const BUDGET = 'bolbol-reader-budget';
export const getBudget = () => Number(localStorage.getItem(BUDGET) ?? 5) || 5;
export const setBudget = (n) => localStorage.setItem(BUDGET, String(n));
export async function finishStory(s, content, answers, rating, now = Date.now()) {
    const st = rs(s);
    const words = s.wordCount ?? 0;
    const minutes = Math.max(0.5, (now - st.openedAt) / 60_000);
    const tags = { story: content.id };
    await recordMetric('read.lookupsPer100', lookupsPer100(st.lookups.length, words), { tool: 'reader', sessionId: s.id, at: now, tags });
    await recordMetric('read.words', words, { tool: 'reader', sessionId: s.id, at: now, tags });
    if (minutes < 60)
        await recordMetric('read.wpm', Math.round(words / minutes), { tool: 'reader', sessionId: s.id, at: now, tags });
    if (answers.length)
        await recordMetric('read.comprehension', Math.round((100 * answers.filter(Boolean).length) / answers.length), { tool: 'reader', sessionId: s.id, at: now, tags });
    await db.content.update(content.id, { status: 'done', rating: rating === 'easy' ? 5 : rating === 'hard' ? 2 : 4 });
    if (rating)
        setBudget(nextBudget(getBudget(), rating));
    await setHabit(8, true, londonDate(now));
    return put(s, { ...st, doneAt: now, answers, ...(rating ? { rating } : {}) }, 'done');
}
