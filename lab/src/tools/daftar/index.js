import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useState } from 'preact/hooks';
import { db, metricSeries } from '../../core/db';
import { errorFamily, wordCount } from '../../core/fa';
import { estimateUsd } from '../../core/claude/models';
import { wordDiff } from '../../core/metrics/wer';
import { settings } from '../../ui/state';
import { go } from '../../ui/router';
import { KeyGate } from '../../ui/KeyGate';
import { FaText } from '../../ui/FaText';
import { WordAlign } from '../../ui/WordAlign';
import { CardReview } from '../../ui/CardReview';
import { MetricTile } from '../../ui/Spark';
import { checkEntry, checkScript, counts, createEntry, daftarSessions, promptFor, saveEntry, saveRewrite, setDisputed, } from './logic';
const DRAFT = 'bolbol-daftar-draft';
export function Daftar({ sub }) {
    return _jsx(KeyGate, { need: ['anthropic'], why: "Claude corrects tonight's entry and rewrites it in spoken and formal Persian.", children: sub ? _jsx(EntryView, { id: sub }) : _jsx(Home, {}) });
}
function Home() {
    const [text, setText] = useState(() => localStorage.getItem(DRAFT) ?? '');
    const [register, setRegister] = useState('spoken');
    const [problem, setProblem] = useState();
    const [busy, setBusy] = useState(false);
    const [past, setPast] = useState([]);
    const [series, setSeries] = useState([]);
    useEffect(() => {
        daftarSessions().then(setPast);
        metricSeries('write.errorsPer100').then((r) => setSeries(r.map((x) => x.value)));
    }, []);
    const p = promptFor();
    const words = wordCount(text);
    const sentences = text.split(/[.!?؟。\n]+/).filter((x) => x.trim()).length;
    const check = async () => {
        const why = checkScript(text);
        setProblem(why);
        if (why)
            return;
        setBusy(true);
        const s = await createEntry(text, register);
        localStorage.removeItem(DRAFT);
        go(`/tool/daftar/${s.id}`);
    };
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsxs("div", { children: [_jsx("div", { class: "overline", children: "Tonight" }), _jsx("div", { style: { fontWeight: 650, fontSize: '1.125rem' }, children: p.en }), _jsx(FaText, { class: "muted", children: p.fa })] }), _jsxs("div", { class: "seg", role: "tablist", "aria-label": "Register", children: [_jsx("button", { role: "tab", "aria-selected": register === 'spoken', onClick: () => setRegister('spoken'), children: "Spoken" }), _jsx("button", { role: "tab", "aria-selected": register === 'formal', onClick: () => setRegister('formal'), children: "Formal" })] }), _jsx("textarea", { dir: "rtl", lang: "fa", class: "fa", style: { minBlockSize: 160 }, placeholder: "\u0627\u0645\u0631\u0648\u0632\u2026", value: text, onInput: (e) => { setText(e.currentTarget.value); localStorage.setItem(DRAFT, e.currentTarget.value); } }), _jsxs("div", { class: "row small muted", style: { justifyContent: 'space-between' }, children: [_jsxs("span", { children: [sentences, " sentence", sentences === 1 ? '' : 's', " \u00B7 ", words, " words"] }), _jsx("span", { children: "Aim for 3 to 6" })] }), problem && _jsx("div", { class: "error-box", children: problem }), _jsx("button", { class: "btn", disabled: busy || words < 3, onClick: check, children: busy ? 'Saving…' : 'Check my Persian' }), _jsxs("p", { class: "small muted", style: { margin: 0 }, children: ["Half-spaces and letters are fixed for free on this phone first. The rest goes to Claude, about $", estimateUsd('correct', 6000, 1500).toFixed(2), " an entry. Your draft is kept if you leave."] })] }), series.length > 0 && _jsx(MetricTile, { label: "Written errors per 100 words", value: series.at(-1), before: series.at(-2), series: series.slice(-20) }), past.length > 0 && (_jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "Past entries" }), past.map((s) => {
                        const st = s.analysis;
                        return (_jsxs("a", { href: `#/tool/daftar/${s.id}`, class: "row", style: { textDecoration: 'none', color: 'inherit', borderBlockStart: '1px solid var(--line)', paddingBlockStart: 8, flexWrap: 'nowrap' }, children: [_jsxs("span", { class: "grow", style: { overflow: 'hidden' }, children: [_jsx("span", { class: "small muted", children: new Date(s.startedAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }) }), ' ', _jsxs(FaText, { children: [st.original.slice(0, 40), st.original.length > 40 ? '…' : ''] })] }), s.status === 'done' ? _jsxs("span", { class: "small", children: [counts(st).errorsPer100.toFixed(1), "/100"] }) : _jsx("span", { class: "pill next", children: "Open" })] }, s.id));
                    })] }))] }));
}
function EntryView({ id }) {
    const [s, setS] = useState(undefined);
    const [running, setRunning] = useState(false);
    const [saving, setSaving] = useState(false);
    useEffect(() => { db.sessions.get(id).then((x) => setS(x ?? null)); }, [id]);
    const st = s?.analysis;
    const run = async (from) => {
        setRunning(true);
        setS(await checkEntry(from, settings.value));
        setRunning(false);
    };
    useEffect(() => { if (s && st?.stage === 'written' && !st.error && !running)
        void run(s); }, [s?.id]);
    if (s === undefined)
        return _jsx("p", { class: "muted", children: "Loading\u2026" });
    if (!s || !st)
        return _jsxs("div", { class: "card", children: ["This entry isn't on this device. ", _jsx("a", { href: "#/tool/daftar", children: "Back" })] });
    return (_jsxs(_Fragment, { children: [_jsx("a", { href: "#/tool/daftar", class: "small", children: "\u2190 All entries" }), st.stage === 'written' && (_jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: running ? 'Checking…' : 'Not checked yet' }), _jsx(FaText, { as: "p", children: st.original }), st.error && _jsx("div", { class: "error-box", children: st.error }), !running && _jsx("button", { class: "btn", onClick: () => run(s), children: st.error ? 'Try again' : 'Check' }), running && _jsx("p", { class: "small muted", style: { margin: 0 }, children: "Usually 10 to 15 seconds." })] })), st.stage !== 'written' && st.result && _jsx(Results, { s: s, st: st, setS: setS, saving: saving, onSave: async (cards) => { setSaving(true); setS(await saveEntry(s, cards, settings.value)); setSaving(false); scrollTo(0, 0); } })] }));
}
function Results({ s, st, setS, saving, onSave }) {
    const r = st.result;
    const [open, setOpen] = useState(null);
    const [rewriting, setRewriting] = useState(false);
    const [rewrite, setRewrite] = useState(st.rewrite ?? '');
    const c = counts(st);
    const done = st.stage === 'done';
    const toggleDispute = async (i) => {
        const d = st.disputed.includes(i) ? st.disputed.filter((x) => x !== i) : [...st.disputed, i];
        setS(await setDisputed(s, d));
    };
    return (_jsxs(_Fragment, { children: [done && (_jsxs("section", { class: "card stack", style: { borderColor: 'var(--pistachio)' }, children: [_jsx("h3", { style: { margin: 0 }, children: "Saved. Habit 7 ticked." }), _jsxs("p", { class: "small", style: { margin: 0 }, children: [c.errors, " error", c.errors === 1 ? '' : 's', " in ", c.words, " words (", c.errorsPer100.toFixed(1), " per 100)", st.recallScore !== undefined ? `, rewrite from memory ${Math.round(st.recallScore * 100)}%` : '', "."] })] })), st.repairs.length > 0 && (_jsxs("details", { class: "card", children: [_jsxs("summary", { children: [_jsxs("b", { children: [st.repairs.length, " mechanical fix", st.repairs.length === 1 ? '' : 'es'] }), " ", _jsx("span", { class: "small muted", children: "(half-spaces, letters, punctuation: not counted)" })] }), _jsx("div", { class: "stack small", style: { marginBlockStart: 8 }, children: st.repairs.slice(0, 20).map((x, i) => _jsxs("div", { children: [_jsx(FaText, { children: x.from }), " \u2192 ", _jsx(FaText, { children: x.to })] }, i)) })] })), _jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "Corrected" }), rewriting && !done ? _jsx("p", { class: "muted small", style: { margin: 0 }, children: "Hidden while you rewrite it from memory." }) : _jsx(WordAlign, { ops: wordDiff(st.repaired, r.corrected) }), _jsx("p", { class: "small", style: { margin: 0 }, children: r.praise })] }), r.errors.length > 0 && (_jsxs("section", { class: "card stack", children: [_jsxs("h3", { style: { margin: 0 }, children: ["Changes (", r.errors.length, ")"] }), r.errors.map((e, i) => {
                        const disputed = st.disputed.includes(i);
                        return (_jsxs("div", { style: { background: 'var(--soft)', borderRadius: 12, padding: 10, opacity: disputed ? 0.6 : 1 }, children: [_jsxs("button", { onClick: () => setOpen(open === i ? null : i), style: { all: 'unset', cursor: 'pointer', display: 'block', inlineSize: '100%' }, children: [_jsxs("div", { class: "fa", dir: "rtl", lang: "fa", children: [_jsx("del", { style: { color: 'var(--pomegranate)' }, children: e.wrong }), " \u2190 ", _jsx("b", { style: { color: 'var(--pistachio-ink)' }, children: e.right })] }), _jsxs("div", { class: "small muted", children: [errorFamily(e.type), " \u00B7 ", e.type, e.again ? ' · ' : '', e.again && _jsx("b", { style: { color: 'var(--pomegranate)' }, children: "again" })] })] }), (open === i || e.unexplained) && (_jsxs("div", { class: "small stack", style: { gap: 6, marginBlockStart: 6 }, children: [_jsx("span", { children: e.explanation }), !done && _jsx("button", { class: "btn ghost sm", style: { justifySelf: 'start' }, onClick: () => toggleDispute(i), children: disputed ? 'Count it after all' : 'I think this was right' })] }))] }, i));
                    })] })), r.top3.length > 0 && (_jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "Three things to take away" }), _jsx("ol", { class: "small", style: { margin: 0, paddingInlineStart: 20 }, children: r.top3.map((t, i) => _jsx("li", { children: t.point }, i)) })] })), _jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "How a Tehrani would say it" }), _jsx(FaText, { as: "p", children: r.spoken }), _jsxs("details", { children: [_jsx("summary", { class: "small", children: "Formal written version" }), _jsx(FaText, { as: "p", children: r.formal })] })] }), _jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "Rewrite it from memory" }), st.recallScore !== undefined && !rewriting ? (_jsxs(_Fragment, { children: [_jsxs("p", { class: "small", style: { margin: 0 }, children: [_jsxs("b", { children: [Math.round(st.recallScore * 100), "%"] }), " matched the corrected version."] }), _jsx(WordAlign, { ops: wordDiff(r.corrected, st.rewrite ?? '') }), !done && _jsx("button", { class: "btn ghost", onClick: () => setRewriting(true), children: "Try again" })] })) : !rewriting ? (_jsxs(_Fragment, { children: [_jsx("p", { class: "small", style: { margin: 0 }, children: "Read the corrected version once more, then hide it and type it again. This is the step that makes it stick." }), !done && _jsx("button", { class: "btn ghost", onClick: () => { setRewrite(''); setRewriting(true); }, children: "Hide it and start" })] })) : (_jsxs(_Fragment, { children: [_jsx("textarea", { dir: "rtl", lang: "fa", class: "fa", value: rewrite, onInput: (e) => setRewrite(e.currentTarget.value) }), _jsx("button", { class: "btn", disabled: !rewrite.trim(), onClick: async () => { setS(await saveRewrite(s, rewrite)); setRewriting(false); }, children: "Compare" })] }))] }), !done && (_jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "New cards" }), _jsx(CardReview, { drafts: r.cards, saving: saving, onSave: onSave }), _jsxs("p", { class: "small muted", style: { margin: 0 }, children: ["This check cost about $", st.costUsd.toFixed(2), "."] })] }))] }));
}
