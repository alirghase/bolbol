import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useRef, useState } from 'preact/hooks';
import { db, metricSeries } from '../../core/db';
import { audioDuration } from '../../core/speech';
import { restore } from '../../core/privacy/redact';
import { errorFamily } from '../../core/fa';
import { settings, updateSettings } from '../../ui/state';
import { go } from '../../ui/router';
import { KeyGate } from '../../ui/KeyGate';
import { Recorder } from '../../ui/Recorder';
import { CardReview } from '../../ui/CardReview';
import { MetricTile } from '../../ui/Spark';
import { Icon } from '../../ui/Icon';
import { analyseStep, average, chatSpeakers, cleanupStep, createSession, createTextSession, debriefSessions, deleteSession, parseChat, pickSpeaker, saveStep, setTurns, transcribeStep, } from './logic';
const mmss = (sec) => (sec === undefined ? '' : `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`);
export function Debrief({ sub }) {
    return (_jsx(KeyGate, { need: ['anthropic'], why: "Claude finds your mistakes, gives you the Persian for the bits you said in English, and makes cards.", children: sub ? _jsx(SessionView, { id: sub }) : _jsx(Home, {}) }));
}
// ---------------- home ----------------
function Consent({ onDone }) {
    const who = settings.value.friendName || 'my friend';
    return (_jsxs("div", { class: "stack", style: { background: 'var(--soft)', borderRadius: 12, padding: 12 }, children: [_jsxs("p", { class: "small", style: { margin: 0 }, children: ["To include ", who, "'s messages, ask once. Read this to them, or send it:"] }), _jsx("blockquote", { class: "small", style: { margin: 0 }, children: "I'd like to paste some of our chats into my study app to find my mistakes. Your name is removed, and the text goes to Claude (an AI) only to check my Persian. Nothing is kept anywhere else, and I'll delete any chat you ask me to." }), _jsx("button", { class: "btn ghost", onClick: async () => { await updateSettings({ consents: [...settings.value.consents, { who, at: Date.now() }] }); onDone(); }, children: who === 'my friend' ? 'My friend agreed' : `${who} agreed` })] }));
}
function Home() {
    const [sessions, setSessions] = useState([]);
    const [series, setSeries] = useState({ chat: [], speech: [] });
    const [mode, setMode] = useState('chat');
    useEffect(() => {
        debriefSessions().then(setSessions);
        Promise.all([metricSeries('chat.errorsPer100'), metricSeries('speech.errorsPer100')]).then(([c, sp]) => setSeries({ chat: c.map((m) => m.value), speech: sp.map((m) => m.value) }));
    }, []);
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsxs("div", { class: "seg", role: "tablist", children: [_jsx("button", { role: "tab", "aria-selected": mode === 'chat', onClick: () => setMode('chat'), children: "A text chat" }), _jsx("button", { role: "tab", "aria-selected": mode === 'retell', onClick: () => setMode('retell'), children: "After a call" })] }), mode === 'chat' ? _jsx(ChatInput, {}) : _jsx(RetellInput, {})] }), (series.chat.length > 0 || series.speech.length > 0) && (_jsxs("div", { class: "stats", children: [_jsx(MetricTile, { label: "Chat errors per 100 words", value: series.chat.at(-1), before: series.chat.at(-2), series: series.chat }), _jsx(MetricTile, { label: "Spoken errors per 100 words", value: series.speech.at(-1), before: series.speech.at(-2), series: series.speech })] })), sessions.length > 0 && (_jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "Past debriefs" }), sessions.map((s) => {
                        const st = s.analysis;
                        const icon = st.kind === 'chat' ? 'debrief' : 'speak';
                        return (_jsxs("a", { href: `#/tool/debrief/${s.id}`, class: "row", style: { textDecoration: 'none', color: 'inherit', borderBlockStart: '1px solid var(--hairline)', paddingBlockStart: 12, flexWrap: 'nowrap' }, children: [_jsx("span", { class: "faint", style: { display: 'grid' }, children: _jsx(Icon, { name: icon, size: 20 }) }), _jsx("span", { class: "grow", children: new Date(s.startedAt).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }) }), st.metrics ? _jsxs("span", { class: "small", children: [st.metrics.errorsPer100.toFixed(1), " errors/100"] }) : _jsx("span", { class: "pill next", children: st.error ? 'Needs a retry' : 'In progress' })] }, s.id));
                    })] }))] }));
}
function ChatInput() {
    const [text, setText] = useState('');
    const [me, setMe] = useState('');
    const [withFriend, setWithFriend] = useState(settings.value.consents.length > 0);
    const [asked, setAsked] = useState(settings.value.consents.length > 0);
    const [busy, setBusy] = useState(false);
    const lines = parseChat(text);
    const people = chatSpeakers(lines);
    const meName = me || (people.length === 1 ? people[0] : '');
    const mine = lines.filter((l) => l.who === meName).length;
    const start = async () => {
        setBusy(true);
        const s = await createTextSession(settings.value, { kind: 'chat', lines, me: meName, consent: withFriend && asked });
        go(`/tool/debrief/${s.id}`);
    };
    return (_jsxs(_Fragment, { children: [_jsxs("p", { class: "small", style: { margin: 0 }, children: ["Paste a stretch of your chat with your friend. In WhatsApp: hold a message, tap ", _jsx("i", { children: "Copy" }), ", or ", _jsx("i", { children: "Export chat" }), " without media. Lines like ", _jsx("code", { children: "Ali: \u0633\u0644\u0627\u0645" }), " work too."] }), _jsx("textarea", { dir: "auto", placeholder: "Ali: \u0633\u0644\u0627\u0645\u060C \u062E\u0648\u0628\u06CC\u061F\nMe: \u0645\u0631\u0633\u06CC\u060C \u062E\u0648\u0628\u0645. \u062F\u06CC\u0631\u0648\u0632 \u0631\u0641\u062A\u0645...", value: text, onInput: (e) => setText(e.currentTarget.value) }), people.length > 1 && (_jsxs("label", { class: "row", style: { flexWrap: 'nowrap' }, children: [_jsx("span", { class: "grow small", children: "Which one is you?" }), _jsxs("select", { style: { inlineSize: 'auto' }, value: meName, onChange: (e) => setMe(e.currentTarget.value), children: [_jsx("option", { value: "", children: "Pick\u2026" }), people.map((p) => _jsx("option", { value: p, children: p }, p))] })] })), _jsxs("label", { class: "row small", style: { flexWrap: 'nowrap' }, children: [_jsx("input", { type: "checkbox", checked: withFriend, onChange: (e) => setWithFriend(e.currentTarget.checked) }), _jsx("span", { children: "Include my friend's messages (for context and their best phrases)" })] }), withFriend && !asked && _jsx(Consent, { onDone: () => setAsked(true) }), !withFriend && _jsx("p", { class: "small muted", style: { margin: 0 }, children: "Only your own messages will be sent." }), _jsx("button", { class: "btn", disabled: busy || !mine, onClick: start, children: busy ? 'Saving…' : mine ? `Debrief ${mine} message${mine === 1 ? '' : 's'} of mine` : lines.length ? 'Pick which one is you' : 'Paste a chat first' })] }));
}
function RetellInput() {
    const [text, setText] = useState('');
    const [busy, setBusy] = useState(false);
    const fromAudio = async (audio) => {
        setBusy(true);
        const s = await createSession(audio, { consent: false, marks: [], durationSec: await audioDuration(audio), kind: 'retell' });
        go(`/tool/debrief/${s.id}`);
    };
    const fromText = async () => {
        setBusy(true);
        const s = await createTextSession(settings.value, { kind: 'retell', text });
        go(`/tool/debrief/${s.id}`);
    };
    return (_jsxs(_Fragment, { children: [_jsxs("p", { class: "small", style: { margin: 0 }, children: ["Right after the call, tell it back in Persian in a minute or two: what you talked about, and what you wanted to say but couldn't. Use English for the gaps, e.g. ", _jsx("i", { children: "I wanted to say \"I've been meaning to call you\"" }), ". You get the Persian for each gap, and fixes, as cards. Only your own voice is recorded, and it stays on this phone."] }), _jsx(Recorder, { onAudio: fromAudio, uploadLabel: "Upload a voice note" }), _jsxs("details", { children: [_jsx("summary", { class: "small", children: "Or type it" }), _jsxs("div", { class: "stack", style: { marginBlockStart: 8 }, children: [_jsx("textarea", { dir: "auto", placeholder: "\u0627\u0645\u0631\u0648\u0632 \u0628\u0627 \u2026 \u062D\u0631\u0641 \u0632\u062F\u06CC\u0645 \u062F\u0631\u0628\u0627\u0631\u0647\u200C\u06CC \u2026 I wanted to say \u2026", value: text, onInput: (e) => setText(e.currentTarget.value) }), _jsx("button", { class: "btn", disabled: busy || text.trim().length < 10, onClick: fromText, children: "Debrief this" })] })] }), busy && _jsx("div", { class: "banner", children: "Saving\u2026" })] }));
}
// ---------------- one session ----------------
const STEPS = [
    [['captured'], 'Transcribing'],
    [['transcribed', 'pick-speaker'], 'Checking speakers'],
    [['cleaned'], 'Analysing'],
];
function SessionView({ id }) {
    const [s, setS] = useState(undefined);
    const [tr, setTr] = useState();
    const [running, setRunning] = useState(false);
    const [tab, setTab] = useState('debrief');
    const [all, setAll] = useState([]);
    const audioEl = useRef(null);
    const [audioUrl, setAudioUrl] = useState('');
    useEffect(() => {
        db.sessions.get(id).then((x) => setS(x ?? null));
        db.audio.get(id).then((a) => a && setAudioUrl(URL.createObjectURL(a.blob)));
        debriefSessions().then(setAll);
    }, [id]);
    useEffect(() => { if (s?.transcriptId)
        db.transcripts.get(s.transcriptId).then(setTr); }, [s?.transcriptId]);
    useEffect(() => () => { if (audioUrl)
        URL.revokeObjectURL(audioUrl); }, [audioUrl]);
    const st = s?.analysis;
    /** Run the next steps until one needs the learner or fails. Each step is saved, so this resumes. */
    const advance = async (from) => {
        setRunning(true);
        let cur = from;
        for (let guard = 0; guard < 4; guard++) {
            const stage = cur.analysis.stage;
            let next = cur;
            if (stage === 'captured')
                next = await transcribeStep(cur, settings.value);
            else if (stage === 'transcribed')
                next = await cleanupStep(cur, settings.value);
            else if (stage === 'cleaned' && !cur.analysis.inferredSpeakers)
                next = await analyseStep(cur, settings.value);
            else
                break;
            setS(next);
            if (next.analysis.error || next.analysis.stage === stage)
                break;
            cur = next;
        }
        setRunning(false);
    };
    useEffect(() => {
        if (s && st && !running && !st.error && (['captured', 'transcribed'].includes(st.stage) || (st.stage === 'cleaned' && !st.inferredSpeakers)))
            void advance(s);
        // eslint-disable-next-line react-hooks/exhaustive-deps
    }, [s?.id]);
    if (s === undefined)
        return _jsx("p", { class: "muted", children: "Loading\u2026" });
    if (s === null || !st)
        return _jsxs("div", { class: "card", children: ["This session isn't on this device. ", _jsx("a", { href: "#/tool/debrief", children: "Back" })] });
    const play = (at) => {
        if (at === undefined || !audioEl.current)
            return;
        audioEl.current.currentTime = Math.max(0, at - 2);
        void audioEl.current.play();
    };
    const show = (t) => restore(t, tr?.redactions ?? st.redactions ?? []);
    // Text debriefs skip transcription and the speaker check.
    const steps = st.kind === 'chat' || (st.kind === 'retell' && !s.transcriptId && st.stage !== 'captured') ? STEPS.slice(2) : STEPS;
    const stepIndex = steps.findIndex(([stages]) => stages.includes(st.stage));
    return (_jsxs(_Fragment, { children: [_jsx("a", { href: "#/tool/debrief", class: "small", children: "\u2190 All sessions" }), audioUrl && _jsx("audio", { ref: audioEl, controls: true, src: audioUrl, style: { inlineSize: '100%' } }), stepIndex >= 0 && (_jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "Working on it" }), steps.map(([, label], i) => (_jsxs("div", { class: "row", children: [_jsx("span", { children: i < stepIndex ? '✓' : i === stepIndex ? (running ? '…' : '•') : '○' }), _jsx("span", { class: i > stepIndex ? 'muted' : '', children: label })] }))), _jsx("p", { class: "small muted", style: { margin: 0 }, children: "You can leave this screen; it carries on from the last finished step next time." }), st.error && (_jsxs(_Fragment, { children: [_jsx("div", { class: "error-box", children: st.error }), _jsx("button", { class: "btn", disabled: running, onClick: () => advance(s), children: "Try again" })] }))] })), st.stage === 'pick-speaker' && tr && _jsx(PickSpeaker, { tr: tr, show: show, onPick: async (label) => { const n = await pickSpeaker(s, label); setS(n); void advance(n); } }), st.stage === 'cleaned' && st.inferredSpeakers && st.turns && (_jsx(SpeakerCheck, { turns: st.turns, show: show, onDone: async (turns) => {
                    let n = await setTurns(s, turns);
                    n = { ...n, analysis: { ...n.analysis, inferredSpeakers: false } };
                    await db.sessions.put(n);
                    setS(n);
                    void advance(n);
                } })), (st.stage === 'analysed' || st.stage === 'done') && st.result && st.metrics && (_jsxs(_Fragment, { children: [_jsxs("div", { class: "row", children: [_jsx("button", { class: `btn ${tab === 'debrief' ? '' : 'ghost'}`, onClick: () => setTab('debrief'), children: "Debrief" }), _jsx("button", { class: `btn ${tab === 'transcript' ? '' : 'ghost'}`, onClick: () => setTab('transcript'), children: "Transcript" })] }), tab === 'transcript' ? _jsx(TranscriptView, { turns: st.turns ?? [], result: st.result, show: show, play: play }) : (_jsx(Results, { s: s, st: st, all: all, show: show, play: play, onSaved: setS }))] })), _jsx("button", { class: "btn ghost small", onClick: async () => { if (confirm('Delete this recording, its transcript and its numbers from this device?')) {
                    await deleteSession(s.id);
                    go('/tool/debrief');
                } }, children: "Delete this session" })] }));
}
function PickSpeaker({ tr, show, onPick }) {
    const labels = [...new Set(tr.segments.map((x) => x.speaker))].filter((l) => l !== '?');
    return (_jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "Which voice is you?" }), _jsx("p", { class: "small muted", style: { margin: 0 }, children: "Only your lines will be sent for analysis." }), labels.map((l) => (_jsxs("div", { class: "stack", style: { borderBlockStart: '1px solid var(--line)', paddingBlockStart: 8 }, children: [tr.segments.filter((x) => x.speaker === l).slice(0, 3).map((x) => _jsx("div", { class: "fa small", dir: "rtl", lang: "fa", children: show(x.text) })), _jsx("button", { class: "btn ghost", onClick: () => onPick(l), children: "This is me" })] })))] }));
}
function SpeakerCheck({ turns, show, onDone }) {
    const [ts, setTs] = useState(turns);
    const flip = (i) => setTs(ts.map((t, j) => (j === i ? { ...t, speaker: t.speaker === 'learner' ? 'partner' : 'learner' } : t)));
    return (_jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "Check who said what" }), _jsx("p", { class: "small muted", style: { margin: 0 }, children: "The speech service couldn't tell the voices apart, so Claude guessed. Tap a line to switch it." }), _jsx("button", { class: "btn ghost", onClick: () => setTs(ts.map((t) => ({ ...t, speaker: t.speaker === 'learner' ? 'partner' : 'learner' }))), children: "Swap everyone" }), ts.map((t, i) => (_jsxs("button", { onClick: () => flip(i), style: { textAlign: 'start', border: 0, borderRadius: 12, padding: 8, background: t.speaker === 'learner' ? 'var(--lapis-soft)' : 'var(--soft)' }, children: [_jsx("span", { class: "small", style: { fontWeight: 800 }, children: t.speaker === 'learner' ? 'Me' : 'Friend' }), _jsx("div", { class: "fa", dir: "rtl", lang: "fa", children: show(t.clean) })] }))), _jsx("button", { class: "btn", onClick: () => onDone(ts), children: "Looks right, analyse" })] }));
}
function Results({ s, st, all, show, play, onSaved }) {
    const r = st.result;
    const m = st.metrics;
    // Compare like with like: chats with chats, spoken with spoken.
    const written = !s.transcriptId;
    const same = all.filter((x) => !x.transcriptId === written && (x.analysis.kind ?? 'audio') === (st.kind ?? 'audio'));
    const [saving, setSaving] = useState(false);
    const counted = r.errors.filter((e) => !e.selfCorrected);
    const self = r.errors.filter((e) => e.selfCorrected);
    const groups = new Map();
    for (const e of counted)
        groups.set(e.type, [...(groups.get(e.type) ?? []), e]);
    return (_jsxs(_Fragment, { children: [_jsx("div", { class: "stats", children: written ? (_jsxs(_Fragment, { children: [_jsx(MetricTile, { label: "Errors per 100 words", value: m.errorsPer100, before: average(same, 'errorsPer100', s.id) }), _jsx(MetricTile, { label: "English per 100 words", value: m.learnerWords ? (m.english / m.learnerWords) * 100 : 0 })] })) : (_jsxs(_Fragment, { children: [_jsx(MetricTile, { label: "Errors per 100 words", value: m.errorsPer100, before: average(same, 'errorsPer100', s.id) }), _jsx(MetricTile, { label: "English words a minute", value: m.englishPerMin, before: average(same, 'englishPerMin', s.id) }), st.kind !== 'retell' && _jsx(MetricTile, { label: "Your share of talk", value: m.talkShare * 100, unit: "%", before: (() => { const a = average(same, 'talkShare', s.id); return a === undefined ? undefined : a * 100; })(), lowerIsBetter: false }), _jsx(MetricTile, { label: "Minutes you spoke", value: m.minutesSpoken, lowerIsBetter: false })] })) }), _jsxs("section", { class: "card stack", style: { borderColor: 'var(--pistachio)' }, children: [_jsx("h2", { children: "Well done" }), _jsx("p", { style: { margin: 0 }, children: show(r.praise) })] }), _jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "Top fixes for this week" }), r.topFixes.map((f, i) => (_jsxs("div", { children: [_jsxs("b", { children: [i + 1, ". ", f.pattern] }), f.examples.map((x) => _jsx("div", { class: "fa small", dir: "auto", children: show(x) }))] })))] }), counted.length > 0 && (_jsxs("section", { class: "card stack", children: [_jsxs("h2", { children: ["Errors (", counted.length, ")"] }), [...groups].map(([type, es]) => (_jsxs("div", { class: "stack", style: { gap: 6 }, children: [_jsxs("span", { class: "pill planned", children: [errorFamily(es[0].type), " \u00B7 ", type] }), es.map((e) => (_jsxs("button", { onClick: () => play(e.at), style: { textAlign: 'start', border: 0, background: 'var(--soft)', borderRadius: 12, padding: 10 }, children: [_jsxs("div", { class: "fa", dir: "rtl", lang: "fa", children: [_jsx("del", { style: { color: 'var(--pomegranate)' }, children: show(e.wrong) }), " \u2190 ", _jsx("b", { style: { color: 'var(--pistachio-ink)' }, children: show(e.right) })] }), _jsxs("div", { class: "small", children: [e.explanation, e.partnerCorrected ? ' · your friend corrected this' : '', e.at ? ` · ▶ ${mmss(e.at)}` : ''] })] })))] })))] })), self.length > 0 && (_jsxs("section", { class: "card stack", style: { background: 'var(--pistachio-soft)' }, children: [_jsx("h2", { children: "You caught these yourself" }), self.map((e) => _jsxs("div", { class: "fa small", dir: "rtl", lang: "fa", children: [show(e.wrong), " \u2190 ", show(e.right)] })), _jsx("p", { class: "small muted", style: { margin: 0 }, children: "Not counted as errors: noticing is the skill." })] })), r.englishFallbacks.length > 0 && (_jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "Where you used English" }), r.englishFallbacks.map((f) => (_jsxs("div", { class: "row", children: [_jsx("i", { class: "grow", children: f.en }), _jsx("span", { class: "fa", dir: "rtl", lang: "fa", children: show(f.fa) })] })))] })), r.partnerPhrases.length > 0 && (_jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "Phrases worth stealing from your friend" }), r.partnerPhrases.map((p) => _jsxs("div", { class: "row", children: [_jsx("span", { class: "fa grow", dir: "rtl", lang: "fa", children: show(p.fa) }), _jsx("span", { class: "small muted", children: p.en })] }))] })), r.markedMoments.length > 0 && (_jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "Your marked moments" }), r.markedMoments.map((p) => _jsxs("div", { children: [_jsxs("span", { class: "small muted", children: [mmss(p.at), " "] }), _jsx("span", { class: "fa", dir: "rtl", lang: "fa", children: show(p.suggestion) }), " ", _jsxs("span", { class: "small", children: ["(", p.en, ")"] })] }))] })), _jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "New cards" }), st.stage === 'done' ? _jsx("p", { class: "small", style: { margin: 0 }, children: "Done. Your accepted cards are saved for review, the errors are in your log, and today's Converse habit is ticked." }) : (_jsx(CardReview, { drafts: r.cards, saving: saving, onSave: async (acc) => { setSaving(true); onSaved(await saveStep(s, acc, settings.value)); setSaving(false); } })), _jsxs("p", { class: "small muted", style: { margin: 0 }, children: ["This debrief cost about $", st.costUsd.toFixed(2), " of your API credit."] })] })] }));
}
function TranscriptView({ turns, result, show, play }) {
    const wrongs = (result?.errors ?? []).map((e) => e.wrong).filter(Boolean);
    const mark = (text) => {
        let parts = [text];
        for (const w of wrongs) {
            parts = parts.flatMap((p) => typeof p !== 'string' ? [p] : p.split(w).flatMap((x, i) => (i ? [_jsx("u", { style: { textDecorationColor: 'var(--pomegranate)', textDecorationThickness: 2 }, children: w }), x] : [x])));
        }
        return parts;
    };
    return (_jsx("section", { class: "card stack", children: turns.map((t) => (_jsxs("button", { onClick: () => play(t.start), style: { textAlign: 'start', border: 0, borderRadius: 12, padding: 8, background: t.speaker === 'learner' ? 'var(--lapis-soft)' : 'var(--soft)' }, children: [_jsxs("span", { class: "small", style: { fontWeight: 800 }, children: [t.speaker === 'learner' ? 'Me' : 'Friend', " ", mmss(t.start)] }), _jsx("div", { class: "fa", dir: "rtl", lang: "fa", children: t.speaker === 'learner' ? mark(show(t.clean)) : show(t.clean) })] }))) }));
}
