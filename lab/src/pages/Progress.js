import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useState } from 'preact/hooks';
import { db, londonDate, metricSeries } from '../core/db';
import { spendThisCycle } from '../core/claude/budget';
import { lastDates, streak } from '../core/metrics/streak';
import { dayFor } from '../core/plan/plan';
import { settings } from '../ui/state';
import { MetricTile } from '../ui/Spark';
import { SectionList } from './ToolList';
import { Icon } from '../ui/Icon';
import { PhraseStats } from './PhraseStats';
import { FocusCard, LevelCard } from './Plan';
/** Me: the few numbers that matter, the habit grid, and settings. */
export function Progress() {
    const [habits, setHabits] = useState([]);
    const [series, setSeries] = useState({});
    const [spend, setSpend] = useState(null);
    useEffect(() => {
        db.habits.toArray().then(setHabits);
        const names = ['verbs.medianMs', 'verbs.accuracy', 'speech.errorsPer100', 'speech.englishPerMin'];
        Promise.all(names.map((n) => metricSeries(n))).then((rs) => setSeries(Object.fromEntries(rs.map((r, i) => [names[i], r.filter((x) => !x.tags?.form).map((x) => x.value)]))));
        spendThisCycle(settings.value.monthlyBudgetUsd, settings.value.creditCycleDay).then(setSpend);
    }, []);
    const today = londonDate();
    const dates = lastDates(today, 14);
    const byDate = new Map(habits.map((h) => [h.date, h.done]));
    const s = streak(habits.filter((h) => Object.keys(h.done).length).map((h) => h.date), today);
    const last = (n) => series[n]?.at(-1);
    const prev = (n) => series[n]?.at(-2);
    return (_jsxs(_Fragment, { children: [_jsx(LevelCard, {}), _jsx(FocusCard, {}), _jsxs("section", { class: "card stack", children: [_jsxs("div", { class: "row", style: { justifyContent: 'space-between' }, children: [_jsx("h3", { style: { margin: 0 }, children: "Last 2 weeks" }), s.days ? _jsxs("span", { class: "small streak", children: [_jsx(Icon, { name: "flame", size: 16 }), s.days, " day", s.days === 1 ? '' : 's'] }) : null] }), _jsx("div", { class: "habit-grid", role: "table", "aria-label": "Your daily hour over the last 14 days", children: dayFor(today).map((h) => (_jsxs("div", { class: "hg-row", role: "row", children: [_jsx("span", { class: "hg-name small", role: "rowheader", children: h.what.split(/[ ,]/)[0] }), dates.map((d) => _jsx("span", { role: "cell", class: byDate.get(d)?.[h.habit] ? 'on' : '', title: `${d} ${h.what}` }, d))] }, h.habit))) })] }), _jsx("h3", { class: "section-title", children: "Phrases" }), _jsx(PhraseStats, {}), _jsx("h3", { class: "section-title", children: "Your numbers" }), _jsxs("section", { class: "stats", children: [_jsx(MetricTile, { label: "Verb answer time", value: last('verbs.medianMs') === undefined ? undefined : last('verbs.medianMs') / 1000, unit: "s", before: prev('verbs.medianMs') === undefined ? undefined : prev('verbs.medianMs') / 1000, series: series['verbs.medianMs']?.slice(-20).map((x) => x / 1000), empty: "Do one Verb Ladder session" }), _jsx(MetricTile, { label: "Verb accuracy", value: last('verbs.accuracy') === undefined ? undefined : last('verbs.accuracy') * 100, unit: "%", lowerIsBetter: false, series: series['verbs.accuracy']?.slice(-20).map((x) => x * 100), empty: "Do one Verb Ladder session" }), _jsx(MetricTile, { label: "Errors per 100 words", value: last('speech.errorsPer100'), before: prev('speech.errorsPer100'), series: series['speech.errorsPer100']?.slice(-20), empty: "Debrief one chat" }), _jsx(MetricTile, { label: "English words a minute", value: last('speech.englishPerMin'), before: prev('speech.englishPerMin'), series: series['speech.englishPerMin']?.slice(-20), empty: "Debrief one call" })] }), _jsx("h3", { class: "section-title", children: "Settings and tools" }), _jsxs("div", { class: "card list", children: [_jsxs("a", { class: "tool ready", href: "#/settings", children: [_jsx("div", { class: "icon", children: _jsx(Icon, { name: "settings" }) }), _jsxs("div", { class: "grow", children: [_jsx("div", { class: "name", children: "Settings" }), _jsxs("div", { class: "small muted", children: ["Keys, speech, names to hide, backup.", spend && ` API credit $${spend.usd.toFixed(2)} of $${settings.value.monthlyBudgetUsd}.`] })] }), _jsx("span", { class: "go", children: _jsx(Icon, { name: "chevron", size: 20 }) })] }), _jsxs("a", { class: "tool ready", href: "#/milestones", children: [_jsx("div", { class: "icon", children: _jsx(Icon, { name: "flag" }) }), _jsxs("div", { class: "grow", children: [_jsx("div", { class: "name", children: "Milestones" }), _jsx("div", { class: "small muted", children: "Checkpoints on the way to your self-tests, and phone notifications." })] }), _jsx("span", { class: "go", children: _jsx(Icon, { name: "chevron", size: 20 }) })] }), _jsx(SectionList, { section: "progress" })] })] }));
}
