import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useRef, useState } from 'preact/hooks';
import { FaText } from '../../ui/FaText';
import { Mixed } from '../../ui/Mixed';
import { MetricTile } from '../../ui/Spark';
import { Icon } from '../../ui/Icon';
import { metricSeries } from '../../core/db';
import { FORM_INFO, PERSON_INFO, accepts, formsOf, verbById } from '../../core/fa/verbs';
import { Queue, SESSION_MS, activeVerbs, buildErrorReplay, buildSession, makeItem, openRungs, recordAnswer, saveSession, verbReviews, } from './logic';
import { Coach } from './coach';
const PREF = 'bolbol-verb-ladder';
const loadPrefs = () => ({ cue: 'english', speech: false, sound: true, ...JSON.parse(localStorage.getItem(PREF) ?? '{}') });
const sec = (ms) => (Number.isFinite(ms) ? `${(ms / 1000).toFixed(1)} s` : '–');
// ---------- speech ----------
let faVoice = null;
function pickVoice() {
    if (faVoice !== null)
        return faVoice;
    const vs = typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices();
    if (!vs.length)
        return undefined;
    faVoice = vs.find((v) => v.lang.toLowerCase().startsWith('fa')) ?? undefined;
    return faVoice;
}
function say(text) {
    const v = pickVoice();
    if (!v)
        return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v;
    u.lang = v.lang;
    u.rate = 0.95;
    speechSynthesis.speak(u);
}
function recognitionCtor() {
    // Web Speech recognition isn't in TypeScript's DOM types yet; both names exist in browsers.
    const w = window;
    return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}
// ---------- tool ----------
export function VerbLadder({ sub }) {
    if (sub === 'coach')
        return _jsx(Coach, {});
    return _jsx(Ladder, {});
}
function Ladder() {
    const [prefs, setPrefs] = useState(loadPrefs);
    const [run, setRun] = useState(null);
    const [done, setDone] = useState(null);
    const savePrefs = (p) => { const n = { ...prefs, ...p }; setPrefs(n); localStorage.setItem(PREF, JSON.stringify(n)); };
    const start = async (mode, verbId) => {
        setDone(null);
        const ids = await buildSession(mode, verbId);
        setRun({ mode, ids });
        scrollTo(0, 0);
    };
    if (run) {
        return (_jsx(Drill, { ids: run.ids, prefs: prefs, onEnd: async (answers) => {
                const summary = await saveSession(answers);
                setRun(null);
                setDone({ summary, answers });
                scrollTo(0, 0);
            } }));
    }
    return _jsx(Home, { prefs: prefs, savePrefs: savePrefs, start: start, done: done });
}
function Home({ prefs, savePrefs, start, done }) {
    const [reviews, setReviews] = useState([]);
    const [med, setMed] = useState([]);
    const [acc, setAcc] = useState([]);
    const [errorCount, setErrorCount] = useState(0);
    const [pick, setPick] = useState(false);
    useEffect(() => {
        verbReviews().then(setReviews);
        metricSeries('verbs.medianMs').then(setMed);
        metricSeries('verbs.accuracy').then(setAcc);
        buildErrorReplay().then((r) => setErrorCount(r.ids.length));
    }, [done]);
    const overall = (rows) => rows.filter((r) => !r.tags?.form).map((r) => r.value);
    const medS = overall(med);
    const accS = overall(acc);
    const canSpeech = !!recognitionCtor();
    return (_jsxs(_Fragment, { children: [done && _jsx(SummaryCard, { summary: done.summary, answers: done.answers, reviews: reviews }), _jsxs("section", { class: "card stack", children: [_jsx("h2", { style: { margin: 0 }, children: "Say it out loud, fast" }), _jsxs("p", { class: "small", style: { margin: 0 }, children: ["Each cue asks for one form: ", _jsx("i", { children: "We went (yesterday)" }), " is ", _jsx(FaText, { children: "\u0631\u0641\u062A\u06CC\u0645" }), ". Say it aloud, tap to check, and mark yourself honestly. Answers slower than 2 seconds count as slow. A session is 5 minutes or 30 items."] }), _jsxs("button", { class: "btn", onClick: () => start('today'), children: [_jsx(Icon, { name: "play", size: 18 }), "Today's ladder"] }), _jsxs("div", { class: "grid2", children: [_jsx("button", { class: "btn ghost", onClick: () => start('mixed'), children: "Mixed" }), _jsx("button", { class: "btn ghost", onClick: () => start('contrast'), children: "Contrast" }), _jsxs("button", { class: "btn ghost", onClick: () => start('errors'), disabled: !errorCount, children: ["Error replay", errorCount ? ` (${errorCount})` : ''] }), _jsx("button", { class: "btn ghost", onClick: () => setPick(!pick), children: "One verb\u2026" })] }), pick && _jsx(VerbPicker, { reviews: reviews, start: (id) => start('ladder', id) })] }), _jsxs("a", { class: "card vl-coach", href: "#/tool/verb-ladder/coach", children: [_jsx("span", { class: "icon", children: _jsx(Icon, { name: "learn", size: 22 }) }), _jsxs("span", { children: [_jsx("span", { style: { display: 'block', fontWeight: 600 }, children: "Coach" }), _jsx("span", { class: "small muted", children: "One question at a time: fill the blank, spot the mistake, switch the person. Get the rule when you miss one." })] }), _jsx(Icon, { name: "chevron", size: 18, class: "chev" })] }), _jsxs("section", { class: "stats", children: [_jsx(MetricTile, { label: "Median answer time", value: medS.length ? medS.at(-1) / 1000 : undefined, unit: "s", before: medS.length > 1 ? medS.at(-2) / 1000 : undefined, series: medS.slice(-20).map((x) => x / 1000) }), _jsx(MetricTile, { label: "Accuracy", value: accS.length ? accS.at(-1) * 100 : undefined, unit: "%", lowerIsBetter: false, before: accS.length > 1 ? accS.at(-2) * 100 : undefined, series: accS.slice(-20).map((x) => x * 100) })] }), _jsx(ByTense, { med: med, acc: acc }), _jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "Settings" }), _jsxs("label", { class: "field", children: [_jsx("span", { children: "Cue style" }), _jsxs("select", { value: prefs.cue, onChange: (e) => savePrefs({ cue: e.currentTarget.value }), children: [_jsx("option", { value: "english", children: "English sentence" }), _jsx("option", { value: "grid", children: "Grid (person \u00B7 tense \u00B7 verb)" })] })] }), _jsxs("label", { class: "row", style: { flexWrap: 'nowrap' }, children: [_jsx("input", { type: "checkbox", checked: prefs.sound, onChange: (e) => savePrefs({ sound: e.currentTarget.checked }) }), _jsx("span", { children: "Play the answer aloud (needs a Persian voice on this device)" })] }), canSpeech && (_jsxs("label", { class: "row", style: { flexWrap: 'nowrap' }, children: [_jsx("input", { type: "checkbox", checked: prefs.speech, onChange: (e) => savePrefs({ speech: e.currentTarget.checked }) }), _jsx("span", { children: "Check my answer by speech (browser recognition; you can still override)" })] })), _jsx("p", { class: "small muted", style: { margin: 0 }, children: "The verb table was drafted by Claude and hasn't been checked by a native speaker yet. If a form looks wrong, ask your friend, and tell me so I can fix the engine." })] })] }));
}
function ByTense({ med, acc }) {
    const forms = [...new Set(acc.map((r) => r.tags?.form).filter((f) => !!f))];
    if (!forms.length)
        return null;
    const last = (rows, f) => rows.filter((r) => r.tags?.form === f);
    return (_jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "By tense" }), _jsxs("table", { class: "small", style: { inlineSize: '100%', borderCollapse: 'collapse' }, children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { style: { textAlign: 'start' }, children: "Tense" }), _jsx("th", { children: "Accuracy" }), _jsx("th", { children: "Median" }), _jsx("th", { children: "Sessions" })] }) }), _jsx("tbody", { children: forms.map((f) => {
                            const a = last(acc, f);
                            const m = last(med, f);
                            return (_jsxs("tr", { children: [_jsx("td", { children: FORM_INFO[f].label }), _jsxs("td", { style: { textAlign: 'center' }, children: [Math.round((a.at(-1)?.value ?? 0) * 100), "%"] }), _jsx("td", { style: { textAlign: 'center' }, children: sec(m.at(-1)?.value ?? NaN) }), _jsx("td", { style: { textAlign: 'center' }, children: a.length })] }, f));
                        }) })] }), _jsx("p", { class: "small muted", style: { margin: 0 }, children: "Target by the end of Phase 2: under 1 s and 90% on present, past, subjunctive and \"right now\"." })] }));
}
function activeVerbsInfo(verbs, reviews) {
    return verbs.map((verb) => {
        const r = openRungs(verb, reviews);
        return { verb, current: r.current.form, rungs: r.open.length, total: formsOf(verb).length };
    });
}
function VerbPicker({ reviews, start }) {
    return (_jsx("div", { class: "stack", style: { maxBlockSize: 360, overflowY: 'auto' }, children: activeVerbsInfo(activeVerbs(), reviews).map(({ verb, current, rungs, total }) => (_jsxs("button", { class: "card row", style: { textAlign: 'start', padding: 10, flexWrap: 'nowrap', cursor: 'pointer' }, onClick: () => start(verb.id), children: [_jsx(FaText, { class: "grow", children: verb.inf }), _jsx("span", { class: "small", children: verb.en }), _jsxs("span", { class: "pill small", children: [rungs, "/", total, " \u00B7 ", FORM_INFO[current].label] })] }, verb.id))) }));
}
function SummaryCard({ summary, answers, reviews }) {
    const verbs = [...new Set(answers.map((a) => a.id.split(':')[1]))].map((id) => verbById(id)).filter((v) => !!v);
    const unlocks = verbs.map((v) => ({ v, r: openRungs(v, reviews) })).filter(({ r }) => r.next).slice(0, 4);
    return (_jsxs("section", { class: "card stack", style: { boxShadow: '0 0 0 1.5px var(--success)' }, children: [_jsxs("h2", { style: { margin: 0 }, children: [summary.right, "/", summary.n, " right, median ", sec(summary.medianMs)] }), summary.slowOn && _jsxs("p", { style: { margin: 0 }, children: ["Slow or shaky on ", _jsx("b", { children: FORM_INFO[summary.slowOn].label.toLowerCase() }), ". Those come back sooner."] }), unlocks.map(({ v, r }) => (_jsxs("p", { class: "small", style: { margin: 0 }, children: [_jsx(FaText, { children: v.inf }), ": ", r.current.need, " to unlock ", FORM_INFO[r.next].label.toLowerCase(), "."] }, v.id)))] }));
}
// ---------- the drill ----------
function Drill({ ids, prefs, onEnd }) {
    const queue = useRef(new Queue(ids));
    const started = useRef(Date.now());
    const [current, setCurrent] = useState(() => makeItem(queue.current.next() ?? ''));
    const [shownAt, setShownAt] = useState(() => performance.now());
    const [revealMs, setRevealMs] = useState(null);
    const [heard, setHeard] = useState(null);
    const [listening, setListening] = useState(false);
    const answers = useRef([]);
    const rec = useRef(null);
    useEffect(() => () => rec.current?.stop(), []);
    const reveal = (ms = performance.now() - shownAt) => {
        if (revealMs !== null || !current)
            return;
        setRevealMs(ms);
        if (prefs.sound)
            say(current.spoken);
    };
    const listen = () => {
        const Ctor = recognitionCtor();
        if (!Ctor || !current)
            return;
        const r = new Ctor();
        r.lang = 'fa-IR';
        r.interimResults = false;
        r.maxAlternatives = 3;
        let endAt = 0;
        r.onspeechend = () => { endAt = performance.now(); };
        r.onresult = (e) => {
            const alts = Array.from(e.results[0] ?? []).map((a) => a.transcript);
            const ok = alts.some((t) => accepts(current, t));
            setHeard({ text: alts[0] ?? '', ok });
            reveal((endAt || performance.now()) - shownAt);
        };
        r.onerror = () => setListening(false);
        r.onend = () => setListening(false);
        rec.current = r;
        setListening(true);
        r.start();
    };
    const mark = async (correct) => {
        if (!current || revealMs === null)
            return;
        const a = { id: current.id, correct, ms: revealMs, at: Date.now() };
        answers.current.push(a);
        await recordAnswer(a.id, correct, a.ms, a.at);
        queue.current.answer(current.id, correct);
        const nextId = queue.current.next();
        if (!nextId || Date.now() - started.current > SESSION_MS)
            return onEnd(answers.current);
        setCurrent(makeItem(nextId));
        setRevealMs(null);
        setHeard(null);
        setShownAt(performance.now());
    };
    if (!current) {
        return (_jsxs("section", { class: "card stack", children: [_jsx("p", { style: { margin: 0 }, children: "Nothing to drill right now." }), _jsx("button", { class: "btn", onClick: () => onEnd(answers.current), children: "Back" })] }));
    }
    const p = PERSON_INFO[current.person];
    const f = FORM_INFO[current.form];
    const n = answers.current.length;
    const last = answers.current.at(-1);
    const wrongNow = heard ? !heard.ok : false;
    return (_jsxs("section", { class: "stack", style: { minBlockSize: '60vh', alignContent: 'start' }, children: [_jsxs("div", { class: "row small muted", style: { justifyContent: 'space-between' }, children: [_jsxs("span", { children: [n, " done \u00B7 ", queue.current.left, " left"] }), _jsx("span", { children: last ? (last.correct ? '✓' : '✗') + ' ' + sec(last.ms) : '' }), _jsx("button", { class: "btn ghost sm", onClick: () => onEnd(answers.current), children: "Finish" })] }), _jsxs("div", { class: "card stack", style: { textAlign: 'center', paddingBlock: 28 }, children: [prefs.cue === 'english' ? (_jsxs(_Fragment, { children: [_jsx("div", { style: { fontSize: '1.5rem', fontWeight: 650, letterSpacing: '-0.01em' }, children: current.cue }), _jsxs("div", { class: "small muted", children: [_jsx(FaText, { children: current.verb.inf }), " \u00B7 ", f.label] })] })) : (_jsxs("div", { style: { fontSize: '1.6rem', fontWeight: 650 }, children: [_jsxs(FaText, { children: [p.faSpoken, " \u00B7 ", f.fa, " \u00B7 ", current.verb.inf] }), _jsxs("div", { class: "small muted", style: { fontWeight: 400 }, children: [p.en, " \u00B7 ", f.label, " \u00B7 ", current.verb.en] })] })), revealMs !== null && (_jsxs("div", { class: "stack", style: { marginBlockStart: 12 }, children: [_jsx(FaText, { as: "div", class: "big-fa", children: current.spoken }), current.formal !== current.spoken && _jsxs("div", { class: "small muted", children: ["formal ", _jsx(FaText, { children: current.formal })] }), current.variants.length > 0 && _jsxs("div", { class: "small muted", children: ["also fine: ", _jsx(FaText, { children: current.variants.join('، ') })] }), heard && _jsxs("div", { class: "small", children: ["Heard: ", _jsx(FaText, { children: heard.text || '…' }), " ", heard.ok ? '✓' : '✗'] }), _jsxs("div", { class: "small muted", children: [sec(revealMs), revealMs > 2000 ? ' · slow' : ''] })] }))] }), revealMs === null ? (_jsxs("div", { class: "stack", children: [_jsx("button", { class: "btn", style: { minBlockSize: 60, fontSize: '1.0625rem' }, onClick: () => reveal(), children: "Show answer" }), prefs.speech && recognitionCtor() && (_jsx("button", { class: "btn ghost", onClick: listen, disabled: listening, children: listening ? 'Listening…' : _jsxs(_Fragment, { children: [_jsx(Icon, { name: "speak", size: 18 }), "Say it"] }) }))] })) : (_jsxs(_Fragment, { children: [(wrongNow || heard === null) && _jsx("p", { class: "small", style: { margin: 0 }, children: _jsx(Mixed, { text: f.rule }) }), _jsxs("div", { class: "row", style: { flexWrap: 'nowrap' }, children: [_jsx("button", { class: "btn danger grow", onClick: () => mark(false), children: "Missed it" }), _jsxs("button", { class: "btn success grow", onClick: () => mark(true), children: [_jsx(Icon, { name: "check", size: 18 }), "Got it"] })] }), heard && _jsxs("p", { class: "small muted", style: { margin: 0 }, children: ["Speech check says ", heard.ok ? 'right' : 'not quite', "; tap whichever is true."] })] })), Date.now() - started.current > SESSION_MS * 0.9 && _jsx("p", { class: "small muted", children: "Nearly 5 minutes: this is the last one or two." })] }));
}
