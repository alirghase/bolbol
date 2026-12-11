import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useRef, useState } from 'preact/hooks';
import { ClaudeError } from '../../core/claude/client';
import { canRecognise, listen } from '../../core/speech/browser-stt';
import { normalise } from '../../core/fa';
import { verbById } from '../../core/fa/verbs';
import { settings } from '../../ui/state';
import { FaText } from '../../ui/FaText';
import { Icon } from '../../ui/Icon';
import { KeyGate } from '../../ui/KeyGate';
import { Mixed } from '../../ui/Mixed';
import { MetricTile } from '../../ui/Spark';
import { canHear, hear } from '../../ui/speak';
import { CORE_VERBS, PATTERNS, PATTERN_INFO } from './coach-prompts';
import { SUMMARY_EVERY, buildInput, coachTurn, coachWeek, earlierMisses, finishSession, focusLabel, isRight, localCheck, prepare, recordResult, settle, startSession, starter, streaks, } from './coach-logic';
import './coach.css';
const PREF = 'bolbol-verb-coach';
const loadPrefs = () => ({ tr: true, sound: true, ...JSON.parse(localStorage.getItem(PREF) ?? '{}') });
const KIND_LABEL = {
    conjugate: 'Conjugate', fill: 'Fill the blank', 'en-fa': 'English → Persian', 'fa-en': 'Persian → English',
    spot: 'Spot the mistake', switch: 'Switch the person', transform: 'Change it',
};
export function Coach() {
    const [prefs, setPrefs] = useState(loadPrefs);
    const [focus, setFocus] = useState(null);
    const [done, setDone] = useState(null);
    const savePrefs = (p) => { const n = { ...prefs, ...p }; setPrefs(n); localStorage.setItem(PREF, JSON.stringify(n)); };
    return (_jsx(KeyGate, { need: ['anthropic'], why: "The coach is Claude, asking and checking one verb question at a time.", children: focus
            ? _jsx(Session, { focus: focus, prefs: prefs, savePrefs: savePrefs, onEnd: (d) => { setFocus(null); setDone(d); scrollTo(0, 0); } })
            : _jsx(CoachHome, { start: (f) => { setDone(null); setFocus(f); scrollTo(0, 0); }, done: done, prefs: prefs, savePrefs: savePrefs }) }));
}
// ---------- start ----------
function CoachHome({ start, done, prefs, savePrefs }) {
    const [week, setWeek] = useState();
    useEffect(() => { coachWeek().then(setWeek); }, [done]);
    return (_jsxs(_Fragment, { children: [done && done.n > 0 && (_jsxs("section", { class: "card stack coach-done", children: [_jsx("div", { class: "overline", children: "Session done" }), _jsxs("h2", { style: { margin: 0 }, children: [done.right, " of ", done.n, " right"] }), done.review.length > 0
                        ? _jsxs("p", { class: "small", style: { margin: 0 }, children: ["These come back sooner in the Ladder and Error replay: ", _jsx(Mixed, { text: done.review.join('، ') })] })
                        : _jsx("p", { class: "small", style: { margin: 0 }, children: "Nothing missed. \u0622\u0641\u0631\u06CC\u0646!" })] })), _jsxs("section", { class: "card stack", children: [_jsx(FaText, { as: "div", class: "coach-hi", children: "\u0633\u0644\u0627\u0645! \u0628\u0631\u06CC\u0645 \u0641\u0639\u0644 \u062A\u0645\u0631\u06CC\u0646 \u06A9\u0646\u06CC\u0645\u061F" }), _jsx("p", { class: "small muted", style: { margin: 0 }, children: "One question at a time. Answer in Persian or Finglish, typed or said. When you miss one, you get the rule and the parts:" }), _jsx(FaText, { as: "div", class: "coach-eg", children: "\u0628 + \u0631\u0633 + \u06CC\u0645 = \u0628\u0631\u0633\u06CC\u0645" }), _jsxs("button", { class: "btn", onClick: () => start({ kind: 'mixed' }), children: [_jsx(Icon, { name: "play", size: 18 }), "Quick mixed drill"] })] }), _jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "Or one verb" }), _jsx("div", { class: "coach-grid", children: CORE_VERBS.map((id) => {
                            const v = verbById(id);
                            return (_jsxs("button", { class: "coach-pick", onClick: () => start({ kind: 'verb', verb: id }), children: [_jsx(FaText, { class: "coach-pick-fa", children: v.inf }), _jsx("span", { class: "small muted", children: v.en })] }, id));
                        }) })] }), _jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "Or one pattern" }), _jsx("div", { class: "coach-grid", children: PATTERNS.map((p) => (_jsxs("button", { class: "coach-pick", onClick: () => start({ kind: 'pattern', pattern: p }), children: [_jsx("span", { style: { fontWeight: 600 }, children: PATTERN_INFO[p].label }), _jsx(FaText, { class: "coach-pick-ex", children: PATTERN_INFO[p].fa })] }, p))) })] }), _jsxs("section", { class: "stats", children: [_jsx(MetricTile, { label: "Answered this week", value: week?.answers || undefined, empty: "Do a drill to start counting" }), _jsx(MetricTile, { label: "Right this week", value: week?.accuracy !== undefined ? Math.round(week.accuracy * 100) : undefined, unit: "%", lowerIsBetter: false, empty: "Shows after your first answers" })] }), _jsxs("section", { class: "card stack", children: [_jsxs("label", { class: "row", style: { flexWrap: 'nowrap' }, children: [_jsx("input", { type: "checkbox", checked: prefs.tr, onChange: (e) => savePrefs({ tr: e.currentTarget.checked }) }), _jsx("span", { children: "Show Finglish under the Persian" })] }), _jsxs("label", { class: "row", style: { flexWrap: 'nowrap' }, children: [_jsx("input", { type: "checkbox", checked: prefs.sound, onChange: (e) => savePrefs({ sound: e.currentTarget.checked }) }), _jsx("span", { children: "Read the right answer aloud (needs a Persian voice on this device)" })] }), _jsx("p", { class: "small muted", style: { margin: 0 }, children: "Runs on Claude Haiku for speed: about $0.002 a question, so 100 questions is roughly 20p of your API credit. Missed forms go to your error log and come back in the Ladder." })] })] }));
}
function Session({ focus, prefs, savePrefs, onEnd }) {
    const [asked, setAsked] = useState();
    const [results, setResults] = useState([]);
    const [feedback, setFeedback] = useState(null);
    const [summary, setSummary] = useState(null);
    const [pending, setPending] = useState(null);
    const [err, setErr] = useState(null);
    const [draft, setDraft] = useState('');
    const [mic, setMicState] = useState(null);
    const micRef = useRef(null);
    const setMic = (l) => { micRef.current = l; setMicState(l); };
    const sessionId = useRef(undefined);
    const earlier = useRef([]);
    const resultsRef = useRef([]);
    const inputRef = useRef(null);
    const ended = useRef(false);
    const refocus = () => setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 30);
    /** Ask Claude for the next turn: feedback on `p` (if any) and the next question. */
    const ask = async (prev, p) => {
        setErr(null);
        setPending(p);
        const input = buildInput({ focus, results: resultsRef.current, earlier: earlier.current, asked: prev, answer: p?.answer, via: p?.via, check: p?.check });
        try {
            const { turn: raw } = await coachTurn(settings.value, input);
            const turn = settle(raw, p?.check);
            if (prev && p) {
                const fb = turn.feedback;
                const verdict = fb?.verdict ?? (p.check === 'matched' ? 'correct' : 'wrong');
                const r = { q: prev.q, cell: prev.cell, answer: p.answer, via: p.via, verdict, ms: performance.now() - prev.shownAt, at: Date.now() };
                const next = [...resultsRef.current, r];
                resultsRef.current = next;
                setResults(next);
                await recordResult(await sessionId.current, next, r, fb);
                setFeedback(fb ? { fb, answer: p.answer, via: p.via } : null);
                if (fb && prefs.sound && !isRight(fb.verdict))
                    hear(fb.right.fa);
            }
            setSummary(turn.summary);
            setAsked(prepare(turn.question));
            setDraft('');
            setPending(null);
            refocus();
        }
        catch (e) {
            const msg = e instanceof ClaudeError ? e.message : 'Something went wrong. Try again.';
            setErr({ msg, retry: () => ask(prev, p) });
        }
    };
    useEffect(() => {
        sessionId.current = startSession(focus);
        earlierMisses().then((m) => { earlier.current = m; });
        const first = starter(focus);
        if (first) {
            setAsked(prepare(first));
            refocus();
        }
        else
            ask(undefined, null);
        return () => { micRef.current?.cancel(); if (!ended.current)
            sessionId.current?.then((id) => finishSession(id, resultsRef.current)); };
        // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per session
    }, []);
    const submit = (text, via) => {
        if (!asked || pending)
            return;
        const answer = via === 'gave-up' ? '' : normalise(text.trim());
        if (via !== 'gave-up' && !answer)
            return;
        const check = via === 'gave-up' ? 'gave up' : localCheck(asked, answer);
        if (check === 'matched' && prefs.sound)
            hear(asked.q.answers[0]?.fa ?? answer);
        void ask(asked, { answer, via, check });
    };
    const talk = async () => {
        if (mic) {
            mic.stop();
            return;
        }
        const l = listen((t) => setDraft(t));
        setMic(l);
        try {
            const said = await l.done;
            setMic(null);
            if (said)
                submit(said, 'spoken');
        }
        catch (e) {
            setMic(null);
            setErr({ msg: e instanceof Error ? e.message : String(e), retry: () => { setErr(null); refocus(); } });
        }
    };
    const end = async () => {
        ended.current = true;
        mic?.cancel();
        onEnd(await finishSession(await sessionId.current, resultsRef.current));
    };
    const n = results.length;
    const right = results.filter((r) => isRight(r.verdict)).length;
    const s = streaks(results);
    const q = asked?.q;
    return (_jsxs("section", { class: "coach", children: [_jsxs("div", { class: "row coach-top", children: [_jsxs("button", { class: "btn ghost sm", onClick: end, children: [_jsx(Icon, { name: "close", size: 16 }), "End"] }), _jsxs("span", { class: "small muted grow", style: { textAlign: 'center' }, children: [focusLabel(focus), " \u00B7 ", n ? `${right}/${n} right` : 'first question', s.right >= 2 ? ` · ${s.right} in a row` : ''] }), _jsx("button", { class: "btn ghost sm", "aria-pressed": prefs.tr, onClick: () => savePrefs({ tr: !prefs.tr }), title: "Show Finglish", children: "Finglish" })] }), pending && pending.check === 'matched' && (_jsxs("div", { class: "coach-quick ok", children: [_jsx(Icon, { name: "check", size: 18 }), "Right! ", _jsx(FaText, { children: pending.answer })] })), !pending && feedback && _jsx(FeedbackCard, { f: feedback.fb, answer: feedback.answer, via: feedback.via, tr: prefs.tr }), !pending && summary && _jsx(SummaryCard, { s: summary, n: n, right: right }), pending ? (_jsxs("div", { class: "card coach-q coach-wait", children: [pending.check !== 'matched' && _jsx("div", { class: "small muted", children: pending.via === 'gave-up' ? 'Getting the answer…' : _jsxs(_Fragment, { children: ["Checking ", _jsx(FaText, { children: pending.answer }), "\u2026"] }) }), _jsxs("span", { class: "coach-dots", "aria-label": "Thinking", children: [_jsx("i", {}), _jsx("i", {}), _jsx("i", {})] })] })) : q ? (_jsxs("div", { class: "card coach-q", children: [_jsxs("div", { class: "overline", children: [n + 1, " \u00B7 ", KIND_LABEL[q.kind]] }), _jsx("div", { class: "coach-ask", children: _jsx(Mixed, { text: q.ask }) }), q.fa && (_jsxs("div", { children: [_jsx(FaText, { as: "div", class: "coach-q-fa", children: q.fa }), prefs.tr && q.faTr && _jsx("div", { class: "coach-tr", children: q.faTr })] })), q.hint && _jsxs("div", { class: "banner small", children: [_jsx("b", { children: "Hint:" }), " ", _jsx(Mixed, { text: q.hint })] })] }, n)) : (!err && _jsx("div", { class: "card coach-q coach-wait", children: _jsxs("span", { class: "coach-dots", "aria-label": "Thinking", children: [_jsx("i", {}), _jsx("i", {}), _jsx("i", {})] }) })), err && (_jsxs("div", { class: "card error-box stack", children: [_jsx("span", { children: err.msg }), _jsx("button", { class: "btn sm", onClick: err.retry, children: "Try again" })] })), _jsxs("form", { class: "coach-compose", onSubmit: (e) => { e.preventDefault(); submit(draft, 'typed'); }, children: [_jsxs("div", { class: "coach-type", children: [_jsx("input", { ref: inputRef, value: draft, onInput: (e) => setDraft(e.currentTarget.value), placeholder: q?.kind === 'fa-en' ? 'Type the English' : 'Persian or Finglish', dir: "auto", autocomplete: "off", autocapitalize: "off", spellcheck: false, enterkeyhint: "send", "aria-label": "Your answer", disabled: !!pending || !q }), canRecognise() && q?.kind !== 'fa-en' && (_jsx("button", { type: "button", class: `coach-mic${mic ? ' on' : ''}`, onClick: talk, disabled: !!pending || !q, "aria-label": mic ? 'Stop listening' : 'Say it', children: _jsx(Icon, { name: mic ? 'stop' : 'speak', size: 20 }) })), _jsx("button", { type: "submit", class: "coach-send", disabled: !!pending || !q || !draft.trim(), "aria-label": "Check", children: _jsx(Icon, { name: "send", size: 20 }) })] }), _jsxs("div", { class: "row small", style: { justifyContent: 'space-between' }, children: [_jsx("span", { class: "muted", children: mic ? 'Listening… tap the square when you finish' : 'Enter to check' }), _jsx("button", { type: "button", class: "coach-link", onClick: () => submit('', 'gave-up'), disabled: !!pending || !q, children: "Don't know" })] })] })] }));
}
function FaLine({ fa, tr, en, showTr, big }) {
    return (_jsxs("div", { children: [_jsx(FaText, { as: "div", class: big ? 'coach-answer' : 'coach-line', children: fa }), showTr && tr && _jsx("div", { class: "coach-tr", children: tr }), en && _jsx("div", { class: "small muted", children: en })] }));
}
function FeedbackCard({ f, answer, via, tr }) {
    const ok = f.verdict === 'correct';
    const almost = f.verdict === 'almost';
    const heard = f.heard || answer;
    return (_jsxs("div", { class: `card stack coach-fb ${ok ? 'ok' : almost ? 'almost' : 'wrong'}`, children: [_jsxs("div", { class: "row coach-verdict", style: { flexWrap: 'nowrap' }, children: [_jsx(Icon, { name: ok ? 'check' : almost ? 'star' : 'close', size: 18 }), _jsx("span", { class: "grow", children: ok ? 'Right' : almost ? 'Almost' : via === 'gave-up' ? "Here's how" : 'Not quite' }), canHear() && _jsx("button", { class: "coach-link", onClick: () => hear(f.right.fa), "aria-label": "Hear it", children: _jsx(Icon, { name: "sound", size: 18 }) })] }), !ok && via !== 'gave-up' && heard && _jsxs("div", { class: "small", children: ["You said ", _jsx(FaText, { class: "coach-said", children: heard })] }), _jsx(FaLine, { fa: f.right.fa, tr: f.right.tr, en: f.right.en, showTr: tr, big: true }), f.formal && f.formal !== f.right.fa && _jsxs("div", { class: "small muted", children: ["written ", _jsx(FaText, { children: f.formal })] }), !ok && f.parts.length > 1 && (_jsxs(FaText, { as: "div", class: "coach-parts", children: [f.parts.map((p, i) => _jsxs("span", { children: [i > 0 && _jsx("b", { children: "+" }), _jsx("span", { class: "coach-part", children: p })] }, i)), wholeOf(f) && _jsxs(_Fragment, { children: [_jsx("b", { children: "=" }), _jsx("span", { class: "coach-part whole", children: wholeOf(f) })] })] })), f.note && _jsx("p", { class: "small", style: { margin: 0 }, children: _jsx(Mixed, { text: f.note }) }), ok && f.example && (_jsx("div", { class: "coach-example", children: _jsx(FaLine, { fa: f.example.fa, tr: f.example.tr, en: f.example.en, showTr: tr }) }))] }));
}
/** The word the parts build, when it appears in the answer (ب + رس + یم = برسیم). */
function wholeOf(f) {
    const strip = (x) => x.replace(/[\u200c\s]/g, '');
    const joined = strip(f.parts.join(''));
    const word = f.right.fa.split(/\s+/).find((w) => strip(w) === joined);
    if (word)
        return word;
    return strip(f.right.fa).includes(joined) && f.right.fa.split(/\s+/).length <= 2 ? f.right.fa : undefined;
}
function SummaryCard({ s, n, right }) {
    return (_jsxs("div", { class: "card stack coach-summary", children: [_jsxs("div", { class: "overline", children: ["After ", n - (n % SUMMARY_EVERY) || n, " questions \u00B7 ", right, "/", n, " right"] }), _jsx("p", { style: { margin: 0 }, children: s.line }), s.mastered.length > 0 && _jsxs("div", { class: "small", children: [_jsx("b", { children: "Got it:" }), " ", _jsx(Mixed, { text: s.mastered.join('، ') })] }), s.review.length > 0 && _jsxs("div", { class: "small", children: [_jsx("b", { children: "To review:" }), " ", _jsx(Mixed, { text: s.review.join('، ') })] })] }));
}
