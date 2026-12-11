import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useMemo, useState } from 'preact/hooks';
import { db, metricSeries } from '../../core/db';
import { estimateUsd } from '../../core/claude/models';
import { key } from '../../core/fa';
import { layout, loadClassifier } from '../../core/read';
import { settings } from '../../ui/state';
import { go } from '../../ui/router';
import { FaText } from '../../ui/FaText';
import { Icon } from '../../ui/Icon';
import { ReadText } from '../../ui/ReadText';
import { GlossSheet } from '../../ui/GlossSheet';
import { MetricTile } from '../../ui/Spark';
import { hear } from '../../ui/speak';
import { THEMES, addLookup, alignedSentences, finishStory, generateStory, getBudget, libraryContent, loadLibrary, mineSentence, openStory, rs, stories, storyCoverage, } from './logic';
export function GradedReader({ sub }) {
    return sub ? _jsx(Story, { id: sub }) : _jsx(Library, {});
}
/** Known words for a story: names of its people and places count as known. */
function useClassifier(targets, names) {
    const [c, setC] = useState();
    useEffect(() => {
        loadClassifier(targets).then((cl) => {
            for (const n of names ?? [])
                for (const k of [key(n)])
                    cl.known.add(k);
            setC(cl);
        });
    }, [targets?.join('|'), names?.join('|')]);
    return c;
}
function Library() {
    const [list, setList] = useState(null);
    const [error, setError] = useState();
    const [series, setSeries] = useState([]);
    const c = useClassifier();
    useEffect(() => {
        (async () => {
            try {
                for (const s of await loadLibrary())
                    await libraryContent(s);
            }
            catch {
                setError("Couldn't load the story library. It loads offline after your first visit.");
            }
            setList(await stories());
            setSeries((await metricSeries('read.lookupsPer100')).filter((m) => m.tool === 'reader').map((m) => m.value));
        })();
    }, []);
    const next = list?.find((s) => s.status !== 'done');
    return (_jsxs(_Fragment, { children: [next && (_jsxs("a", { class: "card hero stack", href: `#/tool/reader/${next.id}`, style: { textDecoration: 'none' }, children: [_jsx("span", { class: "overline", children: "Tonight's story" }), _jsx("bdi", { dir: "auto", style: { fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 600 }, children: next.title }), _jsxs("span", { class: "small muted", children: [wordsOf(next), " words \u00B7 Tehrani and written \u00B7 ", next.status === 'started' ? 'carry on' : 'new'] })] })), error && _jsx("div", { class: "error-box", children: error }), list && list.length > 0 && (_jsx("section", { class: "card list", children: list.map((s) => {
                    const cov = c && s.paragraphs ? storyCoverage(s.paragraphs, c, [...(s.targets ?? []), ...(s.names ?? [])]) : undefined;
                    return (_jsxs("a", { class: "tool ready", href: `#/tool/reader/${s.id}`, children: [_jsx("div", { class: "icon", children: _jsx(Icon, { name: s.status === 'done' ? 'check' : 'reader' }) }), _jsxs("div", { class: "grow", children: [_jsx("bdi", { dir: "auto", class: "name", children: s.title }), _jsxs("div", { class: "small muted", children: [wordsOf(s), " words", cov ? ` · you know ${Math.round(cov.spoken * 100)}%` : '', s.origin === 'generated' ? ' · written for you' : ''] })] }), _jsx("span", { class: "go", children: _jsx(Icon, { name: "chevron" }) })] }));
                }) })), _jsx(NewStory, { c: c }), _jsx(MetricTile, { label: "Lookups per 100 words", value: series.at(-1), before: series.at(-2), series: series.slice(-20), empty: "Read a story to see this. It starts near 15; the aim is under 3." })] }));
}
const wordsOf = (s) => (s.text ?? '').split(/\s+/).filter(Boolean).length;
function NewStory({ c }) {
    const [req, setReq] = useState(() => ({ theme: 'Tehran life', length: 150, budget: getBudget(), register: 'both' }));
    const [busy, setBusy] = useState(false);
    const [error, setError] = useState();
    const hasKey = !!settings.value.keys.anthropic;
    const cost = estimateUsd('generate', 30_000, req.length * 6);
    const make = async () => {
        if (!c)
            return;
        setBusy(true);
        setError(undefined);
        try {
            const g = await generateStory(req, c, settings.value);
            if (g.warning)
                sessionStorage.setItem('bolbol-reader-warning', g.warning);
            go(`/tool/reader/${g.content.id}`);
        }
        catch (e) {
            setError(e instanceof Error ? e.message : String(e));
            setBusy(false);
        }
    };
    return (_jsxs("details", { class: "card", children: [_jsx("summary", { children: _jsx("h3", { style: { margin: 0 }, children: "Write me a new story" }) }), _jsxs("div", { class: "stack", style: { marginBlockStart: 12 }, children: [_jsxs("label", { class: "field", children: ["Theme", _jsx("select", { value: req.theme, onChange: (e) => setReq({ ...req, theme: e.currentTarget.value }), children: THEMES.map((t) => _jsx("option", { children: t })) })] }), _jsxs("div", { class: "field", children: ["Length", _jsx("div", { class: "seg", children: [150, 300, 600].map((n) => _jsxs("button", { "aria-selected": req.length === n, onClick: () => setReq({ ...req, length: n }), children: [n, " words"] })) })] }), _jsxs("div", { class: "field", children: ["New words", _jsx("div", { class: "seg", children: [3, 4, 5, 6, 8].map((n) => _jsx("button", { "aria-selected": req.budget === n, onClick: () => setReq({ ...req, budget: n }), children: n })) })] }), _jsxs("div", { class: "field", children: ["Read mostly in", _jsx("div", { class: "seg", children: ['spoken', 'formal', 'both'].map((r) => _jsx("button", { "aria-selected": req.register === r, onClick: () => setReq({ ...req, register: r }), children: r === 'spoken' ? 'Tehrani' : r === 'formal' ? 'Written' : 'Both' })) })] }), error && _jsx("div", { class: "error-box", children: error }), _jsx("button", { class: "btn ghost", disabled: busy || !hasKey || !c, onClick: make, children: busy ? 'Writing it… (about a minute)' : `Write it · about $${cost.toFixed(2)}` }), _jsx("div", { class: "small muted", children: hasKey ? 'Claude writes it from words you know; Bolbol checks every word on this phone and asks for a rewrite if more than 5% are new.' : _jsxs(_Fragment, { children: ["Writing new stories needs your Anthropic key: ", _jsx("a", { href: "#/settings", children: "add it in Settings" }), ". The library above works without it."] }) })] })] }));
}
function Story({ id }) {
    const [content, setContent] = useState();
    const [s, setS] = useState();
    const [mode, setMode] = useState('spoken');
    const [flip, setFlip] = useState(new Set());
    const [active, setActive] = useState();
    const [keep, setKeep] = useState();
    const [note, setNote] = useState();
    const [after, setAfter] = useState(false);
    const warning = useMemo(() => { const w = sessionStorage.getItem('bolbol-reader-warning'); sessionStorage.removeItem('bolbol-reader-warning'); return w; }, [id]);
    useEffect(() => {
        db.content.get(id).then(async (c) => {
            setContent(c ?? null);
            if (c)
                setS(await openStory(c));
        });
    }, [id]);
    const c = useClassifier(content?.targets, content?.names);
    const paras = content?.paragraphs ?? [];
    const regOf = (i) => (flip.has(i) ? (mode === 'spoken' ? 'formal' : 'spoken') : mode);
    const views = useMemo(() => (c ? paras.map((p, i) => layout(p[regOf(i)], c, i * 100)) : undefined), [c, paras, mode, flip]);
    if (content === undefined || !s || (content && !views))
        return _jsx("p", { class: "muted", children: "Loading\u2026" });
    if (content === null || !views)
        return _jsxs("div", { class: "card", children: ["This story is gone. ", _jsx("a", { href: "#/tool/reader", children: "Back to the library" })] });
    const st = rs(s);
    if (after || st.doneAt)
        return _jsx(After, { content: content, s: s, onDone: setS });
    const all = views.flatMap((v) => v.paragraphs);
    const sentences = Object.fromEntries(views.flatMap((v, i) => v.sentences.map((x, j) => [i * 100 + j, x])));
    const tap = async (w) => { setActive(w); setS(await addLookup(s, w.id)); };
    const toggle = (i) => { const n = new Set(flip); if (n.has(i))
        n.delete(i);
    else
        n.add(i); setFlip(n); };
    const mine = async (i, sent) => {
        const r = await mineSentence(s, content, i, sent, settings.value);
        setNote(r === 'saved' ? 'Kept as a card, with both registers.' : 'Already a card.');
        setKeep(undefined);
        setS((await db.sessions.get(s.id)));
    };
    return (_jsxs(_Fragment, { children: [_jsxs("div", { class: "seg", role: "tablist", "aria-label": "Register", children: [_jsx("button", { role: "tab", "aria-selected": mode === 'spoken', onClick: () => { setMode('spoken'); setFlip(new Set()); }, children: "Tehrani" }), _jsx("button", { role: "tab", "aria-selected": mode === 'formal', onClick: () => { setMode('formal'); setFlip(new Set()); }, children: "Written" })] }), warning && _jsx("div", { class: "banner", children: warning }), _jsxs("section", { class: "card stack", children: [_jsx("bdi", { dir: "auto", style: { fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 600 }, children: content.title }), _jsxs("div", { class: "read-stats", children: [_jsxs("span", { children: [_jsx("b", { children: st.lookups.length }), " lookups"] }), _jsxs("span", { children: [_jsx("b", { children: st.mined.length }), " of 3 sentences kept"] })] }), all.map((p, i) => (_jsxs("div", { class: "read-para", children: [_jsx(ReadText, { paragraphs: [p], onTap: tap, active: active?.id, big: true }), _jsxs("div", { class: "row para-tools", children: [_jsx("button", { class: "chip", onClick: () => toggle(i), "aria-pressed": flip.has(i), children: regOf(i) === 'spoken' ? 'Written' : 'Tehrani' }), _jsxs("button", { class: "chip", onClick: () => hear(paras[i][regOf(i)], 0.8), children: [_jsx(Icon, { name: "sound", size: 16 }), " 0.8\u00D7"] }), _jsxs("button", { class: "chip", onClick: () => setKeep(keep === i ? undefined : i), "aria-pressed": keep === i, children: [_jsx(Icon, { name: "star", size: 16 }), " Keep one"] })] }), keep === i && (_jsx("div", { class: "stack", style: { gap: 6 }, children: alignedSentences(paras[i]).map((x) => (_jsx("button", { class: "btn ghost", style: { blockSize: 'auto', minBlockSize: 44, paddingBlock: 8, justifyContent: 'flex-start' }, onClick: () => mine(i, x), children: _jsx(FaText, { children: x.spoken }) }))) }))] }))), note && _jsx("div", { class: "small", style: { color: 'var(--success)' }, children: note }), _jsx("div", { class: "small faint", children: "Underlined: new to you. Teal: this story's new words. Tap any word. Read it aloud once in Tehrani." })] }), _jsx("button", { class: "btn", onClick: () => setAfter(true), children: "I've read it" }), active && (_jsx(GlossSheet, { word: active, onClose: () => setActive(undefined), ctx: { tool: 'reader', sentence: sentences[active.sentence] ?? '', ...(c?.lex ? { lex: c.lex } : {}), sessionId: s.id, title: content.title } }))] }));
}
function After({ content, s, onDone }) {
    const st = rs(s);
    const qs = content.questions ?? [];
    const [shown, setShown] = useState(new Set());
    const [answers, setAnswers] = useState(st.answers ?? qs.map(() => undefined));
    const [busy, setBusy] = useState(false);
    const finish = async (rating) => {
        setBusy(true);
        onDone(await finishStory(s, content, answers.map((a) => a === true), rating));
    };
    if (st.doneAt) {
        const right = (st.answers ?? []).filter(Boolean).length;
        const per100 = s.wordCount ? (Math.round((1000 * st.lookups.length) / s.wordCount) / 10).toFixed(1) : '0';
        return (_jsxs("section", { class: "card stack", children: [_jsx("h2", { style: { margin: 0 }, children: "Read" }), _jsxs("div", { class: "muted", children: [s.wordCount, " words, ", st.lookups.length, " lookups (", per100, " per 100), ", right, " of ", qs.length, " questions, ", st.mined.length, " sentences kept."] }), _jsx("a", { class: "btn", href: "#/tool/reader", children: "Back to the library" })] }));
    }
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsx("h2", { style: { margin: 0 }, children: "Three questions" }), _jsx("div", { class: "small muted", children: "Answer out loud in Persian, then check." }), qs.map((q, i) => (_jsxs("div", { class: "stack", style: { gap: 6 }, children: [_jsx(FaText, { as: "p", class: "reg-text flat", children: q.q }), shown.has(i) ? (_jsxs(_Fragment, { children: [_jsx(FaText, { as: "p", class: "muted flat", children: q.a }), _jsxs("div", { class: "row", style: { gap: 8 }, children: [_jsx("button", { class: "chip", "aria-pressed": answers[i] === true, onClick: () => setAnswers(answers.map((a, j) => (j === i ? true : a))), children: "I got it" }), _jsx("button", { class: "chip", "aria-pressed": answers[i] === false, onClick: () => setAnswers(answers.map((a, j) => (j === i ? false : a))), children: "I didn't" })] })] })) : _jsx("button", { class: "chip", style: { justifySelf: 'start' }, onClick: () => setShown(new Set([...shown, i])), children: "Show the answer" })] })))] }), _jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "How was it?" }), _jsx("div", { class: "small muted", children: "This sets how many new words the next story has." }), _jsxs("div", { class: "row", style: { gap: 8 }, children: [_jsx("button", { class: "btn ghost grow", style: { paddingInline: 8 }, disabled: busy, onClick: () => finish('easy'), children: "Easy" }), _jsx("button", { class: "btn grow", style: { paddingInline: 8 }, disabled: busy, onClick: () => finish('right'), children: "Just right" }), _jsx("button", { class: "btn ghost grow", style: { paddingInline: 8 }, disabled: busy, onClick: () => finish('hard'), children: "Hard" })] })] })] }));
}
