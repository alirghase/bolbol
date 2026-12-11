import { jsx as _jsx, jsxs as _jsxs } from "preact/jsx-runtime";
import { useEffect, useState } from 'preact/hooks';
import { londonDate } from '../core/db';
import { FaText } from './FaText';
import { Icon } from './Icon';
import { settings } from './state';
// Loaded on first use: it reads Persian 1000's files with zod, which the start-up bundle doesn't need.
const lib = () => import('../core/srs/useit-today');
const PLACES = [
    { id: 'text', label: 'In a text' },
    { id: 'friend', label: 'With my friend' },
    { id: 'other', label: 'Somewhere else' },
];
function hear(text) {
    if (typeof speechSynthesis === 'undefined')
        return;
    const v = speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith('fa'));
    if (!v)
        return;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v;
    u.lang = v.lang;
    speechSynthesis.speak(u);
}
/** Today's 3 phrases: say or write each one for real today (habit 3). Used on Today and the Use-It page. */
export function UseItCard({ onChange }) {
    const [phrases, setPhrases] = useState(null);
    const [asking, setAsking] = useState(null);
    const [copied, setCopied] = useState(null);
    const load = async () => setPhrases((await (await lib()).todaysThree(londonDate())).phrases);
    useEffect(() => { load(); }, []);
    if (!phrases)
        return null;
    const used = phrases.filter((p) => p.used).length;
    const tick = async (id, where) => {
        await (await lib()).recordUses([{ cardId: id, where, auto: false, correct: true }]);
        setAsking(null);
        await load();
        onChange?.();
    };
    return (_jsxs("section", { class: "card stack", children: [_jsxs("div", { class: "row", style: { justifyContent: 'space-between' }, children: [_jsx("h3", { style: { margin: 0 }, children: "Today's 3 phrases" }), _jsxs("span", { class: `pill ${used ? 'ready' : 'planned'}`, children: [used, " of 3 used"] })] }), !phrases.length && _jsx("p", { class: "small muted", style: { margin: 0 }, children: "Review a few phrases in the Phrase deck first, and they'll show up here." }), _jsx("p", { class: "small muted", style: { margin: 0 }, children: "Use each one for real today: in a chat, a call or your journal. Debrief and Daftar spot them for you." }), phrases.map((p) => (_jsxs("div", { class: "stack", style: { gap: 8, borderBlockStart: '1px solid var(--hairline)', paddingBlockStart: 14 }, children: [_jsxs("div", { class: "row", style: { flexWrap: 'nowrap', alignItems: 'flex-start' }, children: [_jsxs("div", { class: "grow", children: [_jsx(FaText, { as: "div", class: `phrase${p.used ? ' faint' : ''}`, children: p.fa }), _jsx("div", { class: "small muted", children: p.en }), settings.value.showFinglish && p.tr && _jsx("div", { class: "small muted", children: _jsx("i", { children: p.tr }) })] }), p.used && _jsx("span", { class: "used", "aria-label": "Used", children: _jsx(Icon, { name: "check", size: 16 }) })] }), asking === p.id ? (_jsx("div", { class: "row small", children: PLACES.map((x) => _jsx("button", { class: "btn ghost sm", onClick: () => tick(p.id, x.id), children: x.label }, x.id)) })) : (_jsxs("div", { class: "row small", style: { gap: 6 }, children: [_jsx("button", { class: "btn ghost sm", onClick: () => hear(p.fa), "aria-label": "Hear it", children: _jsx(Icon, { name: "listening", size: 18 }) }), _jsx("button", { class: "btn ghost sm", onClick: async () => { await navigator.clipboard?.writeText(p.fa); setCopied(p.id); setTimeout(() => setCopied(null), 1500); }, children: copied === p.id ? 'Copied' : 'Copy' }), !p.used && _jsx("button", { class: "btn ghost sm", onClick: async () => { await (await lib()).swap(p.id); await load(); }, children: "Swap" }), !p.used && _jsx("button", { class: "btn sm", style: { marginInlineStart: 'auto' }, onClick: () => setAsking(p.id), children: "I used it" })] }))] }, p.id)))] }));
}
