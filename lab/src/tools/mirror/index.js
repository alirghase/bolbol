import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useRef, useState } from 'preact/hooks';
import { db, londonDate } from '../../core/db';
import { estimateUsd } from '../../core/claude/models';
import { availableTranscribers, startRecording } from '../../core/speech';
import { settings } from '../../ui/state';
import { go } from '../../ui/router';
import { FaText } from '../../ui/FaText';
import { CardReview } from '../../ui/CardReview';
import { Mixed } from '../../ui/Mixed';
import { FREE_MAX_SEC, MODES, analyseStep, createMirror, deleteMirror, errorsPerMin, history, lastSelfTestTopic, mirrorSessions, nextRound, saveRound, saveStep, topicFor, transcribeStep, wpmOf, } from './logic';
import { PASS_MARKS, passes, phaseOn } from './passmarks';
const ACCENT = 'var(--accent, var(--lapis))';
const BREAK_SEC = 30;
export function Mirror({ sub }) {
    return sub ? _jsx(SessionView, { id: sub }) : _jsx(Home, {});
}
function mmss(sec) {
    const s = Math.max(0, Math.round(sec));
    return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}
/** A short two-note chime at the end of a round (no audio file needed). */
function chime() {
    try {
        const ctx = new AudioContext();
        [660, 880].forEach((f, i) => {
            const o = ctx.createOscillator();
            const g = ctx.createGain();
            o.frequency.value = f;
            g.gain.setValueAtTime(0.2, ctx.currentTime + i * 0.18);
            g.gain.exponentialRampToValueAtTime(0.001, ctx.currentTime + i * 0.18 + 0.4);
            o.connect(g).connect(ctx.destination);
            o.start(ctx.currentTime + i * 0.18);
            o.stop(ctx.currentTime + i * 0.18 + 0.45);
        });
        navigator.vibrate?.(200);
    }
    catch {
        // No audio: the screen still shows the round ended.
    }
}
function Home() {
    const today = londonDate();
    const [mode, setMode] = useState('432');
    const [n, setN] = useState(0);
    const [lastTest, setLastTest] = useState();
    const [past, setPast] = useState([]);
    const [hist, setHist] = useState([]);
    const [busy, setBusy] = useState(false);
    useEffect(() => {
        lastSelfTestTopic().then(setLastTest);
        mirrorSessions().then(setPast);
        history().then(setHist);
    }, []);
    const topic = topicFor(mode, today, n, lastTest);
    const phase = phaseOn(today);
    const mark = PASS_MARKS.find((m) => m.phase === phase);
    const start = async () => {
        setBusy(true);
        const s = await createMirror(mode, topic);
        go(`/tool/mirror/${s.id}`);
    };
    const stt = availableTranscribers(settings.value);
    const hasStt = stt.length > 0;
    const hasTimes = stt.some((t) => t.caps.words);
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsx("div", { class: "seg", role: "tablist", "aria-label": "Mode", children: ['432', 'free', 'benchmark', 'self-test'].map((m) => (_jsx("button", { role: "tab", "aria-selected": mode === m, onClick: () => { setMode(m); setN(0); }, children: m === 'self-test' ? 'Test' : MODES[m].name }))) }), _jsx("p", { class: "muted", style: { margin: 0 }, children: MODES[mode].blurb }), _jsxs("div", { class: "card", style: { background: 'var(--soft)', boxShadow: 'none' }, children: [_jsx("div", { class: "small muted", style: { fontWeight: 700 }, children: mode === 'free' ? 'IDEA, IF YOU WANT ONE' : 'YOUR TOPIC' }), _jsx("div", { style: { fontSize: "1.45rem", fontWeight: 700, marginBlock: "6px", lineHeight: 1.7 }, children: _jsx(FaText, { as: "div", children: topic.fa }) }), _jsx("div", { class: "muted", children: topic.en }), mode !== 'self-test' && _jsx("button", { class: "btn ghost", style: { padding: '4px 10px', marginBlockStart: 8 }, onClick: () => setN(n + 1), children: "Another topic" })] }), !hasStt && _jsxs("div", { class: "error-box", children: ["Recording works now, but measuring needs a transcriber: ", _jsx("a", { href: "#/settings/azureSpeech", children: "add your Azure Speech key" }), " (about 10 minutes, free tier)."] }), hasStt && !hasTimes && _jsxs("div", { class: "banner", children: ["Words per minute works with OpenAI, but pauses need word timings: ", _jsx("a", { href: "#/settings/azureSpeech", children: "add your Azure Speech key" }), "."] }), _jsxs("button", { class: "btn", disabled: busy, onClick: start, children: ["Start ", MODES[mode].rounds.length > 1 ? 'round 1' : 'speaking'] }), _jsxs("p", { class: "small muted", style: { margin: 0 }, children: ["Recordings stay on this phone. Speed and pauses are measured here; the transcript goes to Claude for your 3 fixes, about $", estimateUsd('correct', 9000, 2500).toFixed(2), " a session."] })] }), _jsxs("section", { class: "card stack", children: [_jsxs("h3", { style: { margin: 0 }, children: ["Phase ", phase, " pass mark"] }), _jsx("div", { class: "muted", children: mark.label }), hist.length ? (_jsx("div", { class: "stack", style: { gap: 6 }, children: hist.slice(-8).map((h) => {
                            const ok = passes(mark, { wpm: h.wpm, maxPauseSec: h.maxPauseSec ?? Infinity, ...(h.errorsPerMin !== undefined ? { errorsPerMin: h.errorsPerMin } : {}) });
                            return (_jsxs("div", { class: "row small", children: [_jsxs("span", { class: "grow", children: [new Date(h.at).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' }), " \u00B7 ", h.mode === 'self-test' ? 'Self-test' : 'Benchmark'] }), _jsxs("span", { children: [Math.round(h.wpm), " wpm", h.maxPauseSec !== undefined ? ` · ${h.maxPauseSec.toFixed(1)} s` : ''] }), _jsx("span", { style: { minInlineSize: 18, textAlign: 'end' }, children: ok ? '✓' : '·' })] }));
                        }) })) : _jsx("div", { class: "small muted", children: "Do a benchmark on Saturday to start the chart." })] }), past.length > 0 && (_jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "Past sessions" }), past.slice(0, 10).map((s) => {
                        const st = s.analysis;
                        return (_jsxs("a", { href: `#/tool/mirror/${s.id}`, class: "row", style: { textDecoration: 'none', color: 'inherit' }, children: [_jsxs("span", { class: "grow", children: [MODES[st.mode].name, " \u00B7 ", st.topic.en] }), _jsx("span", { class: "small muted", children: s.status === 'done' ? `${Math.round(wpmOf(st.rounds.at(-1)))} wpm` : 'unfinished' })] }));
                    })] }))] }));
}
function SessionView({ id }) {
    const [s, setS] = useState(undefined);
    useEffect(() => { db.sessions.get(id).then((r) => setS(r ?? null)); }, [id]);
    if (s === undefined)
        return _jsx("p", { class: "muted", children: "Loading\u2026" });
    if (s === null)
        return _jsxs("div", { class: "card", children: ["This session is gone. ", _jsx("a", { href: "#/tool/mirror", children: "Start a new one" })] });
    const st = s.analysis;
    if (st.stage === 'recording')
        return _jsx(Rounds, { s: s, onChange: setS });
    if (st.stage === 'recorded' || st.stage === 'transcribed')
        return _jsx(Processing, { s: s, onChange: setS });
    return _jsx(Results, { s: s, onChange: setS });
}
/** Wake lock where the browser has it, so the screen doesn't sleep mid-round. */
function useWakeLock(on) {
    useEffect(() => {
        if (!on || !('wakeLock' in navigator))
            return;
        let lock;
        navigator.wakeLock.request('screen').then((l) => (lock = l), () => undefined);
        return () => { lock?.release().catch(() => undefined); };
    }, [on]);
}
function Rounds({ s, onChange }) {
    const st = s.analysis;
    const i = nextRound(st);
    const round = st.rounds[i];
    const limit = round.limitSec ?? FREE_MAX_SEC;
    const rec = useRef(null);
    const t0 = useRef(0);
    const [elapsed, setElapsed] = useState(0);
    const [recording, setRecording] = useState(false);
    const [breakLeft, setBreakLeft] = useState(i > 0 ? BREAK_SEC : 0);
    const [err, setErr] = useState('');
    const [level, setLevel] = useState(0);
    useWakeLock(recording);
    useEffect(() => () => rec.current?.cancel(), []);
    useEffect(() => setBreakLeft(i > 0 ? BREAK_SEC : 0), [i]);
    useEffect(() => {
        if (breakLeft <= 0 || recording)
            return;
        // When the break runs out, the next round starts by itself (the 4-3-2 rhythm).
        const id = setTimeout(() => (breakLeft === 1 ? start() : setBreakLeft(breakLeft - 1)), 1000);
        return () => clearTimeout(id);
    }, [breakLeft, recording]);
    const stop = async (auto = false) => {
        const r = rec.current;
        rec.current = null;
        setRecording(false);
        if (!r)
            return;
        if (auto)
            chime();
        const blob = await r.stop();
        onChange(await saveRound(s, i, blob, (Date.now() - t0.current) / 1000));
    };
    useEffect(() => {
        if (!recording)
            return;
        const id = setInterval(() => {
            const e = (Date.now() - t0.current) / 1000;
            setElapsed(e);
            setLevel(rec.current?.level() ?? 0);
            if (e >= limit)
                stop(true);
        }, 200);
        return () => clearInterval(id);
    }, [recording]);
    const start = async () => {
        setErr('');
        try {
            rec.current = await startRecording();
            t0.current = Date.now();
            setElapsed(0);
            setBreakLeft(0);
            setRecording(true);
        }
        catch {
            setErr('The microphone is not available. Allow it for this site in your browser settings.');
        }
    };
    const left = limit - elapsed;
    const ios = /iPhone|iPad/.test(navigator.userAgent);
    return (_jsxs(_Fragment, { children: [st.rounds.length > 1 && (_jsx("div", { style: { display: 'flex', gap: 6 }, children: st.rounds.map((_, j) => (_jsx("div", { style: { flex: 1, blockSize: 6, borderRadius: 3, background: j < i ? ACCENT : j === i ? `color-mix(in srgb, ${ACCENT} 45%, transparent)` : 'var(--line)' } }))) })), _jsxs("section", { class: "card stack", style: { textAlign: 'center' }, children: [_jsx("div", { class: "small muted", style: { fontWeight: 700 }, children: st.rounds.length > 1 ? `ROUND ${i + 1} OF ${st.rounds.length} · ${mmss(round.limitSec)}` : MODES[st.mode].name.toUpperCase() }), _jsx(FaText, { as: "p", class: "big-fa", children: st.topic.fa }), _jsx("div", { class: "muted", children: st.topic.en }), _jsx("div", { style: { fontSize: '3.2rem', fontWeight: 800, fontVariantNumeric: 'tabular-nums', color: recording && left < 15 && round.limitSec ? 'var(--danger, var(--pomegranate))' : undefined }, children: round.limitSec ? mmss(recording ? left : limit) : mmss(elapsed) }), recording && _jsx("div", { style: { blockSize: 6, borderRadius: 3, background: 'var(--line)' }, children: _jsx("div", { style: { blockSize: 6, borderRadius: 3, background: ACCENT, inlineSize: `${Math.min(100, level * 300)}%` } }) }), !recording && breakLeft > 0 && (_jsxs("div", { class: "card", style: { background: 'var(--soft)', boxShadow: 'none' }, children: [_jsxs("div", { style: { fontWeight: 700 }, children: ["Breathe. Round ", i + 1, " in ", breakLeft, " s."] }), _jsx("div", { class: "small muted", children: "Same story, less time. If a word won't come, say it another way and keep going." })] })), err && _jsx("div", { class: "error-box", children: err }), recording
                        ? _jsx("button", { class: "btn danger", onClick: () => stop(), children: round.limitSec ? 'Stop early' : 'Done' })
                        : _jsx("button", { class: "btn", onClick: start, children: breakLeft > 0 ? 'Start now' : i > 0 ? `Start round ${i + 1}` : 'Start' }), ios && !recording && _jsx("div", { class: "small muted", children: "Keep the screen on: on iPhone, recording stops if the phone locks." })] }), i === 0 && !recording && _jsx("button", { class: "btn ghost", onClick: async () => { await deleteMirror(s); go('/tool/mirror'); }, children: "Cancel" })] }));
}
function Processing({ s, onChange }) {
    const st = s.analysis;
    const [busy, setBusy] = useState(false);
    const run = async () => {
        setBusy(true);
        let cur = s;
        if (cur.analysis.stage === 'recorded')
            cur = await transcribeStep(cur, settings.value);
        if (cur.analysis.stage === 'transcribed' && !cur.analysis.error && settings.value.keys.anthropic)
            cur = await analyseStep(cur, settings.value);
        onChange(cur);
        setBusy(false);
    };
    const started = useRef(false);
    useEffect(() => {
        if (!started.current && !st.error) {
            started.current = true;
            run();
        }
    }, []);
    const needClaude = st.stage === 'transcribed' && !settings.value.keys.anthropic;
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsx("h2", { style: { margin: 0 }, children: busy ? (st.stage === 'recorded' ? 'Listening back…' : 'Finding your 3 fixes…') : st.error ? 'Something went wrong' : needClaude ? 'Measured' : 'Ready' }), st.error && !busy && (_jsxs(_Fragment, { children: [_jsx("div", { class: "error-box", children: st.error }), _jsx("button", { class: "btn", onClick: run, children: "Try again" })] })), needClaude && !busy && (_jsxs(_Fragment, { children: [_jsx("p", { style: { margin: 0 }, children: "Your speed and pauses are below. The 3 fixes need your Anthropic key." }), _jsx("a", { class: "btn", href: "#/settings/anthropic", children: "Add your Claude key" })] }))] }), st.stage === 'transcribed' && _jsx(RoundTiles, { st: st })] }));
}
/** Speed and pauses per round, with the change from the first to the last. */
function RoundTiles({ st }) {
    const rows = [
        { label: 'Words a minute', get: (i) => wpmOf(st.rounds[i]), fmt: (v) => v.toFixed(0), higher: true },
        { label: 'Pauses a minute', get: (i) => st.rounds[i].fluency?.pausesPerMin, fmt: (v) => v.toFixed(0), higher: false },
        { label: 'Words between pauses', get: (i) => st.rounds[i].fluency?.mlr, fmt: (v) => v.toFixed(1), higher: true },
        { label: 'Longest pause', get: (i) => st.rounds[i].fluency?.maxPauseSec, fmt: (v) => `${v.toFixed(1)} s`, higher: false },
        { label: 'English words', get: (i) => st.rounds[i].fluency?.english, fmt: (v) => v.toFixed(0), higher: false },
    ];
    const n = st.rounds.length;
    return (_jsxs("section", { class: "card stack", style: { gap: 8 }, children: [_jsxs("div", { class: "row small muted", children: [_jsx("span", { class: "grow" }), st.rounds.map((r, i) => _jsxs("span", { style: { minInlineSize: 56, textAlign: 'end' }, children: [n > 1 ? `R${i + 1}` : 'You', r.overTime ? '*' : ''] }))] }), rows.filter((row) => row.get(0) !== undefined).map((row) => {
                const a = row.get(0);
                const b = row.get(n - 1);
                const better = n > 1 && (row.higher ? b > a : b < a);
                return (_jsxs("div", { class: "row", children: [_jsx("span", { class: "grow", children: row.label }), st.rounds.map((_, i) => {
                            const v = row.get(i);
                            return _jsx("span", { style: { minInlineSize: 56, textAlign: 'end', fontWeight: i === n - 1 ? 800 : 400, color: i === n - 1 && better ? 'var(--success, var(--pistachio-ink))' : undefined }, children: v === undefined ? '–' : row.fmt(v) });
                        })] }));
            }), st.rounds.some((r) => r.rough !== undefined) && _jsx("div", { class: "small muted", children: "This transcriber gave no word times, so pauses weren't measured. Azure Speech or the bridge measure them." })] }));
}
function Results({ s, onChange }) {
    const st = s.analysis;
    const r = st.result;
    const [saving, setSaving] = useState(false);
    const today = londonDate(s.startedAt);
    const mark = PASS_MARKS.find((m) => m.phase === phaseOn(today));
    const last = st.rounds.at(-1);
    const epm = errorsPerMin(st);
    const ok = passes(mark, { wpm: wpmOf(last), errorsPerMin: epm, maxPauseSec: last.fluency?.maxPauseSec ?? Infinity });
    const save = async (accepted) => {
        setSaving(true);
        onChange(await saveStep(s, accepted, settings.value));
    };
    const names = (t) => st.redactions.reduce((x, y) => x.split(y.placeholder).join(y.original), t);
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsxs("div", { class: "small muted", style: { fontWeight: 700 }, children: [MODES[st.mode].name.toUpperCase(), " \u00B7 ", st.topic.en] }), _jsxs("h2", { style: { margin: 0 }, children: [Math.round(wpmOf(last)), " words a minute"] }), (st.mode === 'benchmark' || st.mode === 'self-test') && (_jsxs("div", { class: ok ? '' : 'muted', children: [ok ? '✓ ' : '', "Phase ", mark.phase, " pass mark: ", mark.label, ok ? '' : ' (not yet)'] })), _jsx("div", { class: "muted", children: _jsx(Mixed, { text: r.praise }) })] }), _jsx(RoundTiles, { st: st }), _jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "Your 3 fixes" }), r.fixes.map((f, i) => (_jsxs("div", { class: "stack", style: { gap: 4 }, children: [_jsxs("div", { style: { fontWeight: 700 }, children: [i + 1, ". ", _jsx(Mixed, { text: f.what })] }), _jsx("div", { class: "small muted", children: _jsx(Mixed, { text: f.why }) }), f.examples.map((e) => (_jsxs("div", { class: "small", children: [_jsx(FaText, { as: "div", children: _jsx("del", { style: { color: 'var(--danger, var(--pomegranate))' }, children: names(e.said) }) }), _jsx(FaText, { as: "div", children: names(e.better) })] })))] })))] }), _jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "How a Tehrani might say it" }), _jsx(FaText, { as: "p", children: names(r.rewrite) }), _jsxs("div", { class: "small muted", children: [r.errors.length, " error", r.errors.length === 1 ? '' : 's', " noted, ", epm.toFixed(1), " a minute. They go to your error list."] })] }), st.stage === 'analysed' ? (_jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "New cards" }), _jsx(CardReview, { drafts: r.cards, onSave: save, saving: saving })] })) : (_jsxs(_Fragment, { children: [_jsx("a", { class: "btn", href: "#/tool/mirror", children: "Speak again" }), _jsx("button", { class: "btn ghost", onClick: async () => { await deleteMirror(s); go('/tool/mirror'); }, children: "Delete this session and its recordings" })] }))] }));
}
