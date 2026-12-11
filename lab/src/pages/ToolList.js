import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { londonDate } from '../core/db';
import { dayFor, WEEKS, weekFor } from '../core/plan/plan';
import { SECTIONS, TOOLS } from '../tools/registry';
import { FaText } from '../ui/FaText';
import { Icon } from '../ui/Icon';
/** A tool row. `inList` drops the card chrome so several rows share one card (design.md §6). */
export function ToolCard({ t, compact, inList }) {
    const href = t.href ?? `#/tool/${t.slug}`;
    return (_jsxs("a", { class: `${inList ? '' : 'card '}tool ${t.status}${compact ? ' compact' : ''}`, href: href, children: [_jsx("div", { class: "icon", children: _jsx(Icon, { name: t.slug }) }), _jsxs("div", { class: "grow", children: [_jsxs("div", { class: "row", style: { gap: 8 }, children: [_jsx("span", { class: "name", children: t.name }), t.fa && _jsx(FaText, { class: "muted", children: t.fa })] }), !compact && _jsx("div", { class: "small muted", children: t.blurb })] }), t.status === 'ready' && _jsx("span", { class: "go", children: _jsx(Icon, { name: "chevron", size: 20 }) })] }));
}
/**
 * The tools the plan uses now: every tool in today's blocks, Verb Coach (Memorise), Sara (Drill), and this week's tool.
 * Everything else is folded into More tools with the week it's next needed (focus mode, D-35).
 */
export function planTools(date) {
    const w = weekFor(date);
    const now = new Set([...dayFor(date).map((b) => b.tool), ...dayFor(date, 'light').map((b) => b.tool), 'verb-ladder', 'sara']);
    if (w && !w.upcoming)
        now.add(w.week.tool);
    const from = w && !w.upcoming ? w.week.n : 1;
    const nextWeek = new Map();
    for (const wk of WEEKS)
        if (wk.n >= from && !nextWeek.has(wk.tool))
            nextWeek.set(wk.tool, wk.n);
    return { now, nextWeek };
}
/** Practice: what the plan uses now, grouped; the other built tools and what's coming are folded away. */
export function Practice() {
    const { now, nextWeek } = planTools(londonDate());
    const ready = TOOLS.filter((t) => t.status === 'ready' && t.tab !== 'progress');
    const inPlan = ready.filter((t) => now.has(t.slug));
    const more = ready.filter((t) => !now.has(t.slug));
    const later = TOOLS.filter((t) => t.status !== 'ready');
    return (_jsxs(_Fragment, { children: [SECTIONS.filter((s) => s.id !== 'progress').map((s) => {
                const ts = inPlan.filter((t) => t.tab === s.id);
                if (!ts.length)
                    return null;
                return (_jsxs("section", { class: "stack", style: { gap: 8 }, children: [_jsx("h3", { class: "section-title", children: s.title }), _jsx("div", { class: "card list", children: ts.map((t) => _jsx(ToolCard, { t: t, inList: true }, t.slug)) })] }, s.id));
            }), more.length > 0 && _jsxs(_Fragment, { children: [_jsxs("h3", { class: "section-title", children: ["More tools ", _jsx("span", { class: "faint", children: "for later weeks" })] }), _jsxs("details", { class: "card", children: [_jsxs("summary", { children: [_jsxs("b", { children: [more.length, " more tools"] }), " ", _jsx("span", { class: "small faint", children: "not in today's plan" })] }), _jsx("div", { class: "list", style: { marginBlockStart: 8 }, children: more.map((t) => (_jsxs("div", { class: "row", style: { flexWrap: 'nowrap' }, children: [_jsx("div", { class: "grow", children: _jsx(ToolCard, { t: t, compact: true, inList: true }) }), nextWeek.has(t.slug) && _jsxs("span", { class: "pill small", children: ["Week ", nextWeek.get(t.slug)] })] }, t.slug))) })] })] }), _jsx("h3", { class: "section-title", children: "Coming next" }), _jsxs("details", { class: "card", children: [_jsxs("summary", { children: [_jsxs("b", { children: [later.length, " more tools"] }), " ", _jsx("span", { class: "small faint", children: "built one at a time" })] }), _jsx("div", { class: "stack", style: { marginBlockStart: 14, gap: 4 }, children: later.map((t) => (_jsxs("a", { class: "row small", href: `#/tool/${t.slug}`, style: { flexWrap: 'nowrap', color: 'inherit', textDecoration: 'none', minBlockSize: 40 }, children: [_jsx("span", { class: "faint", style: { display: 'grid' }, children: _jsx(Icon, { name: t.slug, size: 20 }) }), _jsx("span", { class: "grow", children: t.name }), _jsx("span", { class: `pill ${t.status}`, children: t.status === 'next' ? 'Building now' : t.phase })] }, t.slug))) })] })] }));
}
export function SectionList({ section }) {
    return _jsx(_Fragment, { children: TOOLS.filter((t) => t.tab === section).map((t) => _jsx(ToolCard, { t: t, inList: true }, t.slug)) });
}
