import { jsx as _jsx, jsxs as _jsxs } from "preact/jsx-runtime";
import { useEffect, useState } from 'preact/hooks';
import { Icon } from '../ui/Icon';
import { REPO_URL, toolBySlug } from '../tools/registry';
/**
 * Built tools, by slug, loaded on first visit so each tool's code (and data such as the verb
 * table) stays out of the start-up bundle. A tool is added here in the PR that builds it.
 */
const BUILT = {
    'transcribe-test': () => import('../tools/transcribe-test').then((m) => m.TranscribeTest),
    debrief: () => import('../tools/debrief').then((m) => m.Debrief),
    'verb-ladder': () => import('../tools/verb-ladder').then((m) => m.VerbLadder),
    daftar: () => import('../tools/daftar').then((m) => m.Daftar),
    'use-it': () => import('../tools/use-it').then((m) => m.UseIt),
    mine: () => import('../tools/mine').then((m) => m.Mine),
    mirror: () => import('../tools/mirror').then((m) => m.Mirror),
    reader: () => import('../tools/reader').then((m) => m.GradedReader),
    'popup-reader': () => import('../tools/popup-reader').then((m) => m.PopupReader),
    register: () => import('../tools/register').then((m) => m.RegisterSwitcher),
    'clip-miner': () => import('../tools/clip-miner').then((m) => m.ClipMiner),
    listening: () => import('../tools/listening').then((m) => m.Listening),
    sara: () => import('../tools/sara').then((m) => m.Sara),
};
function Lazy({ slug, sub }) {
    const [C, setC] = useState(null);
    useEffect(() => {
        setC(null);
        BUILT[slug]().then((c) => setC({ c }), (e) => setC({ error: e instanceof Error ? e.message : String(e) }));
    }, [slug]);
    if (!C)
        return _jsx("p", { class: "muted", children: "Loading\u2026" });
    if ('error' in C)
        return _jsxs("div", { class: "card error-box", children: ["Couldn't load this tool. Check your connection and ", _jsx("a", { href: "", onClick: () => location.reload(), children: "reload" }), "."] });
    return _jsx(C.c, { sub: sub });
}
/** Shown for a brick that isn't built yet: what it will do, the number it moves, and its spec. */
export function ToolPage({ slug, sub }) {
    const t = toolBySlug(slug);
    if (!t)
        return _jsxs("div", { class: "card", children: ["There's no tool called \u201C", slug, "\u201D. ", _jsx("a", { href: "#/today", children: "Back to Today" })] });
    if (BUILT[slug] && t.status === 'ready')
        return _jsx(Lazy, { slug: slug, sub: sub });
    return (_jsxs("section", { class: "card stack", children: [_jsxs("div", { class: "row", children: [_jsx("div", { class: "icon", children: _jsx(Icon, { name: t.slug }) }), _jsxs("div", { class: "grow", children: [_jsx("h2", { style: { margin: 0 }, children: t.name }), t.fa && _jsx("div", { class: "fa muted", children: t.fa })] })] }), _jsx("p", { style: { margin: 0 }, children: t.blurb }), t.habit && _jsxs("p", { class: "small muted", style: { margin: 0 }, children: ["Daily habit ", t.habit] }), t.metric && _jsxs("p", { class: "small", style: { margin: 0 }, children: [_jsx("b", { children: "The number it moves:" }), " ", t.metric] }), _jsxs("div", { class: "banner", children: [t.status === 'next' ? 'Being built now, in ' : 'Coming in ', t.phase, "."] }), t.spec && _jsx("a", { href: `${REPO_URL}/blob/main/docs/tools/${t.spec}`, target: "_blank", rel: "noopener", children: "Read the spec" })] }));
}
