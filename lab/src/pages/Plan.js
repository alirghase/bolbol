import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useState } from 'preact/hooks';
import { db, londonDate } from '../core/db';
import { focusCounts } from '../core/plan/focus';
import { INTENSIVE, LIGHT, PHASES, PLACEMENT, WEEKLY, WEEKS, speakShare, total, weekFor } from '../core/plan/plan';
import { toolBySlug } from '../tools/registry';
import { FaText } from '../ui/FaText';
import { Icon } from '../ui/Icon';
import { Mixed } from '../ui/Mixed';
const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];
function toolLink(slug) {
    const t = toolBySlug(slug);
    return t ? { name: t.name, href: t.href ?? `#/tool/${t.slug}` } : null;
}
function short(iso) {
    return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
}
/** Today: this week's focus from the personal plan, today's friend-chat topic and the drill. */
export function WeekCard() {
    const w = weekFor(londonDate());
    if (!w)
        return null;
    const { week, day, upcoming } = w;
    const tool = toolLink(week.tool);
    return (_jsxs("section", { class: "card stack plan-week", "aria-label": "This week's plan", children: [_jsxs("div", { children: [_jsx("div", { class: "overline", children: upcoming ? `Plan starts Monday ${short(week.start)}` : `Week ${week.n} of ${WEEKS.length}` }), _jsx("div", { class: "headline", children: _jsx(Mixed, { text: week.title }) }), week.event && _jsx("div", { class: "small muted", children: _jsx(Mixed, { text: week.event }) })] }), !upcoming && (_jsxs("div", { children: [_jsx("div", { class: "small faint", children: "Today's chat with your friend" }), _jsx("div", { class: "name", children: _jsx(Mixed, { text: week.topics[day] }) })] })), _jsx(Drill, { w: week }), _jsxs("div", { class: "row", style: { gap: 8 }, children: [tool && _jsx("a", { class: "btn sm", href: tool.href, children: tool.name }), _jsx("a", { class: "btn ghost sm", href: "#/plan", children: "Whole plan" })] })] }));
}
function Drill({ w }) {
    return (_jsxs("div", { class: "plan-drill", children: [_jsx("div", { class: "small muted", children: _jsx(Mixed, { text: w.drill.what }) }), _jsx(FaText, { as: "div", class: "plan-fa", children: w.drill.spoken }), _jsx(FaText, { as: "div", class: "small faint", children: w.drill.formal })] }));
}
/** Me: the placement levels now and the June targets. */
export function LevelCard() {
    return (_jsxs("section", { class: "card stack", "aria-label": "Your level", children: [_jsxs("div", { class: "row", style: { justifyContent: 'space-between' }, children: [_jsx("h3", { style: { margin: 0 }, children: "Your level" }), _jsxs("a", { class: "small", href: PLACEMENT.examUrl, target: "_blank", rel: "noopener", children: ["Exam results ", _jsx(Icon, { name: "external", size: 14 })] })] }), _jsxs("table", { class: "levels", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Skill" }), _jsx("th", { children: "Dec 2026" }), _jsx("th", { children: "June goal" })] }) }), _jsx("tbody", { children: PLACEMENT.results.map((r) => (_jsxs("tr", { children: [_jsx("td", { children: r.skill }), _jsx("td", { children: _jsx("b", { children: r.now }) }), _jsx("td", { children: r.target })] }, r.skill))) })] }), _jsx("a", { class: "btn ghost sm", href: "#/plan", style: { justifySelf: 'start' }, children: "Your 26-week plan" })] }));
}
/**
 * Me: the speaking errors the placement exam found, counted from Debrief, Daftar, Fluency Mirror and
 * Verb Coach over the last two weeks against the two before. Down is good.
 */
export function FocusCard() {
    const [rows, setRows] = useState(null);
    useEffect(() => {
        const since = Date.now() - 28 * 86_400_000;
        db.errors.where('at').above(since).toArray().then((es) => setRows(focusCounts(es, Date.now())));
    }, []);
    if (!rows)
        return null;
    const any = rows.some((r) => r.recent || r.before);
    return (_jsxs("section", { class: "card stack", "aria-label": "Speaking errors to fix", children: [_jsxs("div", { children: [_jsx("h3", { style: { margin: 0 }, children: "Errors to fix" }), _jsx("div", { class: "small muted", children: "From the placement exam. Last 2 weeks, with the 2 weeks before." })] }), _jsxs("table", { class: "levels", children: [_jsx("thead", { children: _jsxs("tr", { children: [_jsx("th", { children: "Error" }), _jsx("th", { children: "Now" }), _jsx("th", { children: "Before" })] }) }), _jsx("tbody", { children: rows.map((r) => (_jsxs("tr", { children: [_jsxs("td", { children: [_jsx(Mixed, { text: r.label }), r.week ? _jsxs("span", { class: "small faint", children: [" \u00B7 week ", r.week] }) : null] }), _jsx("td", { class: r.recent < r.before ? 'good' : '', children: _jsx("b", { children: r.recent }) }), _jsx("td", { children: r.before })] }, r.id))) })] }), !any && _jsx("div", { class: "small faint", children: "Debrief a chat or write in Daftar and the counts start here." })] }));
}
function Blocks({ list }) {
    return (_jsx("ul", { class: "plan-daily", children: list.map((d) => _jsxs("li", { children: [_jsxs("b", { children: [d.mins, " min \u00B7 ", d.what, "."] }), " ", _jsx(Mixed, { text: d.how })] }, d.what)) }));
}
/** #/plan: the whole plan, this week open. */
export function PlanPage() {
    const now = weekFor(londonDate());
    return (_jsxs("div", { class: "stack", children: [_jsx(LevelCard, {}), _jsxs("section", { class: "card stack", children: [_jsxs("h3", { style: { margin: 0 }, children: ["Every day: intensive track, ", total(INTENSIVE), " min"] }), _jsxs("div", { class: "small muted", children: ["Persian only from Monday 14 Dec. ", Math.round(speakShare(INTENSIVE) * 100), "% of the time is you speaking."] }), _jsx(Blocks, { list: INTENSIVE }), _jsx("div", { class: "small faint", children: "Every week" }), _jsx("ul", { class: "plan-daily", children: WEEKLY.map((w) => _jsxs("li", { children: [_jsxs("b", { children: [w.what, "."] }), " ", _jsx(Mixed, { text: w.how }), w.link && _jsxs(_Fragment, { children: [" ", _jsx("a", { href: w.link.href, target: "_blank", rel: "noopener", children: w.link.label })] })] }, w.what)) }), _jsxs("details", { children: [_jsx("summary", { class: "small", children: _jsxs("b", { children: ["Short day? The ", total(LIGHT), "-minute fallback"] }) }), _jsx(Blocks, { list: LIGHT })] })] }), PHASES.map((p) => (_jsxs("section", { class: "stack", children: [_jsxs("h3", { class: "section-title", children: ["Phase ", p.n, ": ", p.name, " ", _jsxs("span", { class: "faint", children: ["weeks ", p.weeks] })] }), _jsx("div", { class: "small muted", children: p.aim }), WEEKS.filter((w) => w.phase === p.n).map((w) => {
                        const tool = toolLink(w.tool);
                        return (_jsxs("details", { class: "card plan-item", open: now?.week.n === w.n, children: [_jsxs("summary", { children: [_jsxs("span", { class: "faint", children: ["Week ", w.n, " \u00B7 ", short(w.start)] }), " ", _jsx(Mixed, { text: w.title })] }), _jsxs("div", { class: "stack", style: { marginBlockStart: 12 }, children: [w.event && _jsx("div", { class: "small", children: _jsx("b", { children: _jsx(Mixed, { text: w.event }) }) }), _jsx(Drill, { w: w }), _jsx("div", { class: "small faint", children: w.drill.tr }), _jsxs("div", { children: [_jsx("div", { class: "small faint", children: "Friend-chat topics" }), _jsx("ol", { class: "plan-topics", children: w.topics.map((t, i) => _jsxs("li", { children: [_jsx("span", { class: "faint", children: DAY[i] }), " ", _jsx(Mixed, { text: t })] }, i)) })] }), _jsxs("div", { class: "small", children: [_jsx("b", { children: "Listen:" }), " ", _jsx(Mixed, { text: w.listen })] }), _jsxs("div", { class: "small", children: [_jsx("b", { children: "Write:" }), " ", _jsx(Mixed, { text: w.write })] }), _jsxs("div", { class: "row", style: { gap: 8 }, children: [tool && _jsx("a", { class: "btn sm", href: tool.href, children: tool.name }), w.resource && _jsx("a", { class: "btn ghost sm", href: w.resource.href, target: "_blank", rel: "noopener", children: w.resource.label })] })] })] }, w.n));
                    })] }, p.n)))] }));
}
