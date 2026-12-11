import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useMemo, useState } from 'preact/hooks';
import { db, metricSeries } from '../../core/db';
import { knownShare, layout, loadClassifier } from '../../core/read';
import { settings } from '../../ui/state';
import { go } from '../../ui/router';
import { ReadText } from '../../ui/ReadText';
import { GlossSheet } from '../../ui/GlossSheet';
import { MetricTile } from '../../ui/Spark';
import { SAMPLE, addLookup, checkText, createRead, finishRead, popupSessions, prefetchOnce, st, textOf } from './logic';
const DRAFT = 'bolbol-popup-draft';
export function PopupReader({ sub }) {
    return sub ? _jsx(Reader, { id: sub }) : _jsx(Home, {});
}
function Home() {
    const [text, setText] = useState(() => localStorage.getItem(DRAFT) ?? '');
    const [title, setTitle] = useState('');
    const [url, setUrl] = useState('');
    const [problem, setProblem] = useState();
    const [past, setPast] = useState([]);
    const [series, setSeries] = useState([]);
    useEffect(() => {
        popupSessions().then(setPast);
        metricSeries('read.lookupsPer100').then((r) => setSeries(r.map((x) => x.value)));
    }, []);
    const open = async () => {
        const why = checkText(text);
        setProblem(why);
        if (why)
            return;
        const s = await createRead({ text, title, url });
        localStorage.removeItem(DRAFT);
        go(`/tool/popup-reader/${s.id}`);
    };
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsxs("div", { children: [_jsx("h2", { style: { margin: 0 }, children: "Read anything" }), _jsx("p", { class: "muted", style: { marginBlock: '4px 0' }, children: "Paste Persian from anywhere: BBC Persian, a post, a page. Tap any word for its meaning here, its vowels, its parts and how a Tehrani would say it." })] }), _jsx("textarea", { dir: "rtl", lang: "fa", class: "fa", style: { minBlockSize: 150 }, placeholder: "\u0645\u062A\u0646 \u0641\u0627\u0631\u0633\u06CC \u0631\u0627 \u0627\u06CC\u0646\u062C\u0627 \u0628\u06AF\u0630\u0627\u0631\u06CC\u062F\u2026", value: text, onInput: (e) => { setText(e.currentTarget.value); localStorage.setItem(DRAFT, e.currentTarget.value); } }), _jsx("input", { type: "text", placeholder: "Title (optional)", value: title, onInput: (e) => setTitle(e.currentTarget.value) }), _jsx("input", { type: "url", inputMode: "url", placeholder: "Link to the original (optional)", value: url, onInput: (e) => setUrl(e.currentTarget.value) }), problem && _jsx("div", { class: "error-box", children: problem }), _jsx("button", { class: "btn", disabled: !text.trim(), onClick: open, children: "Read it" }), _jsxs("div", { class: "row small muted", style: { justifyContent: 'space-between' }, children: [_jsx("span", { children: "The text stays on this phone. Only words you don't know go to Claude." }), !text.trim() && _jsx("button", { class: "btn ghost sm", onClick: () => setText(SAMPLE), children: "Try a sample" })] })] }), _jsx(MetricTile, { label: "Lookups per 100 words", value: series.at(-1), before: series.at(-2), series: series.slice(-20), empty: "Read one text to see how often you reach for help. The aim is under 3." }), past.length > 0 && (_jsx("section", { class: "card list", children: past.slice(0, 12).map((s) => (_jsx("a", { class: "tool ready", href: `#/tool/popup-reader/${s.id}`, children: _jsxs("div", { class: "grow", children: [_jsx("bdi", { dir: "auto", class: "name", children: st(s).title }), _jsxs("div", { class: "small muted", children: [st(s).words, " words \u00B7 ", st(s).lookups.length, " lookups", st(s).doneAt ? '' : ' · unfinished'] })] }) }))) }))] }));
}
function Reader({ id }) {
    const [s, setS] = useState();
    const [text, setText] = useState('');
    const [c, setC] = useState();
    const [active, setActive] = useState();
    const [bump, setBump] = useState(0);
    useEffect(() => {
        (async () => {
            const row = await db.sessions.get(id);
            if (!row) {
                setS(null);
                return;
            }
            setS(row);
            const t = await textOf(row);
            setText(t);
            const cl = await loadClassifier();
            setC(cl);
            if (navigator.onLine)
                prefetchOnce(row, t, cl, settings.value).then(setS);
        })();
    }, [id]);
    const view = useMemo(() => (c ? layout(text, c) : undefined), [text, c, bump]);
    if (s === undefined || (s && !view))
        return _jsx("p", { class: "muted", children: "Loading\u2026" });
    if (s === null || !view)
        return _jsxs("div", { class: "card", children: ["This text is gone. ", _jsx("a", { href: "#/tool/popup-reader", children: "Paste a new one" })] });
    const state = st(s);
    const unknown = view.words.length ? Math.round(100 * (1 - knownShare(view.words))) : 0;
    const tap = async (w) => {
        setActive(w);
        setS(await addLookup(s, w.id));
    };
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsxs("div", { class: "row", style: { justifyContent: 'space-between' }, children: [_jsx("bdi", { dir: "auto", style: { fontWeight: 650 }, children: state.title }), state.url && _jsx("a", { class: "small", href: state.url, target: "_blank", rel: "noopener", children: "Original" })] }), _jsxs("div", { class: "read-stats", children: [_jsxs("span", { children: [_jsx("b", { children: view.words.length }), " words"] }), _jsxs("span", { children: [_jsxs("b", { children: [unknown, "%"] }), " new to you"] }), _jsxs("span", { children: [_jsx("b", { children: state.lookups.length }), " lookups"] })] }), _jsx(ReadText, { paragraphs: view.paragraphs, onTap: tap, active: active?.id, big: true }), _jsx("div", { class: "small faint", children: "Underlined: new to you. Dotted: words you're learning. Tap any word." })] }), state.doneAt ? (_jsxs("section", { class: "card stack", children: [_jsx("h2", { style: { margin: 0 }, children: "Read" }), _jsxs("div", { class: "muted", children: [state.lookups.length, " lookups in ", view.words.length, " words: ", (Math.round((1000 * state.lookups.length) / Math.max(1, view.words.length)) / 10).toFixed(1), " per 100. Now read it aloud once, the Tehrani way."] }), _jsx("a", { class: "btn ghost", href: "#/tool/popup-reader", children: "Read something else" })] })) : (_jsx("button", { class: "btn", onClick: async () => setS(await finishRead(s)), children: "Done reading" })), active && (_jsx(GlossSheet, { word: active, prefetched: state.glosses[active.id], ctx: { tool: 'popup-reader', sentence: view.sentences[active.sentence] ?? '', ...(c?.lex ? { lex: c.lex } : {}), sessionId: s.id, title: state.title, ...(state.url ? { url: state.url } : {}) }, onClose: () => setActive(undefined), onKnown: () => { loadClassifier().then((cl) => { setC(cl); setBump(bump + 1); }); } }))] }));
}
