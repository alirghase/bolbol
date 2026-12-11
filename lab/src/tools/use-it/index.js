import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useState } from 'preact/hooks';
import { db, metricSeries } from '../../core/db';
import { FaText } from '../../ui/FaText';
import { MetricTile } from '../../ui/Spark';
import { UseItCard } from '../../ui/UseItCard';
const WHERE = { text: 'text', friend: 'friend', journal: 'journal', monologue: 'retelling', sara: 'Sara', other: 'other' };
/** Use-It Tracker page: today's 3, the phrases you've made your own, and the two numbers. */
export function UseIt() {
    const [active, setActive] = useState([]);
    const [usage, setUsage] = useState([]);
    const [hits, setHits] = useState([]);
    const [act, setAct] = useState([]);
    const load = async () => {
        setActive(await db.cards.where('ladder').equals('active').toArray());
        setUsage(await db.usage.toArray());
        const lastPerDay = (rows) => [...new Map(rows.map((r) => [r.tags?.date, r.value])).values()];
        setHits(lastPerDay(await metricSeries('use.dailyHits')));
        setAct(lastPerDay(await metricSeries('use.activePhrases')));
    };
    useEffect(() => { load(); }, []);
    const placesOf = (id) => [...new Set(usage.flatMap((d) => d.uses).filter((u) => u.cardId === id && u.correct !== false).map((u) => WHERE[u.where] ?? u.where))];
    return (_jsxs(_Fragment, { children: [_jsx(UseItCard, { onChange: load }), _jsxs("div", { style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }, children: [_jsx(MetricTile, { label: "Phrases you own", value: act.at(-1) ?? active.length, lowerIsBetter: false, series: act.slice(-30) }), _jsx(MetricTile, { label: "Used today", value: hits.at(-1) ?? 0, unit: "/ 3", lowerIsBetter: false, series: hits.slice(-30) })] }), _jsxs("section", { class: "card stack", children: [_jsxs("h3", { style: { margin: 0 }, children: ["Phrases you own (", active.length, ")"] }), _jsx("p", { class: "small muted", style: { margin: 0 }, children: "A phrase is yours after 3 correct uses in at least 2 places (say, a text and your journal)." }), active.map((c) => (_jsxs("div", { class: "row", style: { flexWrap: 'nowrap', borderBlockStart: '1px solid var(--line)', paddingBlockStart: 6 }, children: [_jsx(FaText, { class: "grow", children: c.fa }), _jsx("span", { class: "small muted", children: placesOf(c.id).join(', ') })] }, c.id)))] })] }));
}
