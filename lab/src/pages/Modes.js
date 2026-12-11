import { jsx as _jsx, jsxs as _jsxs } from "preact/jsx-runtime";
import { toolBySlug } from '../tools/registry';
import { FaText } from '../ui/FaText';
import { Icon } from '../ui/Icon';
export const MODES = [
    { id: 'phrases', name: 'Phrases', fa: 'هزار جمله', line: 'Everyday phrases, say and grade', icon: 'phrases', tools: ['phrases'] },
    { id: 'mining', name: 'Sentence mining', fa: 'شکار جمله', line: 'Catch real lines from Majid and clips', icon: 'mine', tools: ['mine', 'clip-miner', 'majid'] },
    { id: 'verbs', name: 'Verbs', fa: 'نردبان فعل', line: 'Fast spoken conjugation', icon: 'verb-ladder', tools: ['verb-ladder'] },
    { id: 'speaking', name: 'Speaking', fa: 'حرف زدن', line: 'Talk out loud and get fixes', icon: 'speak', tools: ['mirror', 'debrief', 'sara'] },
];
export function Modes() {
    return (_jsx("section", { class: "modes", "aria-label": "Modes", children: MODES.map((m) => {
            const ready = m.tools.map((s) => toolBySlug(s)).find((t) => t?.status === 'ready');
            const first = m.tools.map((s) => toolBySlug(s)).find(Boolean);
            const href = ready ? ready.href ?? `#/tool/${ready.slug}` : `#/tool/${first?.slug ?? ''}`;
            return (_jsxs("a", { class: `mode mode-${m.id}${ready ? '' : ' soon'}`, href: href, children: [_jsxs("div", { class: "mode-top", children: [_jsx("span", { class: "mode-icon", children: _jsx(Icon, { name: m.icon, size: 24 }) }), _jsx(FaText, { as: "div", class: "mode-fa", children: m.fa })] }), _jsxs("div", { class: "mode-name", children: [m.name, !ready && _jsx("span", { class: "mode-soon", children: "Soon" })] }), _jsx("div", { class: "mode-line", children: m.line })] }, m.id));
        }) }));
}
