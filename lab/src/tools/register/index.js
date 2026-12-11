import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useMemo, useState } from 'preact/hooks';
import { metricSeries } from '../../core/db';
import { convert, FAMILY_LABEL, registerScore, RULES } from '../../core/fa';
import { estimateUsd } from '../../core/claude/models';
import { knownLex } from '../../core/srs/vocab';
import { wordDiff } from '../../core/metrics/wer';
import { settings } from '../../ui/state';
import { FaText } from '../../ui/FaText';
import { WordAlign } from '../../ui/WordAlign';
import { MetricTile } from '../../ui/Spark';
import { DIRS, SAMPLE, checkFlip, checkInput, polish, practiceSet, savePair, savePracticeRound } from './logic';
const DRAFT = 'bolbol-register-draft';
/** One colour per rule family, from the status palette, so changes read at a glance. */
export const FAMILY_COLOR = {
    verb: 'var(--accent)', pronoun: 'var(--lapis-tone, var(--accent))', ra: 'var(--warning)', vocab: 'var(--success)',
    copula: 'var(--danger)', prep: 'var(--ink-2)', plural: 'var(--warning)',
};
let lexCache;
function useLex() {
    const [lex, setLex] = useState();
    useEffect(() => { (lexCache ??= knownLex()).then(setLex, () => setLex({ has: () => false })); }, []);
    return lex;
}
export function RegisterSwitcher({ sub }) {
    const [tab, setTab] = useState(sub === 'practice' ? 'practice' : 'convert');
    return (_jsxs(_Fragment, { children: [_jsxs("div", { class: "seg", role: "tablist", "aria-label": "Mode", children: [_jsx("button", { role: "tab", "aria-selected": tab === 'convert', onClick: () => setTab('convert'), children: "Switch" }), _jsx("button", { role: "tab", "aria-selected": tab === 'practice', onClick: () => setTab('practice'), children: "Flip it yourself" })] }), tab === 'convert' ? _jsx(Convert, {}) : _jsx(Practice, {})] }));
}
/** Text with each change marked in its family's colour; tap a change to see its rule. */
export function Marked({ pieces, onPick, picked, big }) {
    return (_jsx(FaText, { as: "p", class: big ? 'reg-text big' : 'reg-text', children: pieces.map((p, i) => {
            if (!p.rules?.length)
                return p.text;
            const color = FAMILY_COLOR[RULES[p.rules.at(-1)].family];
            return (_jsx("button", { type: "button", class: "reg-mark", "aria-pressed": picked === i, onClick: () => onPick?.(i), style: { '--c': color }, title: p.rules.map((r) => RULES[r].title).join(' · '), children: p.text }));
        }) }));
}
export function RuleCard({ id, from, to }) {
    const r = RULES[id];
    return (_jsxs("div", { class: "rule-card", style: { '--c': FAMILY_COLOR[r.family] }, children: [_jsxs("div", { class: "row", style: { gap: 8 }, children: [_jsx("span", { class: "pill", style: { background: 'color-mix(in srgb, var(--c) 14%, transparent)', color: 'var(--c)' }, children: FAMILY_LABEL[r.family] }), _jsx("b", { class: "grow", children: r.title })] }), from !== undefined && to !== undefined && (_jsxs("div", { class: "row", style: { gap: 8 }, children: [_jsx(FaText, { class: "muted", children: from }), _jsx("span", { class: "faint", children: "\u2192" }), _jsx(FaText, { children: to })] })), _jsx("div", { class: "small muted", children: r.rule }), _jsxs("div", { class: "small rule-eg", children: [_jsx("span", { class: "faint", children: "Spoken" }), _jsx(FaText, { children: r.spoken })] }), _jsxs("div", { class: "small rule-eg", children: [_jsx("span", { class: "faint", children: "Written" }), _jsx(FaText, { children: r.formal })] })] }));
}
function Convert() {
    const lex = useLex();
    const [text, setText] = useState(() => localStorage.getItem(DRAFT) ?? '');
    const [dir, setDir] = useState();
    const [picked, setPicked] = useState();
    const [polished, setPolished] = useState();
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState();
    const [saved, setSaved] = useState();
    const [online, setOnline] = useState(typeof navigator === 'undefined' || navigator.onLine);
    useEffect(() => {
        const on = () => setOnline(navigator.onLine);
        addEventListener('online', on);
        addEventListener('offline', on);
        return () => { removeEventListener('online', on); removeEventListener('offline', on); };
    }, []);
    const score = useMemo(() => (text.trim() && lex ? registerScore(text, lex) : undefined), [text, lex]);
    const d = dir ?? score?.suggest ?? 'toFormal';
    const result = useMemo(() => (text.trim() && lex ? convert(text, d, lex) : undefined), [text, d, lex]);
    useEffect(() => { setPicked(undefined); setPolished(undefined); setSaved(undefined); setError(undefined); }, [text, d]);
    const hasKey = !!settings.value.keys.anthropic;
    const runPolish = async () => {
        if (!result)
            return;
        setBusy(true);
        setError(undefined);
        try {
            setPolished(await polish(text, d, result, settings.value));
        }
        catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
        setBusy(false);
    };
    const final = polished?.text ?? result?.text ?? '';
    const save = async () => {
        const spoken = d === 'toFormal' ? text : final;
        const formal = d === 'toFormal' ? final : text;
        const r = await savePair(spoken, formal, polished?.en ?? '');
        setSaved(r === 'saved' ? 'Saved as a card: spoken on the front, written on the back.' : 'You already have this one as a card.');
    };
    const pickedPiece = picked !== undefined ? result?.pieces[picked] : undefined;
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsxs("div", { children: [_jsx("h2", { style: { margin: 0 }, children: "Switch register" }), _jsx("p", { class: "muted", style: { marginBlock: '4px 0' }, children: "Spoken Tehrani and written Persian are two registers of one language. Paste either one; every change is explained." })] }), _jsx("textarea", { dir: "rtl", lang: "fa", class: "fa", style: { minBlockSize: 120 }, placeholder: "\u06CC\u0647 \u062C\u0645\u0644\u0647 \u0628\u0646\u0648\u06CC\u0633\u2026", value: text, onInput: (e) => { setText(e.currentTarget.value); localStorage.setItem(DRAFT, e.currentTarget.value); } }), _jsx("div", { class: "seg", role: "tablist", "aria-label": "Direction", children: DIRS.map((x) => _jsx("button", { role: "tab", "aria-selected": d === x.id, onClick: () => setDir(x.id), children: x.label })) }), score && !dir && (score.spoken || score.formal) ? (_jsxs("div", { class: "small faint", children: ["This looks ", score.suggest === 'toFormal' ? 'spoken' : 'written', ", so it goes ", score.suggest === 'toFormal' ? 'to written' : 'to spoken', "."] })) : null, !text.trim() && _jsx("button", { class: "btn ghost sm", style: { justifySelf: 'start' }, onClick: () => setText(SAMPLE), children: "Try a sample" })] }), result && checkInput(text) === undefined && (_jsxs("section", { class: "card stack", children: [_jsxs("div", { class: "row", style: { justifyContent: 'space-between' }, children: [_jsx("span", { class: "overline", children: d === 'toFormal' ? 'Written' : 'Spoken' }), _jsx("span", { class: "small faint", children: result.changes.length ? `${result.changes.length} change${result.changes.length === 1 ? '' : 's'}, tap one` : 'No rule changes' })] }), _jsx(Marked, { pieces: result.pieces, picked: picked, onPick: (i) => setPicked(picked === i ? undefined : i), big: true }), pickedPiece?.rules && pickedPiece.rules.map((r) => _jsx(RuleCard, { id: r, from: pickedPiece.from, to: pickedPiece.text })), polished ? (_jsxs("div", { class: "stack", style: { gap: 8 }, children: [_jsx("hr", {}), _jsx("span", { class: "overline", children: "Polished by Claude" }), _jsx(FaText, { as: "p", class: "reg-text big", children: polished.text }), polished.en && _jsx("div", { class: "muted", children: polished.en }), polished.changes.length ? polished.changes.map((c) => (_jsxs("div", { class: "rule-card", style: { '--c': 'var(--accent)' }, children: [_jsxs("div", { class: "row", style: { gap: 8 }, children: [_jsx(FaText, { class: "muted", children: c.from }), _jsx("span", { class: "faint", children: "\u2192" }), _jsx(FaText, { children: c.to })] }), _jsx("div", { class: "small muted", children: c.why })] }))) : _jsx("div", { class: "small muted", children: "Claude kept the rules' version as it was." })] })) : (_jsxs(_Fragment, { children: [error && _jsx("div", { class: "error-box", children: error }), _jsx("button", { class: "btn", disabled: busy || !hasKey || !online, onClick: runPolish, children: busy ? 'Polishing…' : `Polish with Claude · about $${estimateUsd('correct', 4000 + text.length * 2, 400).toFixed(2)}` }), (!hasKey || !online) && (_jsx("div", { class: "small muted", children: !online ? "You're offline: the rules above still work. Polishing needs a connection." : _jsxs(_Fragment, { children: ["Polishing fixes word order and idioms the rules can't. It needs your Anthropic key: ", _jsx("a", { href: "#/settings", children: "add it in Settings" }), "."] }) }))] })), _jsx("button", { class: "btn ghost", onClick: save, children: "Save as a card" }), saved && _jsx("div", { class: "small", style: { color: 'var(--success)' }, children: saved })] }))] }));
}
// ---------- practice ----------
function Practice() {
    const lex = useLex();
    const [dir, setDir] = useState('toFormal');
    const [set, setSet] = useState(() => practiceSet());
    const [at, setAt] = useState(0);
    const [answer, setAnswer] = useState('');
    const [check, setCheck] = useState();
    const [done, setDone] = useState([]);
    const [series, setSeries] = useState([]);
    useEffect(() => { metricSeries('register.practice').then((r) => setSeries(r.map((x) => x.value))); }, [done.length === set.length]);
    const pair = set[at];
    const finished = at >= set.length;
    useEffect(() => {
        if (finished && done.length)
            savePracticeRound(done).then(() => metricSeries('register.practice').then((r) => setSeries(r.map((x) => x.value))));
    }, [finished]);
    if (finished || !pair) {
        const right = done.filter((x) => x.check.correct).length;
        return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsxs("h2", { style: { margin: 0 }, children: [right, " of ", done.length, " right"] }), _jsx("p", { class: "muted", style: { margin: 0 }, children: right === done.length ? 'Every flip matched. Try the other direction next.' : 'Missed rules are in your error log, so the dashboard can bring them back.' }), _jsx("button", { class: "btn", onClick: () => { setSet(practiceSet()); setAt(0); setDone([]); setAnswer(''); setCheck(undefined); }, children: "Five more" })] }), _jsx(MetricTile, { label: "Flips right", value: series.at(-1), unit: "%", before: series.at(-2), lowerIsBetter: false, series: series.slice(-20) })] }));
    }
    const source = dir === 'toFormal' ? pair.spoken : pair.formal;
    const submit = () => setCheck(checkFlip(pair, dir, answer, lex));
    const next = () => {
        setDone([...done, { pair, dir, answer, check: check }]);
        setAt(at + 1);
        setAnswer('');
        setCheck(undefined);
    };
    return (_jsxs(_Fragment, { children: [_jsx("div", { class: "seg", role: "tablist", "aria-label": "Direction", children: DIRS.map((x) => _jsx("button", { role: "tab", "aria-selected": dir === x.id, disabled: !!done.length || !!check, onClick: () => setDir(x.id), children: x.label })) }), _jsxs("div", { class: "row small muted", style: { justifyContent: 'space-between' }, children: [_jsxs("span", { children: [at + 1, " of ", set.length] }), _jsxs("span", { children: [done.filter((x) => x.check.correct).length, " right"] })] }), _jsxs("section", { class: "card stack", children: [_jsxs("span", { class: "overline", children: ["Say it ", dir === 'toFormal' ? 'in writing' : 'like a Tehrani'] }), _jsx(FaText, { as: "p", class: "big-fa flat", children: source }), _jsx("div", { class: "muted", children: pair.en }), _jsx("textarea", { dir: "rtl", lang: "fa", class: "fa", style: { minBlockSize: 96 }, placeholder: dir === 'toFormal' ? 'به فارسی نوشتاری…' : 'به زبون محاوره…', value: answer, disabled: !!check, onInput: (e) => setAnswer(e.currentTarget.value) }), !check ? (_jsx("button", { class: "btn", disabled: !answer.trim(), onClick: submit, children: "Check" })) : (_jsxs(_Fragment, { children: [_jsx("div", { style: { fontWeight: 650, color: check.correct ? 'var(--success)' : 'var(--danger)' }, children: check.correct ? 'Right' : 'Not quite' }), !check.correct && _jsx(WordAlign, { ops: wordDiff(answer, check.target) }), _jsx(FaText, { as: "p", class: "reg-text", children: check.target }), check.missed.map((m) => _jsx(RuleCard, { id: m.rule, from: m.from, to: m.to })), _jsx("button", { class: "btn", onClick: next, children: at + 1 < set.length ? 'Next' : 'Finish' })] }))] })] }));
}
