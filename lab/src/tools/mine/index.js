import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useRef, useState } from 'preact/hooks';
import { db } from '../../core/db';
import { estimateUsd } from '../../core/claude/models';
import { dueCards } from '../../core/srs/review';
import { settings } from '../../ui/state';
import { go } from '../../ui/router';
import { FaText } from '../../ui/FaText';
import { MAX_MINE, SAMPLE, checkText, closeEmpty, clozeForms, clozeParts, createMine, decide, finishPicking, glossAndSave, mineSessions, openWords, review, saveReviewRound, } from './logic';
// Tokens from the redesign first, today's theme as the fallback, so this screen fits either.
const ACCENT = 'var(--accent, var(--lapis))';
const ACCENT_SOFT = 'var(--accent-soft, var(--lapis-soft))';
const DRAFT = 'bolbol-mine-draft';
export function Mine({ sub }) {
    if (sub === 'review')
        return _jsx(Review, {});
    return sub ? _jsx(SessionView, { id: sub }) : _jsx(Home, {});
}
function hear(text) {
    if (typeof speechSynthesis === 'undefined')
        return;
    const v = speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith('fa'));
    if (!v)
        return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v;
    u.lang = v.lang;
    speechSynthesis.speak(u);
}
/** A sentence with some words picked out: marked (new words) or blanked (cloze). */
function Sentence({ parts, blank, big }) {
    return (_jsx(FaText, { as: "p", class: big ? 'big-fa' : undefined, children: parts.map((p) => (!p.gap ? p.text : blank
            ? _jsx("span", { style: { display: 'inline-block', minInlineSize: '3.5em', borderBlockEnd: `2px solid ${ACCENT}`, marginInline: 2 }, "aria-label": "blank", children: "\u00A0" })
            : _jsx("mark", { style: { background: ACCENT_SOFT, color: 'inherit', borderRadius: 6, paddingInline: 3 }, children: p.text }))) }));
}
function Home() {
    const [text, setText] = useState(() => localStorage.getItem(DRAFT) ?? '');
    const [title, setTitle] = useState('');
    const [url, setUrl] = useState('');
    const [problem, setProblem] = useState();
    const [busy, setBusy] = useState(false);
    const [due, setDue] = useState(null);
    const [total, setTotal] = useState(0);
    const [past, setPast] = useState([]);
    useEffect(() => {
        dueCards('mine').then((c) => setDue(c.length));
        db.cards.where('source.tool').equals('mine').count().then(setTotal);
        mineSessions().then(setPast);
    }, []);
    const find = async () => {
        const why = checkText(text);
        setProblem(why);
        if (why)
            return;
        setBusy(true);
        const s = await createMine({ text, title, url });
        localStorage.removeItem(DRAFT);
        go(`/tool/mine/${s.id}`);
    };
    return (_jsxs(_Fragment, { children: [total > 0 && (_jsxs("section", { class: "card row", children: [_jsxs("div", { class: "grow", children: [_jsx("div", { style: { fontWeight: 800 }, children: due ? `${due} sentence${due === 1 ? '' : 's'} to review` : 'All caught up' }), _jsxs("div", { class: "small muted", children: [total, " mined so far"] })] }), _jsx("a", { class: "btn", href: "#/tool/mine/review", "aria-disabled": !due, children: "Review" })] })), _jsxs("section", { class: "card stack", children: [_jsxs("div", { children: [_jsx("h2", { style: { margin: 0 }, children: "Mine sentences" }), _jsx("p", { class: "muted", style: { marginBlock: '4px 0' }, children: "Paste Persian you came across: a video's transcript, a post, an article, a chat. Bolbol finds the sentences with just one word you don't know yet. Those are the easiest to learn from." })] }), _jsx("textarea", { dir: "rtl", lang: "fa", class: "fa", style: { minBlockSize: 160 }, placeholder: "\u0645\u062A\u0646 \u0641\u0627\u0631\u0633\u06CC \u0631\u0648 \u0627\u06CC\u0646\u062C\u0627 \u0628\u0630\u0627\u0631\u2026", value: text, onInput: (e) => { setText(e.currentTarget.value); localStorage.setItem(DRAFT, e.currentTarget.value); } }), _jsx("input", { type: "text", placeholder: "Where it's from (optional), e.g. Majid, lesson 12", value: title, onInput: (e) => setTitle(e.currentTarget.value) }), _jsx("input", { type: "text", inputMode: "url", placeholder: "Link to the original (optional)", value: url, onInput: (e) => setUrl(e.currentTarget.value) }), problem && _jsx("div", { class: "error-box", children: problem }), _jsx("button", { class: "btn", disabled: busy || !text.trim(), onClick: find, children: busy ? 'Looking…' : 'Find sentences' }), _jsxs("div", { class: "row small muted", style: { justifyContent: 'space-between' }, children: [_jsx("span", { children: "The text stays on this phone." }), !text.trim() && _jsx("button", { class: "btn ghost", style: { padding: '4px 10px' }, onClick: () => setText(SAMPLE), children: "Try a sample" })] })] }), past.length > 0 && (_jsxs("section", { class: "card stack", children: [_jsx("h3", { style: { margin: 0 }, children: "Past hauls" }), past.slice(0, 10).map((s) => {
                        const st = s.analysis;
                        return (_jsxs("a", { href: `#/tool/mine/${s.id}`, class: "row", style: { textDecoration: 'none', color: 'inherit' }, children: [_jsx("bdi", { dir: "auto", class: "grow", children: st.title }), _jsx("span", { class: "small muted", children: st.stage === 'done' ? `${st.cardIds.length} cards` : 'unfinished' })] }));
                    })] }))] }));
}
function SessionView({ id }) {
    const [s, setS] = useState(undefined);
    useEffect(() => { db.sessions.get(id).then((r) => setS(r ?? null)); }, [id]);
    if (s === undefined)
        return _jsx("p", { class: "muted", children: "Loading\u2026" });
    if (s === null)
        return _jsxs("div", { class: "card", children: ["This haul is gone. ", _jsx("a", { href: "#/tool/mine", children: "Mine something new" })] });
    const st = s.analysis;
    if (st.stage === 'picking')
        return _jsx(Picking, { s: s, onChange: setS });
    if (st.stage === 'glossing')
        return _jsx(Glossing, { s: s, onChange: setS });
    return _jsx(Done, { s: s, onChange: setS });
}
function Picking({ s, onChange }) {
    const st = s.analysis;
    const item = st.items[st.at];
    const open = openWords(st, st.at);
    // One new word: it's picked already. Several: tap the ones you don't know; the rest count as known.
    const fresh = () => new Set(open.length === 1 ? [open[0].key] : []);
    const [on, setOn] = useState(fresh);
    const [busy, setBusy] = useState(false);
    useEffect(() => setOn(fresh()), [st.at]);
    const chosen = open.filter((w) => on.has(w.key));
    const act = async (d) => {
        setBusy(true);
        onChange(await decide(s, d));
        setBusy(false);
    };
    const toggle = (k) => {
        const n = new Set(on);
        if (n.has(k))
            n.delete(k);
        else
            n.add(k);
        setOn(n);
    };
    return (_jsxs(_Fragment, { children: [_jsxs("div", { class: "row small muted", style: { justifyContent: 'space-between' }, children: [_jsxs("span", { children: ["Sentence ", st.at + 1, " of ", st.items.length] }), _jsxs("span", { children: [st.picks.length, " of ", MAX_MINE, " mined"] })] }), _jsx("div", { style: { blockSize: 6, borderRadius: 3, background: 'var(--line)' }, children: _jsx("div", { style: { blockSize: 6, borderRadius: 3, background: ACCENT, inlineSize: `${(100 * st.picks.length) / MAX_MINE}%` } }) }), _jsxs("section", { class: "card stack", children: [_jsx(Sentence, { parts: clozeParts(item.fa, open.map((w) => w.form)), big: true }), _jsx("div", { class: "small muted", children: open.length === 1 ? 'Tap the word if you already know it.' : "Tap the words you don't know. The rest count as known." }), _jsx("div", { class: "row", style: { flexWrap: 'wrap', gap: 8 }, children: open.map((w) => (_jsx("button", { class: "btn ghost", "aria-pressed": on.has(w.key), onClick: () => toggle(w.key), style: on.has(w.key) ? { padding: '6px 12px', background: ACCENT_SOFT, borderColor: ACCENT } : { padding: '6px 12px' }, children: _jsx(FaText, { children: w.form }) }))) }), _jsx("button", { class: "btn", disabled: busy || !chosen.length, onClick: () => act({ kind: 'mine', targets: chosen.map((w) => w.key) }), children: chosen.length ? `Mine it (${chosen.length} new word${chosen.length === 1 ? '' : 's'})` : 'Mine it' }), _jsxs("div", { class: "row", style: { gap: 8 }, children: [_jsx("button", { class: "btn ghost grow", disabled: busy, onClick: () => act({ kind: 'known' }), children: "I know these" }), _jsx("button", { class: "btn ghost grow", disabled: busy, onClick: () => act({ kind: 'skip' }), children: "Skip" })] })] }), _jsx("button", { class: "btn ghost", disabled: busy, onClick: async () => onChange(await finishPicking(s)), children: st.picks.length ? `Finish with ${st.picks.length}` : 'Stop here' })] }));
}
function Glossing({ s, onChange }) {
    const st = s.analysis;
    const [busy, setBusy] = useState(false);
    const hasKey = !!settings.value.keys.anthropic;
    const run = async () => {
        setBusy(true);
        onChange(await glossAndSave(s, settings.value));
        setBusy(false);
    };
    const started = useRef(false);
    useEffect(() => {
        if (hasKey && !st.error && !started.current) {
            started.current = true;
            run();
        }
    }, []);
    return (_jsxs("section", { class: "card stack", children: [_jsxs("h2", { style: { margin: 0 }, children: [st.picks.length, " sentence", st.picks.length === 1 ? '' : 's', " mined"] }), !hasKey ? (_jsxs(_Fragment, { children: [_jsx("p", { style: { margin: 0 }, children: "Translating them and glossing the new words needs your Anthropic key. Your picks are saved: come back after adding it." }), _jsx("a", { class: "btn", href: "#/settings", children: "Add it in Settings" })] })) : st.error && !busy ? (_jsxs(_Fragment, { children: [_jsxs("div", { class: "error-box", children: ["Couldn't make the cards: ", st.error] }), _jsx("button", { class: "btn", onClick: run, children: "Try again" })] })) : (_jsxs("p", { class: "muted", style: { margin: 0 }, children: ["Translating and glossing\u2026 (about $", estimateUsd('extract', 3000, 1500).toFixed(3), ")"] }))] }));
}
function Done({ s, onChange }) {
    const st = s.analysis;
    const [cards, setCards] = useState([]);
    useEffect(() => {
        db.cards.bulkGet(st.cardIds).then((r) => setCards(r.filter((c) => !!c)));
        if (s.status !== 'done')
            closeEmpty(s).then(onChange);
    }, [s.id]);
    const remove = async (id) => {
        await db.cards.delete(id);
        setCards(cards.filter((c) => c.id !== id));
    };
    const words = st.picks.reduce((n, p) => n + p.targets.length, 0);
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsx("h2", { style: { margin: 0 }, children: cards.length ? `${cards.length} new card${cards.length === 1 ? '' : 's'}` : 'Nothing new to mine' }), _jsxs("div", { class: "muted", children: ["You knew ", Math.round(st.coverage * 100), "% of the words in \u201C", _jsx("bdi", { dir: "auto", children: st.title }), "\u201D.", words > 0 && ` ${words} new word${words === 1 ? '' : 's'} to learn.`, st.markedKnown > 0 && ` ${st.markedKnown} marked as known, so they won't come up again.`, st.knownAll > 0 && ` ${st.knownAll} sentence${st.knownAll === 1 ? ' was' : 's were'} all known.`, st.tooHard > 0 && ` ${st.tooHard} had more than 3 new words and were left out.`] }), cards.length > 0 && _jsx("a", { class: "btn", href: "#/tool/mine/review", children: "Review them now" }), _jsx("a", { class: "btn ghost", href: "#/tool/mine", children: "Mine more" }), st.url && _jsx("a", { class: "small", href: st.url, target: "_blank", rel: "noopener", children: "Open the original" })] }), cards.map((c) => (_jsxs("section", { class: "card stack", style: { gap: 4 }, children: [_jsx(Sentence, { parts: clozeParts(c.fa, clozeForms(c)) }), _jsx("div", { children: c.en }), c.note && _jsx("div", { class: "small muted", children: c.note }), c.formal && _jsxs("div", { class: "small muted", children: ["Written: ", _jsx(FaText, { children: c.formal })] }), settings.value.showFinglish && c.tr && _jsx("div", { class: "small muted", children: _jsx("i", { children: c.tr }) }), _jsx("button", { class: "btn ghost", style: { padding: '4px 10px', alignSelf: 'flex-start' }, onClick: () => remove(c.id), children: "Remove" })] })))] }));
}
const GRADES = [
    { g: 1, label: 'Again' }, { g: 2, label: 'Hard' }, { g: 3, label: 'Good' }, { g: 4, label: 'Easy' },
];
function Review() {
    const [queue, setQueue] = useState(null);
    const [shown, setShown] = useState(false);
    const [grades, setGrades] = useState([]);
    const [busy, setBusy] = useState(false);
    const [retried, setRetried] = useState(new Set());
    const t0 = useRef(Date.now());
    useEffect(() => { dueCards('mine').then(setQueue); }, []);
    useEffect(() => { t0.current = Date.now(); setShown(false); }, [queue?.[0]?.id]);
    if (!queue)
        return _jsx("p", { class: "muted", children: "Loading\u2026" });
    const c = queue[0];
    if (!c) {
        const right = grades.filter((g) => g > 1).length;
        return (_jsxs("section", { class: "card stack", children: [_jsx("h2", { style: { margin: 0 }, children: grades.length ? `${grades.length} reviewed` : 'Nothing due' }), grades.length > 0 && _jsxs("div", { class: "muted", children: ["You recalled ", right, " of ", grades.length, "."] }), _jsx("a", { class: "btn", href: "#/tool/mine", children: "Mine more sentences" })] }));
    }
    const grade = async (g) => {
        setBusy(true);
        const next = await review(c, g, Date.now() - t0.current);
        const all = [...grades, g];
        setGrades(all);
        // A missed sentence comes back once at the end of this round, like a missed verb in the ladder.
        const rest = queue.slice(1);
        const again = g === 1 && !retried.has(c.id);
        if (again)
            setRetried(new Set([...retried, c.id]));
        const q = again ? [...rest, next] : rest;
        if (!q.length)
            await saveReviewRound(all);
        setQueue(q);
        setShown(false);
        setBusy(false);
    };
    const forms = clozeForms(c);
    return (_jsxs(_Fragment, { children: [_jsxs("div", { class: "row small muted", style: { justifyContent: 'space-between' }, children: [_jsxs("span", { children: [queue.length, " to go"] }), _jsxs("span", { children: [grades.length, " done"] })] }), _jsxs("section", { class: "card stack", children: [_jsx(Sentence, { parts: clozeParts(c.fa, forms), blank: !shown, big: true }), _jsx("div", { class: "muted", children: c.en }), !shown ? (_jsx("button", { class: "btn", onClick: () => { setShown(true); hear(c.fa); }, children: "Show" })) : (_jsxs(_Fragment, { children: [c.note && _jsx("div", { style: { fontWeight: 700 }, children: c.note }), c.formal && _jsxs("div", { class: "small muted", children: ["Written: ", _jsx(FaText, { children: c.formal })] }), settings.value.showFinglish && c.tr && _jsx("div", { class: "small muted", children: _jsx("i", { children: c.tr }) }), _jsx("button", { class: "btn ghost", style: { padding: '4px 10px', alignSelf: 'flex-start' }, onClick: () => hear(c.fa), children: "Hear it" }), _jsx("div", { class: "row", style: { gap: 6 }, children: GRADES.map((x) => (_jsx("button", { class: `btn${x.g === 3 ? '' : ' ghost'} grow`, style: { paddingInline: 4 }, disabled: busy, onClick: () => grade(x.g), children: x.label }))) })] }))] }), c.source.url && _jsxs("a", { class: "small", href: c.source.url, target: "_blank", rel: "noopener", children: ["From: ", c.source.note ?? 'the original'] })] }));
}
