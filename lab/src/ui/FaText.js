import { jsx as _jsx } from "preact/jsx-runtime";
/** Wrap every Persian run: sets dir="rtl", lang="fa" and the Persian font (CLAUDE.md, rule 4). */
export function FaText({ children, as = 'span', class: cls, style }) {
    const Tag = as;
    return (_jsx(Tag, { dir: "rtl", lang: "fa", class: `fa${cls ? ` ${cls}` : ''}`, style: style, children: children }));
}
