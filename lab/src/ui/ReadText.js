import { jsx as _jsx, jsxs as _jsxs } from "preact/jsx-runtime";
/**
 * A text where every Persian word is a tap target (`<FaText tap>` in the specs): known words plain,
 * seen words dotted, unknown words underlined in saffron, target words in the accent colour.
 */
export function ReadText({ paragraphs, onTap, active, aside, big }) {
    return (_jsx("div", { class: `read-text${big ? ' big' : ''}`, dir: "rtl", lang: "fa", children: paragraphs.map((p, i) => (_jsxs("div", { class: "read-para", children: [_jsx("p", { class: "fa", children: p.sentences.map((s) => (_jsx("span", { class: "read-sentence", children: s.parts.map((x) => typeof x === 'string' ? x : (_jsx("button", { type: "button", class: `w w-${x.state}`, "aria-pressed": active === x.id, onClick: () => onTap(x), children: x.text }))) }))) }), aside?.(i)] }))) }));
}
