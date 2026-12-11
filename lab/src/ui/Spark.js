import { jsx as _jsx, Fragment as _Fragment, jsxs as _jsxs } from "preact/jsx-runtime";
/** A tiny sparkline (inline SVG). uPlot comes with the Error Dashboard; this keeps tools light. */
export function Spark({ values, color = 'var(--lapis)', height = 36, width = 120 }) {
    if (values.length < 2)
        return null;
    const min = Math.min(...values);
    const max = Math.max(...values);
    const span = max - min || 1;
    const pts = values.map((v, i) => `${(i / (values.length - 1)) * width},${height - 4 - ((v - min) / span) * (height - 8)}`).join(' ');
    return (_jsx("svg", { width: width, height: height, viewBox: `0 0 ${width} ${height}`, "aria-hidden": "true", style: { overflow: 'visible' }, children: _jsx("polyline", { points: pts, fill: "none", stroke: color, "stroke-width": "2", "stroke-linejoin": "round", "stroke-linecap": "round" }) }));
}
export function MetricTile({ label, value, unit, before, lowerIsBetter = true, series, empty }) {
    const better = value !== undefined && before !== undefined && (lowerIsBetter ? value < before : value > before);
    const worse = value !== undefined && before !== undefined && (lowerIsBetter ? value > before : value < before);
    return (_jsxs("div", { class: "card stat", children: [_jsx("div", { class: "overline", children: label }), value === undefined ? (_jsxs(_Fragment, { children: [_jsx("div", { class: "num faint", children: "\u2013" }), _jsx("div", { class: "empty", children: empty ?? 'No data yet' })] })) : (_jsxs("div", { class: "num", children: [Number.isInteger(value) ? value : value.toFixed(value < 10 ? 1 : 0), unit && _jsx("span", { class: "unit", children: unit })] })), before !== undefined && value !== undefined && (_jsxs("div", { class: "small", style: { color: better ? 'var(--success)' : worse ? 'var(--danger)' : 'var(--ink-3)' }, children: [better ? '↓' : worse ? '↑' : '=', " from ", before.toFixed(1)] })), series && _jsx(Spark, { values: series, color: "var(--accent)" })] }));
}
