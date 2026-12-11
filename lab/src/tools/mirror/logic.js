import { db, DEFAULT_SETTINGS, londonDate, recordMetric, setHabit, ulid } from '../../core/db';
import { focusFor } from '../../core/plan/focus';
import { normalise } from '../../core/fa';
import { parse } from '../../core/claude/client';
import { clampSeverity } from '../../core/claude/schemas';
import { redact } from '../../core/privacy/redact';
import { availableTranscribers, TranscribeError } from '../../core/speech';
import { fluency, roughWpm } from '../../core/metrics/fluency';
import { cardForError, cardFromDraft, dedupeDrafts, existingKeys } from '../../core/srs/cards';
import { knownPhrases } from '../../core/srs/known';
import { detectAndRecord } from '../../core/srs/useit';
import { MirrorOut } from './schema';
import { MIRROR_SYSTEM } from './prompts';
import { DAILY, SELF_TEST, drawTopic } from './topics';
export const MODES = {
    '432': { name: '4-3-2', rounds: [240, 180, 120], blurb: 'Tell the same story 3 times: 4, 3, then 2 minutes. You get faster each round.' },
    free: { name: 'Free talk', rounds: [null], blurb: 'Talk about anything for 1 to 5 minutes.' },
    benchmark: { name: 'Benchmark', rounds: [120], blurb: '2 minutes on a fresh topic. Do it on Saturdays to see your progress.' },
    'self-test': { name: 'Monthly self-test', rounds: [180], blurb: '3 minutes on a topic from the fixed list of 20.' },
};
export const FREE_MAX_SEC = 300;
const state = (s) => s.analysis;
export const audioKey = (id, i) => `${id}#${i}`;
async function put(s, st, status) {
    const next = { ...s, analysis: st, status: status ?? s.status, updatedAt: Date.now() };
    if (st.error)
        next.error = st.error;
    else
        delete next.error;
    await db.sessions.put(next);
    return next;
}
export async function mirrorSessions() {
    return db.sessions.where('tool').equals('mirror').reverse().sortBy('startedAt');
}
/** Today's topic for a mode. "Another" passes n > 0. Self-test: fixed per date, never the last test's topic. */
export function topicFor(mode, date, n = 0, lastSelfTest) {
    if (mode === 'self-test')
        return drawTopic(SELF_TEST, `self-test:${date}`, lastSelfTest);
    return drawTopic(DAILY, `${mode}:${date}:${n}`);
}
export async function lastSelfTestTopic() {
    const s = (await mirrorSessions()).find((x) => x.mode === 'self-test' && londonDate(x.startedAt) !== londonDate());
    return s ? state(s).topic.en : undefined;
}
export async function createMirror(mode, topic) {
    const now = Date.now();
    const st = { stage: 'recording', mode, topic, rounds: MODES[mode].rounds.map((limitSec) => ({ limitSec })), redactions: [], costUsd: 0 };
    const row = { id: ulid(now), tool: 'mirror', startedAt: now, status: 'captured', mode, topic: topic.en, analysis: st, updatedAt: now };
    await db.sessions.put(row);
    return row;
}
/** The next round to record, or -1 when all are in. */
export function nextRound(st) {
    return st.rounds.findIndex((r) => r.durationSec === undefined);
}
/** Keep one round's audio on this device (privacy rule 1) and move on. */
export async function saveRound(s, i, blob, durationSec) {
    const st = state(s);
    await db.audio.put({ sessionId: audioKey(s.id, i), blob, mime: blob.type, at: Date.now(), marks: [] });
    const rounds = st.rounds.map((r, j) => (j === i ? { ...r, durationSec, overTime: r.limitSec !== null && durationSec > r.limitSec + 2 } : r));
    const done = rounds.every((r) => r.durationSec !== undefined);
    const total = rounds.reduce((n, r) => n + (r.durationSec ?? 0), 0);
    return put({ ...s, durationSec: total }, { ...st, rounds, stage: done ? 'recorded' : 'recording' }, done ? 'captured' : s.status);
}
/** Words from every segment, in time order (a provider without word times gives none). */
function wordsOf(t) {
    return t.segments.flatMap((x) => x.words ?? []).map((w) => ({ ...w, w: normalise(w.w) }));
}
/** Transcribe each round with a provider that gives word times when there is one, then measure. */
export async function transcribeStep(s, settings) {
    const st = state(s);
    const providers = availableTranscribers(settings);
    const p = providers.find((x) => x.id === settings.transcriber && x.caps.words) ?? providers.find((x) => x.caps.words) ?? providers[0];
    if (!p)
        return put(s, { ...st, error: 'Add an OpenAI or Azure Speech key in Settings, or set up the bridge, to transcribe.' });
    const rounds = [...st.rounds];
    const redactions = [...st.redactions];
    for (let i = 0; i < rounds.length; i++) {
        const r = rounds[i];
        if (r.text !== undefined)
            continue;
        const audio = await db.audio.get(audioKey(s.id, i));
        if (!audio)
            return put(s, { ...st, rounds, error: `Round ${i + 1}'s recording is no longer on this device.` });
        try {
            const t = await p.transcribe(audio.blob, { speakers: 1, hint: st.topic.fa });
            const red = redact(normalise(t.text), settings.redactNames, settings.friendName);
            for (const x of red.redactions)
                if (!redactions.some((y) => y.placeholder === x.placeholder))
                    redactions.push(x);
            const words = wordsOf(t);
            rounds[i] = words.length
                ? { ...r, text: red.text, words, fluency: fluency(words) }
                : { ...r, text: red.text, rough: roughWpm(red.text, r.durationSec ?? t.durationSec ?? 0) };
        }
        catch (e) {
            return put(s, { ...st, rounds, redactions, error: e instanceof TranscribeError || e instanceof Error ? e.message : String(e) });
        }
    }
    return put(s, { ...st, rounds, redactions, stage: 'transcribed', error: undefined }, 'transcribed');
}
/** wpm for a round: measured when there are word times, rough otherwise. */
export const wpmOf = (r) => r.fluency?.wpm ?? r.rough ?? 0;
function mmss(sec) {
    return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}
export function analysisInput(st, known, focus) {
    const rounds = st.rounds.map((r, i) => `Round ${i + 1}${r.limitSec ? ` (${r.limitSec / 60} min)` : ''}:\n${r.text ?? ''}`).join('\n\n');
    const metrics = st.rounds.map((r, i) => {
        const f = r.fluency;
        return f
            ? `Round ${i + 1}: ${f.wpm.toFixed(0)} wpm, ${f.pausesPerMin.toFixed(1)} pauses/min, mean run ${f.mlr.toFixed(1)} words, longest pause ${f.maxPauseSec.toFixed(1)} s, ${f.filled} fillers, ${f.english} English words`
            : `Round ${i + 1}: about ${wpmOf(r).toFixed(0)} wpm (no pause data)`;
    }).join('\n');
    const pauses = st.rounds.flatMap((r, i) => (r.fluency?.longPauses ?? []).map((p) => `Round ${i + 1} [${mmss(p.at)}] ${p.sec.toFixed(1)} s: «${p.before}» … «${p.after}»`));
    return [
        `<topic>${st.topic.en} / ${st.topic.fa}</topic>`,
        `<weekly_focus>${focus.join(', ') || 'none set'}</weekly_focus>`,
        `<known_phrases>\n${known.join('\n')}\n</known_phrases>`,
        `<metrics>\n${metrics}\n</metrics>`,
        `<long_pauses>\n${pauses.join('\n') || 'none'}\n</long_pauses>`,
        `<rounds>\n${rounds}\n</rounds>`,
    ].join('\n\n');
}
/** One Claude call (Opus, high effort) with every round. */
export async function analyseStep(s, settings) {
    const st = state(s);
    const all = st.rounds.map((r) => r.text ?? '').join('\n');
    if (!all.trim())
        return put(s, { ...st, error: 'Nothing was heard in the recording. Try again closer to the microphone.' });
    const known = await knownPhrases(all, 150);
    try {
        const r = await parse({ route: 'correct', tool: 'mirror', settings, system: MIRROR_SYSTEM, schema: MirrorOut, input: analysisInput(st, known, focusFor(londonDate(), settings.weeklyFocus)) });
        const result = {
            ...r.data,
            fixes: r.data.fixes.slice(0, 3),
            cards: dedupeDrafts(r.data.cards, await existingKeys(known), 6),
            errors: r.data.errors.map((e) => ({ ...e, severity: clampSeverity(e.severity) })),
        };
        return put(s, { ...st, result, stage: 'analysed', costUsd: st.costUsd + r.costUsd, error: undefined }, 'analysed');
    }
    catch (e) {
        return put(s, { ...st, error: e instanceof Error ? e.message : String(e) });
    }
}
/** Errors a minute over all rounds (severity ≥ 2, not self-corrected), as metrics.md defines. */
export function errorsPerMin(st) {
    const min = st.rounds.reduce((n, r) => n + (r.fluency?.speakingSec ?? r.durationSec ?? 0), 0) / 60;
    const n = (st.result?.errors ?? []).filter((e) => e.severity >= 2 && !e.selfCorrected).length;
    return min > 0 ? n / min : 0;
}
/** Save: cards, errors, one set of speech.* metrics per round (tagged by mode and round), habit 4. */
export async function saveStep(s, accepted, settings) {
    const st = state(s);
    if (!st.result)
        return s;
    const now = Date.now();
    const source = { tool: 'mirror', sessionId: s.id };
    const cards = accepted.map((d) => cardFromDraft(d, source, now));
    const errors = st.result.errors.map((e) => ({
        id: ulid(now), at: now, source: { ...source, ...(e.at !== undefined ? { at: e.at } : {}) }, channel: 'speech', type: e.type,
        wrong: e.wrong, right: e.right, context: e.context, explanation: e.explanation, severity: clampSeverity(e.severity),
        selfCorrected: e.selfCorrected, friendCorrected: false, cardId: cardForError(cards, e.wrong), correctUsesSince: 0,
    }));
    const epm = errorsPerMin(st);
    await db.transaction('rw', [db.cards, db.errors, db.sessions, db.metrics, db.habits], async () => {
        await db.cards.bulkPut(cards);
        await db.errors.bulkPut(errors);
        for (const [i, r] of st.rounds.entries()) {
            const opts = { tool: 'mirror', sessionId: s.id, at: now + i, tags: { mode: st.mode, round: String(i + 1) } };
            await recordMetric('speech.wpm', wpmOf(r), opts);
            const f = r.fluency;
            if (!f)
                continue;
            await recordMetric('speech.pausesPerMin', f.pausesPerMin, opts);
            await recordMetric('speech.longPausesPerMin', f.longPausesPerMin, opts);
            await recordMetric('speech.maxPauseSec', f.maxPauseSec, opts);
            await recordMetric('speech.mlr', f.mlr, opts);
            await recordMetric('speech.filledPerMin', f.filledPerMin, opts);
            await recordMetric('speech.englishPerMin', f.englishPerMin, opts);
        }
        await recordMetric('speech.errorsPerMin', epm, { tool: 'mirror', sessionId: s.id, at: now, tags: { mode: st.mode } });
        await setHabit(4, true, londonDate(now));
        await db.sessions.put({ ...s, status: 'done', analysis: { ...st, stage: 'done' }, metrics: { wpm: wpmOf(st.rounds.at(-1)), errorsPerMin: epm }, updatedAt: now });
    });
    // Use-It: today's phrases said for real in the monologue.
    await detectAndRecord(st.rounds.map((r) => r.text ?? ''), { where: 'monologue', sessionId: s.id, tool: 'mirror', settings: settings ?? DEFAULT_SETTINGS }).catch(() => []);
    return (await db.sessions.get(s.id));
}
/** Delete a session and its recordings from this device. */
export async function deleteMirror(s) {
    const st = state(s);
    await db.transaction('rw', [db.sessions, db.audio, db.metrics], async () => {
        await db.sessions.delete(s.id);
        for (let i = 0; i < st.rounds.length; i++)
            await db.audio.delete(audioKey(s.id, i));
        await db.metrics.where('sessionId').equals(s.id).delete();
    });
}
/** Benchmark history: last round wpm, longest pause and errors a minute per finished benchmark or self-test. */
export async function history() {
    return (await mirrorSessions())
        .filter((s) => s.status === 'done' && (s.mode === 'benchmark' || s.mode === 'self-test'))
        .map((s) => {
        const st = state(s);
        const last = st.rounds.at(-1);
        return { at: s.startedAt, mode: st.mode, wpm: wpmOf(last), ...(last.fluency ? { maxPauseSec: last.fluency.maxPauseSec } : {}), errorsPerMin: errorsPerMin(st) };
    })
        .reverse();
}
