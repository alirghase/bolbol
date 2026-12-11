import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useState } from 'preact/hooks';
import { db, habitDay, londonDate, setHabit } from '../core/db';
import { lastDates, streak } from '../core/metrics/streak';
import { dayFor, total, INTENSIVE, LIGHT } from '../core/plan/plan';
import { toolBySlug } from '../tools/registry';
import { Mixed } from '../ui/Mixed';
import { Icon } from '../ui/Icon';
import { RelistenCard } from '../ui/RelistenCard';
import { SetupNudge } from './KeySetup';
import { WeekCard } from './Plan';
function hrefOf(b) {
    const t = toolBySlug(b.tool);
    return t?.href ?? `#/tool/${b.tool}`;
}
export function Today() {
    const date = londonDate();
    const [done, setDone] = useState({});
    const [days, setDays] = useState([]);
    // A short day switches to the light hour, for today only (26-week plan: the hour is the fallback).
    const shortKey = `bolbol.short.${date}`;
    const [track, setTrack] = useState(() => (localStorage.getItem(shortKey) ? 'light' : 'intensive'));
    const switchTrack = () => {
        const t = track === 'light' ? 'intensive' : 'light';
        if (t === 'light')
            localStorage.setItem(shortKey, '1');
        else
            localStorage.removeItem(shortKey);
        setTrack(t);
    };
    const load = async () => {
        setDone((await habitDay(date)).done);
        setDays((await db.habits.toArray()).filter((d) => Object.keys(d.done).length).map((d) => d.date));
    };
    useEffect(() => { load(); }, [date]);
    const toggle = async (n) => {
        await setHabit(n, !done[n], date);
        await load();
    };
    // The plan's day (26-week plan): this week's version of each block.
    const hour = dayFor(date, track);
    const count = hour.filter((b) => done[b.habit]).length;
    const s = streak(days, date);
    const next = hour.find((b) => !done[b.habit]);
    const week = lastDates(date, 7);
    const daySet = new Set(days);
    return (_jsx(_Fragment, { children: _jsxs("div", { class: "today-grid", children: [_jsxs("div", { class: "col", children: [_jsx("h3", { class: "section-title", children: "Today" }), _jsxs("section", { class: "card stack", style: { gap: 16 }, children: [_jsxs("div", { class: "today-head", children: [_jsx(Ring, { value: count, max: hour.length }), _jsxs("div", { class: "grow", children: [_jsx("div", { class: "headline", children: count === hour.length ? 'All done today. Lovely.' : count ? `${count} of ${hour.length} done today` : 'Nothing yet today' }), _jsxs("div", { class: "small muted", children: [s.days ? _jsxs("span", { class: "streak", children: [_jsx(Icon, { name: "flame", size: 16 }), s.days, "-day streak"] }) : 'Start a streak today', s.missedYesterday && s.days > (count ? 1 : 0) ? '. You missed yesterday: never miss twice.' : ''] }), _jsx("div", { class: "week", "aria-label": "Last 7 days", children: week.map((d) => _jsx("span", { class: daySet.has(d) ? 'on' : d === date ? 'today' : '', title: d }, d)) })] })] }), next && _jsx(UpNext, { b: next, onDone: () => toggle(next.habit) })] }), _jsxs("div", { class: "row", style: { justifyContent: 'space-between', alignItems: 'baseline' }, children: [_jsxs("h3", { class: "section-title", children: [track === 'light' ? 'Short day' : 'Your day', " ", _jsxs("span", { class: "faint", children: [total(track === 'light' ? LIGHT : INTENSIVE), " min"] })] }), _jsx("button", { class: "btn ghost sm", onClick: switchTrack, children: track === 'light' ? 'Back to the full day' : 'Short day? 1 hour' })] }), _jsx("section", { class: "card list", children: hour.map((b) => (_jsxs("div", { class: `habit${done[b.habit] ? ' done' : ''}`, children: [_jsx("button", { class: "tick", "aria-label": `${b.what}: ${done[b.habit] ? 'done' : 'not done'}`, "aria-pressed": !!done[b.habit], onClick: () => toggle(b.habit), children: done[b.habit] && _jsx(Icon, { name: "check", size: 16 }) }), _jsxs("div", { class: "grow", onClick: () => toggle(b.habit), children: [_jsxs("div", { class: "name", children: [b.what, " ", _jsxs("span", { class: "small faint", children: [b.mins, " min"] })] }), _jsx("div", { class: "small muted", children: _jsx(Mixed, { text: b.detail }) })] }), _jsx("a", { class: "open", href: hrefOf(b), "aria-label": `Open ${toolBySlug(b.tool)?.name ?? b.what}`, children: _jsx(Icon, { name: b.tool, size: 20 }) })] }, b.habit))) })] }), _jsxs("div", { class: "col", children: [_jsx(WeekCard, {}), _jsx(SetupNudge, {}), _jsx(RelistenCard, {})] })] }) }));
}
/** The next block of the day, as one line with a small Start and Done . */
function UpNext({ b, onDone }) {
    return (_jsxs("div", { class: "up-next", children: [_jsxs("div", { class: "grow", children: [_jsxs("div", { class: "overline", children: ["Up next \u00B7 ", b.mins, " min"] }), _jsx("div", { class: "name", children: b.what })] }), _jsxs("div", { class: "row", style: { flexWrap: 'nowrap', gap: 8 }, children: [_jsx("button", { class: "btn ghost sm", onClick: onDone, children: "Done" }), _jsx("a", { class: "btn sm", href: hrefOf(b), children: "Start" })] })] }));
}
function Ring({ value, max }) {
    const r = 26;
    const c = 2 * Math.PI * r;
    return (_jsxs("svg", { class: "ring", width: "64", height: "64", viewBox: "0 0 64 64", role: "img", "aria-label": `${value} of ${max}`, style: { flex: 'none' }, children: [_jsx("circle", { cx: "32", cy: "32", r: r, fill: "none", stroke: "var(--surface-2)", "stroke-width": "6" }), value > 0 && _jsx("circle", { class: "val", cx: "32", cy: "32", r: r, fill: "none", stroke: "var(--success)", "stroke-width": "6", "stroke-linecap": "round", "stroke-dasharray": `${(value / max) * c} ${c}`, transform: "rotate(-90 32 32)" }), _jsxs("text", { x: "32", y: "38", "text-anchor": "middle", "font-weight": "650", "font-size": "18", fill: "var(--ink)", style: { fontVariantNumeric: 'tabular-nums' }, children: [value, _jsxs("tspan", { "font-size": "12", fill: "var(--ink-3)", children: ["/", max] })] })] }));
}
