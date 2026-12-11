import { jsx as _jsx, jsxs as _jsxs } from "preact/jsx-runtime";
import { useEffect, useState } from 'preact/hooks';
import { loadP1000, p1000Progress } from '../core/srs/p1000';
import { PhraseAudio } from './PhraseAudio';
import { deckStats, isCore } from '../core/srs/p1000-stats';
const BANDS = [
    { key: 'fresh', label: 'New', color: 'var(--surface-2)' },
    { key: 'learning', label: 'Learning', color: 'var(--danger)' },
    { key: 'young', label: 'Young', color: 'var(--warning)' },
    { key: 'mature', label: 'Mature', color: 'var(--success)' },
];
const LAST = [
    { key: 'again', label: 'Again', tone: 'danger' },
    { key: 'hard', label: 'Hard', tone: 'warning' },
    { key: 'good', label: 'Good', tone: 'accent' },
    { key: 'easy', label: 'Easy', tone: 'success' },
];
/** Me tab: where the Persian 1000 phrases stand, Anki-style (new, learning, young, mature) and how each was last answered. */
export function PhraseStats() {
    const [s, setS] = useState(null);
    const [core, setCore] = useState(null);
    const [failed, setFailed] = useState(false);
    useEffect(() => {
        loadP1000().then((ps) => {
            const prog = p1000Progress();
            setS(deckStats(ps.map((p) => p.id), prog));
            // The 754-phrase core set (ids c-…): the June goal is every one mastered (goals.md).
            setCore(deckStats(ps.filter((p) => isCore(p.id)).map((p) => p.id), prog));
        }).catch(() => setFailed(true));
    }, []);
    if (failed)
        return _jsx("section", { class: "card small muted", children: "Couldn\u2019t load the phrase deck. Check your connection and reopen this tab." });
    if (!s)
        return _jsx("section", { class: "card small muted", children: "Loading the phrase deck\u2026" });
    const started = s.total - s.fresh;
    const answered = s.last.again + s.last.hard + s.last.good + s.last.easy;
    return (_jsxs("section", { class: "card stack phrase-stats", children: [_jsxs("div", { class: "row", style: { justifyContent: 'space-between', alignItems: 'baseline' }, children: [_jsx("h3", { style: { margin: 0 }, children: "Phrase deck" }), _jsxs("span", { class: "small muted", children: [started.toLocaleString(), " of ", s.total.toLocaleString(), " started"] })] }), core && core.total > 0 && (_jsxs("div", { class: "ps-core", "aria-label": "Core set", children: [_jsxs("div", { class: "row", style: { justifyContent: 'space-between', alignItems: 'baseline' }, children: [_jsx("span", { class: "name", children: "Core set" }), _jsxs("span", { class: "small", children: [_jsx("b", { children: core.mature }), " mastered \u00B7 ", _jsx("b", { children: core.young + core.mature }), " known ", _jsxs("span", { class: "muted", children: ["of ", core.total] })] })] }), _jsxs("div", { class: "ps-bar", role: "img", "aria-label": `${core.mature} mastered, ${core.young} known, ${core.learning} learning of ${core.total} core phrases`, children: [core.mature > 0 && _jsx("span", { style: { flexGrow: core.mature, background: 'var(--success)' } }), core.young > 0 && _jsx("span", { style: { flexGrow: core.young, background: 'var(--warning)' } }), core.learning > 0 && _jsx("span", { style: { flexGrow: core.learning, background: 'var(--danger)' } }), core.fresh > 0 && _jsx("span", { style: { flexGrow: core.fresh, background: 'var(--surface-2)' } })] }), _jsxs("div", { class: "small faint", children: ["June goal: all ", core.total, " mastered. Known = remembered; mastered = remembered 21 days or more."] })] })), _jsx("div", { class: "overline", children: "Whole deck" }), _jsx("div", { class: "ps-bar", role: "img", "aria-label": BANDS.map((b) => `${s[b.key]} ${b.label.toLowerCase()}`).join(', '), children: BANDS.map((b) => s[b.key] > 0 && _jsx("span", { style: { flexGrow: s[b.key], background: b.color } }, b.key)) }), _jsx("div", { class: "ps-legend", children: BANDS.map((b) => (_jsxs("div", { children: [_jsx("b", { children: s[b.key].toLocaleString() }), _jsxs("span", { class: "muted lbl", children: [_jsx("span", { class: "dot", style: { background: b.color } }), b.label] })] }, b.key))) }), _jsxs("div", { children: [_jsx("div", { class: "overline", style: { marginBlockEnd: 6 }, children: "Last answer" }), answered ? (_jsx("div", { class: "ps-last", children: LAST.map((x) => _jsxs("div", { class: `tone-${x.tone}`, children: [_jsx("b", { children: s.last[x.key] }), _jsx("span", { children: x.label })] }, x.key)) })) : _jsx("div", { class: "small muted", children: "Shows after your first review with the new scheduler." })] }), _jsxs("div", { class: "row", style: { justifyContent: 'space-between' }, children: [_jsxs("div", { class: "small", children: [_jsx("b", { children: s.dueToday }), " due today ", _jsxs("span", { class: "muted", children: ["\u00B7 ", s.dueTomorrow, " tomorrow"] })] }), _jsx("a", { class: "btn sm", href: "phrases/", children: "Review" })] }), _jsx(PhraseAudio, {}), _jsx("div", { class: "small faint", children: "Young means remembered for under 21 days; mature means 21 days or more." })] }));
}
