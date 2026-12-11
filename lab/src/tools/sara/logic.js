import { db, londonDate, recordMetric, setHabit, ulid } from '../../core/db';
import { focusFor } from '../../core/plan/focus';
import { key, normalise } from '../../core/fa';
import { parse } from '../../core/claude/client';
import { clampSeverity } from '../../core/claude/schemas';
import { toolSpendThisCycle } from '../../core/claude/budget';
import { redact, restore } from '../../core/privacy/redact';
import { cardForError, cardFromDraft, dedupeDrafts, existingKeys } from '../../core/srs/cards';
import { detectAndRecord } from '../../core/srs/useit';
import { ANALYSE_SYSTEM, MODE_RULES, SCENARIOS, SUMMARY_SYSTEM } from './prompts';
import { AnalysisOut, SummaryOut } from './schema';
export { SCENARIOS };
// ---------- text helpers ----------
const SAY = /^\s*[-–•]?\s*بگو\s*[:：]\s*(.+)$/;
/** Sara's «بگو: fa | finglish | english» lines. */
export function parseTargets(text) {
    const out = [];
    for (const line of text.split('\n')) {
        const m = SAY.exec(line);
        if (!m)
            continue;
        const [fa, tr, en] = m[1].split('|').map((x) => x.trim().replace(/^«|»$/g, ''));
        if (fa)
            out.push({ fa: normalise(fa), ...(tr ? { tr } : {}), ...(en ? { en } : {}) });
    }
    return out;
}
/** What Sara says out loud: her words with each «بگو:» line cut to just the Persian. */
export function spokenText(text) {
    return text
        .split('\n')
        .map((line) => {
        const m = SAY.exec(line);
        return m ? m[1].split('|')[0].trim() : line;
    })
        .join('\n');
}
/** The text bubble without «بگو:» lines (they show as a "Say this" card instead). */
export function bubbleText(text) {
    return text.split('\n').filter((l) => !SAY.test(l)).join('\n').trim();
}
const SENTENCE_END = /([.!?؟!…]+["»)]?)(\s+|$)|\n+/g;
/**
 * Split streamed text into whole sentences for TTS as they arrive. Returns the finished
 * sentences and the unfinished rest. Very short pieces («آره.») are joined to the next one, so
 * the voice doesn't stop and start on every word.
 */
export function takeSentences(buffer, final = false, min = 12) {
    const sentences = [];
    let last = 0;
    let carry = '';
    SENTENCE_END.lastIndex = 0;
    for (let m = SENTENCE_END.exec(buffer); m; m = SENTENCE_END.exec(buffer)) {
        const end = m.index + (m[1]?.length ?? 0);
        const piece = (carry + buffer.slice(last, end)).trim();
        last = m.index + m[0].length;
        if (!piece)
            continue;
        if ([...piece].length < min) {
            carry = `${piece} `;
            continue;
        }
        sentences.push(piece);
        carry = '';
    }
    let rest = carry + buffer.slice(last);
    if (final) {
        if (rest.trim())
            sentences.push(rest.trim());
        rest = '';
    }
    return { sentences, rest };
}
/** Latin-script words (2+ letters) in a turn: the English-blocked trigger (acceptance criterion 4). */
export function englishWords(text) {
    return text.match(/[A-Za-z][A-Za-z']+/g) ?? [];
}
/** «تموم» or "let's stop" ends the chat with a recap. */
export function isStop(text) {
    const k = key(text).replace(/[.!؟?]/g, '').trim();
    return /^(تموم|تمام|بسه|stop|lets stop|let's stop|that's it|end)$/i.test(k) || /\bلت?س? ?استاپ\b/.test(k);
}
/** How close a repeat was to Sara's line: the share of the line's words the learner said (letters and ZWNJ ignored). */
export function repeatScore(target, said) {
    const words = (s) => key(s).replace(/[.,!?؟،؛«»:]/g, ' ').split(/\s+/).filter(Boolean);
    const want = words(target);
    if (!want.length)
        return 0;
    const have = words(said);
    let hits = 0;
    for (const w of want) {
        const i = have.indexOf(w);
        if (i >= 0) {
            hits++;
            have.splice(i, 1);
        }
    }
    return hits / want.length;
}
/** Words of the target the learner left out, for the "missed" hint under a repeat. */
export function missedWords(target, said) {
    const saidKeys = new Set(key(said).split(/\s+/));
    return target.replace(/[.,!?؟،؛«»:]/g, ' ').split(/\s+/).filter((w) => w && !saidKeys.has(key(w)));
}
/** Speakable text so far: «بگو:» lines cut to their Persian; an unfinished «بگو:» line is held back until it's complete. */
export function speakable(soFar, final) {
    const nl = soFar.lastIndexOf('\n');
    const done = nl >= 0 ? soFar.slice(0, nl + 1) : '';
    const tail = nl >= 0 ? soFar.slice(nl + 1) : soFar;
    const holding = !final && /^\s*[-–•]?\s*(ب|بگ|بگو)/.test(tail);
    return spokenText(done) + (holding ? '' : spokenText(tail));
}
export function bestTarget(targets, said) {
    if (!targets?.length)
        return undefined;
    let best;
    for (const t of targets) {
        const score = repeatScore(t.fa, said);
        if (!best || score > best.score)
            best = { target: t.fa, score };
    }
    return best && best.score > 0.2 ? best : undefined;
}
// ---------- requests ----------
/** The context block below the cache breakpoints: mode, scenario, today's phrases, focus, "so far". */
export function buildContext(st, phrases, focus) {
    const sc = SCENARIOS.find((s) => s.id === st.scenarioId);
    const parts = [MODE_RULES[st.mode]];
    if (st.mode === 'roleplay' && sc)
        parts.push(`<scenario>You are ${sc.role}. My goal: ${sc.goal}</scenario>`);
    parts.push(`<phrases_of_the_day>${phrases.length ? phrases.join(' / ') : '(none today)'}</phrases_of_the_day>`);
    if (focus.length)
        parts.push(`<learner_context>This week I'm working on: ${focus.join(', ')}.</learner_context>`);
    if (st.summary)
        parts.push(`<so_far>${st.summary}</so_far>`);
    return parts.join('\n');
}
/** The turns since the summary, as alternating user/assistant messages starting with a user turn. */
export function buildMessages(st) {
    const out = [];
    for (const t of st.turns.slice(st.summarisedUpTo)) {
        if (t.pending)
            continue;
        const role = t.who === 'sara' ? 'assistant' : 'user';
        const content = t.who === 'me' ? (t.sent ?? t.text) : t.text;
        const prev = out[out.length - 1];
        if (prev?.role === role)
            prev.content += `\n${content}`;
        else
            out.push({ role, content });
    }
    if (out[0]?.role === 'assistant')
        out.unshift({ role: 'user', content: '(app: carry on the chat from the note.)' });
    return out;
}
/** Long chats: once there are more than `max` turns since the last note, fold all but the last `keep` into it. */
export const SUMMARY_MAX = 36;
export const SUMMARY_KEEP = 16;
export function summaryRange(st) {
    const live = st.turns.length - st.summarisedUpTo;
    if (live <= SUMMARY_MAX)
        return undefined;
    let end = st.turns.length - SUMMARY_KEEP;
    while (end < st.turns.length && st.turns[end].who === 'sara')
        end++; // start the kept part on the learner's side
    return [st.summarisedUpTo, end];
}
export async function summarise(st, settings) {
    const range = summaryRange(st);
    if (!range)
        return st;
    const lines = st.turns.slice(...range).map((t) => `${t.who === 'sara' ? 'Sara' : t.who === 'app' ? 'app' : 'Learner'}: ${t.who === 'me' ? t.sent ?? t.text : t.text}`);
    const r = await parse({
        route: 'extract', tool: 'sara', system: SUMMARY_SYSTEM, schema: SummaryOut, settings,
        input: `${st.summary ? `<earlier_note>${st.summary}</earlier_note>\n` : ''}<chat>\n${lines.join('\n')}\n</chat>`,
    });
    return { ...st, summary: r.data.note, summarisedUpTo: range[1], costUsd: st.costUsd + r.costUsd };
}
/** Redact a learner turn before it leaves the device; the mapping is kept so names show again. */
export function prepareMine(text, settings, redactions) {
    const r = redact(text, settings.redactNames, settings.friendName);
    const merged = [...redactions];
    for (const x of r.redactions)
        if (!merged.some((y) => y.placeholder === x.placeholder))
            merged.push(x);
    return { sent: r.text, redactions: merged };
}
export function display(text, redactions) {
    return restore(text, redactions);
}
export function capLevel(spent, cap) {
    return spent >= cap ? 'stop' : spent >= cap * 0.8 ? 'warn' : 'ok';
}
export async function capStatus(settings) {
    const spent = await toolSpendThisCycle('sara', settings.creditCycleDay);
    return { spent, cap: settings.saraCapUsd, level: capLevel(spent, settings.saraCapUsd) };
}
// ---------- sessions ----------
export async function createSara(mode, scenarioId) {
    const now = Date.now();
    const st = { mode, ...(scenarioId ? { scenarioId } : {}), turns: [], summarisedUpTo: 0, redactions: [], costUsd: 0, phase: 'chat' };
    const row = { id: ulid(), tool: 'sara', startedAt: now, status: 'captured', mode, analysis: st, updatedAt: now };
    if (scenarioId)
        row.topic = scenarioId;
    await db.sessions.add(row);
    return row;
}
export function stateOf(s) {
    return s.analysis;
}
export async function saveState(id, st) {
    await db.sessions.update(id, { analysis: st, updatedAt: Date.now(), durationSec: chatSeconds(st) });
}
export async function saraSessions() {
    return (await db.sessions.where('tool').equals('sara').toArray()).sort((a, b) => b.startedAt - a.startedAt);
}
export async function deleteSara(id) {
    await db.sessions.delete(id);
}
/** Time spent in the chat, from the first to the last turn, not counting gaps over 3 minutes. */
export function chatSeconds(st) {
    let total = 0;
    for (let i = 1; i < st.turns.length; i++)
        total += Math.min(180_000, st.turns[i].at - st.turns[i - 1].at);
    return Math.round(total / 1000);
}
export function median(xs) {
    if (!xs.length)
        return undefined;
    const s = [...xs].sort((a, b) => a - b);
    const m = Math.floor(s.length / 2);
    return s.length % 2 ? s[m] : (s[m - 1] + s[m]) / 2;
}
// ---------- recap analysis ----------
export async function analyse(st, settings) {
    const lines = st.turns
        .filter((t) => !t.pending && t.who !== 'app')
        .map((t) => `${t.who === 'sara' ? 'Sara' : `Learner (${t.via ?? 'typed'})`}: ${t.who === 'me' ? t.sent ?? t.text : t.text}`);
    const known = (await db.cards.where('source.tool').equals('sara').toArray()).slice(-60).map((c) => c.fa);
    const r = await parse({
        route: 'correct', tool: 'sara', system: ANALYSE_SYSTEM, schema: AnalysisOut, settings,
        input: `<weekly_focus>${focusFor(londonDate(), settings.weeklyFocus).join('; ')}</weekly_focus>\n<known_phrases>${known.join(' / ')}</known_phrases>\n<chat>\n${lines.join('\n')}\n</chat>`,
    });
    const keys = await existingKeys();
    const result = {
        ...r.data,
        errors: r.data.errors.map((e) => ({ ...e, severity: clampSeverity(e.severity) })),
        cards: dedupeDrafts(r.data.cards, keys, 8),
    };
    return { ...st, result, phase: 'review', costUsd: st.costUsd + r.costUsd };
}
export function computeMetrics(st) {
    const mine = st.turns.filter((t) => t.who === 'me');
    const minutes = chatSeconds(st) / 60;
    const english = mine.reduce((n, t) => n + englishWords(t.text).length, 0);
    const prompted = st.result?.errors.filter((e) => e.prompted) ?? [];
    const audio = st.turns.map((t) => t.firstAudioMs).filter((x) => x !== undefined);
    const text = st.turns.map((t) => t.firstTextMs).filter((x) => x !== undefined);
    const out = { minutes, englishPerMin: minutes > 0 ? english / minutes : 0, turns: mine.length };
    if (prompted.length)
        out.selfCorrectRate = prompted.filter((e) => e.selfCorrected).length / prompted.length;
    const a = median(audio);
    const tx = median(text);
    if (a !== undefined)
        out.latencyP50 = a;
    if (tx !== undefined)
        out.textP50 = tx;
    return out;
}
/** Save accepted cards, the errors, the metrics and the habit tick. */
export async function saveStep(sessionId, st, accepted, settings) {
    if (!st.result)
        return st;
    const now = Date.now();
    const source = { tool: 'sara', sessionId, at: now };
    const cards = accepted.map((d) => cardFromDraft(d, source, now));
    const errors = st.result.errors.map((e) => ({
        id: ulid(), at: now, source, channel: 'speech', type: e.type, wrong: e.wrong, right: e.right, context: e.context,
        explanation: e.explanation, severity: clampSeverity(e.severity), selfCorrected: e.selfCorrected, friendCorrected: e.prompted && !e.selfCorrected,
        cardId: cardForError(cards, e.wrong), correctUsesSince: 0,
    }));
    const m = computeMetrics(st);
    await db.transaction('rw', [db.cards, db.errors, db.metrics, db.sessions, db.habits], async () => {
        await db.cards.bulkPut(cards);
        await db.errors.bulkPut(errors);
        const opts = { tool: 'sara', sessionId, at: now };
        await recordMetric('sara.minutes', m.minutes, opts);
        await recordMetric('speech.englishPerMin', m.englishPerMin, { ...opts, tags: { source: 'sara' } });
        if (m.selfCorrectRate !== undefined)
            await recordMetric('sara.selfCorrectRate', m.selfCorrectRate, opts);
        if (m.latencyP50 !== undefined)
            await recordMetric('sara.latencyP50', m.latencyP50, opts);
        await setHabit(10, true, londonDate(now)); // Sara is the plan's drill block; the friend chat is 5
        await db.sessions.update(sessionId, { status: 'done', wordCount: st.turns.filter((t) => t.who === 'me').reduce((n, t) => n + t.text.split(/\s+/).length, 0) });
    });
    const lines = st.turns.filter((t) => t.who === 'me').map((t) => t.text);
    await detectAndRecord(lines, { where: 'sara', sessionId, tool: 'sara', settings }).catch(() => undefined);
    const next = { ...st, phase: 'done' };
    await saveState(sessionId, next);
    return next;
}
/** Rough cost of a chat this long, for the Settings estimate: measured from apiLog once there is history. */
export async function averageChatCost() {
    const s = (await saraSessions()).filter((x) => x.status === 'done' || stateOf(x).turns.length > 4).slice(0, 10);
    if (!s.length)
        return undefined;
    return { perChat: s.reduce((n, x) => n + stateOf(x).costUsd, 0) / s.length, chats: s.length };
}
