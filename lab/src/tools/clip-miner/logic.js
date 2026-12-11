import { db, londonDate, recordMetric, setHabit, ulid, } from '../../core/db';
import { key, normalise, tokenise } from '../../core/fa';
import { parse } from '../../core/claude/client';
import { availableTranscribers, audioDuration } from '../../core/speech';
import { deleteAudio, loadAudio, saveAudio } from '../../core/speech/audio-store';
import { cutWindow } from '../../core/listen/pcm';
import { segmentWords, spreadTimes } from '../../core/listen/segment';
import { summarise } from '../../core/listen/drill';
import { isKnown, markLearning } from '../../core/srs/vocab';
import { newFsrs } from '../../core/srs/cards';
import { redact, restore } from '../../core/privacy/redact';
import { ClipOut } from './schema';
import { CLIP_SYSTEM } from './prompts';
export const DEFAULT_WINDOW = 90;
export const WINDOWS = [60, 90, 120];
const state = (s) => s.analysis;
async function put(s, st, status) {
    const next = { ...s, analysis: st, status: status ?? s.status, updatedAt: Date.now() };
    await db.sessions.put(next);
    return next;
}
export async function clipSessions() {
    return db.sessions.where('tool').equals('clip-miner').reverse().sortBy('startedAt');
}
export function seriesNames(sessions) {
    return [...new Set(sessions.map((s) => state(s).series).filter((x) => !!x))];
}
/** Add a file: saved to this device (OPFS), never uploaded. */
export async function createClip(input) {
    const now = Date.now();
    const id = ulid(now);
    const path = await saveAudio(id, input.file);
    const durationSec = await audioDuration(input.file);
    const name = input.file instanceof File ? input.file.name.replace(/\.[^.]+$/, '') : 'Clip';
    const title = input.title?.trim() || name;
    const url = input.url?.trim() || undefined;
    const series = input.series?.trim() || undefined;
    const content = {
        id, kind: 'clip', title, register: 'spoken', status: 'new',
        audio: { opfsPath: path, mime: input.file.type, durationSec: durationSec ?? 0, bytes: input.file.size },
        ...(url ? { url } : {}), ...(series ? { series } : {}),
    };
    await db.content.put(content);
    const st = {
        stage: 'window', title, original: { path, mime: input.file.type, bytes: input.file.size, ...(durationSec ? { durationSec } : {}) },
        segments: [], glosses: [], reduced: [], results: [], cardIds: [], costUsd: 0,
        ...(url ? { url } : {}), ...(series ? { series } : {}),
    };
    const row = { id, tool: 'clip-miner', startedAt: now, status: 'captured', input: id, analysis: st, updatedAt: now, durationSec };
    await db.sessions.put(row);
    return row;
}
/**
 * Fetch audio from a link. Many podcast hosts allow it straight from the browser; when one
 * doesn't (CORS), the local bridge fetches it. Either way the file is stored on this device only.
 */
export async function fetchAudio(url, settings, signal) {
    const name = decodeURIComponent(new URL(url).pathname.split('/').pop() || 'clip.mp3');
    const asFile = async (res) => new File([await res.blob()], name, { type: res.headers.get('content-type')?.split(';')[0] || 'audio/mpeg' });
    try {
        const res = await fetch(url, { signal });
        if (res.ok)
            return await asFile(res);
    }
    catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError')
            throw e;
    }
    if (settings.bridgeUrl && settings.bridgeToken) {
        const res = await fetch(`${settings.bridgeUrl.replace(/\/$/, '')}/fetch?url=${encodeURIComponent(url)}`, {
            headers: { Authorization: `Bearer ${settings.bridgeToken}` }, signal,
        }).catch(() => undefined);
        if (res?.ok)
            return asFile(res);
    }
    throw new Error("That site doesn't let a browser download its audio. Download the episode, then add the file, or start the local bridge.");
}
/** Prefer the transcriber chosen in Settings if it gives word times, then any that does. */
export function pickTranscriber(settings, list = availableTranscribers(settings)) {
    const chosen = list.find((t) => t.id === settings.transcriber);
    if (chosen?.caps.words)
        return chosen;
    return list.find((t) => t.caps.words) ?? chosen ?? list[0];
}
/** Words with times from any provider; spread by length when a provider gives none. */
export function timedWords(t, seconds) {
    const withWords = t.segments.flatMap((s) => s.words ?? []);
    if (withWords.length)
        return { words: withWords.map((w) => ({ w: normalise(w.w), start: w.start, end: w.end })), approx: false };
    const words = t.segments.flatMap((s, i) => {
        const a = s.start ?? (seconds * i) / t.segments.length;
        const b = s.end ?? (seconds * (i + 1)) / t.segments.length;
        return spreadTimes(normalise(s.text), a, b);
    });
    return { words, approx: true };
}
/** Words in the window the learner probably doesn't know: these get glossed. */
export function unknownForms(text, known, cap = 60) {
    const out = new Map();
    for (const t of tokenise(text)) {
        if (!t.isPersian || t.isNumber || out.has(t.key))
            continue;
        if (isKnown(t.key, known) || t.keys.every((k) => isKnown(k, known)))
            continue;
        out.set(t.key, t.text);
    }
    return [...out.values()].slice(0, cap);
}
export function clipInput(segments, gloss) {
    const lines = segments.map((s, i) => `${i}. ${s.raw}`);
    return `<segments>\n${lines.join('\n')}\n</segments>\n<gloss_words>${gloss.join('، ')}</gloss_words>`;
}
/** Merge Claude's lines into the local segments, by number. A missing line keeps the raw text. */
export function applyExtract(segs, out, restoreNames = (s) => s) {
    const byI = new Map(out.segments.map((s) => [s.i, s]));
    const segments = segs.map((s, i) => {
        const o = byI.get(i);
        return { start: s.start, end: s.end, raw: restoreNames(s.raw), fa: normalise(restoreNames(o?.fa || s.raw)), en: restoreNames(o?.en ?? '') };
    });
    const seen = new Set();
    const glosses = [];
    for (const g of out.glosses) {
        const form = normalise(g.form);
        const k = key(form);
        if (!k || seen.has(k))
            continue;
        seen.add(k);
        glosses.push({ form, key: k, gloss: g.gloss, tr: g.tr });
    }
    return { segments, glosses, reduced: out.reduced.map((r) => ({ form: normalise(r.form), full: normalise(r.full) })) };
}
/**
 * Step 2: cut the window, transcribe it, segment it here, and have Claude clean, translate and gloss.
 * Each failure leaves the clip on the window step with a message, so it can be retried.
 */
export async function processWindow(s, start, length, settings, known, onStep, signal) {
    let st = state(s);
    try {
        const transcriber = pickTranscriber(settings);
        if (!transcriber)
            throw new Error('Add an OpenAI or Azure key (or pair the local bridge) in Settings to transcribe clips.');
        if (!settings.keys.anthropic)
            throw new Error('Add your Anthropic key in Settings to clean up and gloss the transcript.');
        onStep('Cutting the part you picked…');
        const file = await loadAudio(st.original.path);
        if (!file)
            throw new Error('The audio file is gone from this device. Add it again.');
        const { wav, seconds } = await cutWindow(file, start, length, st.original.durationSec);
        // Cards made from an earlier window keep playing it, so it's only removed when nothing uses it.
        if (st.window && !st.cardIds.length)
            await deleteAudio(st.window.path);
        const path = await saveAudio(`${s.id}-w${Math.round(start)}`, wav);
        onStep(`Transcribing with ${transcriber.label}…`);
        const t = await transcriber.transcribe(wav, { signal });
        const { words, approx } = timedWords(t, seconds);
        if (words.length < 3)
            throw new Error("The transcriber heard almost nothing in that part. Try another start time.");
        const segs = segmentWords(words).map((g) => ({ start: g.start, end: g.end, raw: g.text }));
        onStep('Cleaning up and glossing…');
        const red = redact(segs.map((g) => g.raw).join('\n'), settings.redactNames, settings.friendName);
        const redLines = red.text.split('\n');
        const input = clipInput(redLines.map((raw) => ({ raw })), unknownForms(red.text, known));
        const r = await parse({ route: 'extract', tool: 'clip-miner', settings, system: CLIP_SYSTEM, schema: ClipOut, input, signal });
        const merged = applyExtract(segs, r.data, (x) => restore(x, red.redactions));
        await db.transcripts.put({
            id: s.id, sessionId: s.id, provider: t.provider, model: t.model, language: 'fa',
            speakers: [{ label: 'S', role: 'other' }],
            segments: merged.segments.map((g) => ({ start: g.start, end: g.end, speaker: 'S', text: g.raw, clean: g.fa })),
            redactions: red.redactions,
        });
        await db.content.update(s.id, { status: 'started', text: merged.segments.map((g) => g.fa).join('\n') });
        st = {
            ...st, stage: 'drill', window: { start, length, path, seconds }, ...merged, approxTimes: approx, provider: transcriber.label,
            results: [], costUsd: st.costUsd + r.costUsd,
        };
        delete st.error;
        return await put({ ...s, transcriptId: s.id }, st, 'analysed');
    }
    catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError')
            return s;
        return put(s, { ...st, error: e instanceof Error ? e.message : String(e) }, 'failed');
    }
}
export async function saveResult(s, r) {
    const st = state(s);
    return put(s, { ...st, results: [...st.results.filter((x) => x.i !== r.i), r].sort((a, b) => a.i - b.i) });
}
/** Back to the window step to work on another part of the same file. */
export async function newWindow(s) {
    return put(s, { ...state(s), stage: 'window', results: [] }, 'captured');
}
/** A card for each starred segment: the sentence, its translation, glosses, and its slice of the window audio. */
export function buildCards(st, sessionId, now = Date.now()) {
    const gl = new Map(st.glosses.map((g) => [g.key, g]));
    const starred = new Set(st.results.filter((r) => r.starred).map((r) => r.i));
    return st.segments.flatMap((seg, i) => {
        if (!starred.has(i) || !st.window)
            return [];
        const keys = tokenise(seg.fa).filter((t) => t.isPersian).map((t) => t.key);
        const glossed = [...new Set(keys)].map((k) => gl.get(k)).filter((g) => !!g);
        const card = {
            id: `lab-${ulid(now + i)}`, fa: seg.fa, en: seg.en, kind: 'sentence',
            words: glossed.map((g) => g.key),
            source: { tool: 'clip-miner', sessionId, at: now, t: seg.start, note: st.title, ...(st.url ? { url: st.url } : {}) },
            tags: ['clip', 'listen', ...(st.series ? [`series:${st.series}`] : [])],
            clip: { src: 'opfs', path: st.window.path, start: seg.start, end: seg.end },
            fsrs: newFsrs(now), ladder: 'new', useCount: 0, suspended: false, createdAt: now + i, updatedAt: now + i,
        };
        if (glossed.length)
            card.note = glossed.slice(0, 4).map((g) => `${g.form} = ${g.gloss}`).join(' · ');
        if (glossed.length)
            card.tr = glossed.map((g) => g.tr).join(' · ');
        return [card];
    });
}
/** Summary, metrics, cards, habit 6, and tomorrow's re-listen. */
export async function finishDrill(s, now = Date.now()) {
    const st = state(s);
    const summary = summarise(st.results);
    const cards = buildCards(st, s.id, now);
    await db.cards.bulkPut(cards);
    const gl = new Map(st.glosses.map((g) => [g.key, g]));
    for (const c of cards) {
        await markLearning(c.words.map((k) => ({ key: k, form: gl.get(k)?.form ?? k, gloss: gl.get(k)?.gloss })), c.id, now);
    }
    if (summary.wer !== undefined)
        await recordMetric('listen.wer', Math.round(summary.wer * 1000) / 10, { tool: 'clip-miner', sessionId: s.id, tags: { source: 'native' } });
    for (const [tag, n] of Object.entries(summary.tags)) {
        if (n)
            await recordMetric('listen.missType', n, { tool: 'clip-miner', sessionId: s.id, tags: { tag } });
    }
    if (st.window)
        await recordMetric('listen.minutes', Math.round((st.window.seconds / 60) * 10) / 10, { tool: 'clip-miner', sessionId: s.id, tags: { kind: 'native' } });
    await db.content.update(s.id, { status: 'done', doneAt: now });
    await setHabit(6, true, londonDate(now));
    return put(s, { ...st, stage: 'done', summary, cardIds: [...st.cardIds, ...cards.map((c) => c.id)] }, 'done');
}
export async function deleteClip(s) {
    const st = state(s);
    await deleteAudio(st.original.path);
    if (st.window && !st.cardIds.length)
        await deleteAudio(st.window.path); // cards keep their slice
    await db.sessions.delete(s.id);
    await db.content.delete(s.id);
    await db.transcripts.delete(s.id);
}
