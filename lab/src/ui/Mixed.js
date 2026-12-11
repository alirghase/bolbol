import { jsx as _jsx, Fragment as _Fragment } from "preact/jsx-runtime";
/**
 * An English line with Persian bits in it (rules, hints). Each Persian run gets its own
 * isolated <bdi lang="fa"> so punctuation and brackets around it stay in place (CLAUDE.md, rule 4).
 */
const RUN = /([؀-ۿ‌][؀-ۿ‌\s،؛؟]*[؀-ۿ‌]|[؀-ۿ])/g;
export function Mixed({ text }) {
    const parts = text.split(RUN);
    return _jsx(_Fragment, { children: parts.map((p, i) => (i % 2 ? _jsx("bdi", { lang: "fa", class: "fa", children: p }, i) : p)) });
}
