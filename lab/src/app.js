import { jsx as _jsx, jsxs as _jsxs } from "preact/jsx-runtime";
import { route } from './ui/router';
import { TABS, tabOf, toolBySlug } from './tools/registry';
import { Today } from './pages/Today';
import { Practice } from './pages/ToolList';
import { ToolPage } from './pages/ToolPage';
import { SettingsPage } from './pages/Settings';
import { Progress } from './pages/Progress';
import { MilestonesPage } from './pages/Milestones';
import { PlanPage } from './pages/Plan';
import { Celebrate } from './ui/Celebrate';
import { FaText } from './ui/FaText';
import { Icon } from './ui/Icon';
import { Bird } from './ui/Bird';
import { syncTick } from './core/sync';
function resolve(path) {
    const [, a = 'today', b = '', ...rest] = path.split('/');
    const c = rest.join('/'); // a tool's own sub-route, e.g. <id> or <id>/relisten
    if (a === 'tool') {
        const t = toolBySlug(b);
        return { tab: tabOf(t), title: t?.name ?? 'Not found', fa: t?.fa, body: _jsx(ToolPage, { slug: b, sub: c }) };
    }
    if (a === 'milestones')
        return { tab: 'me', title: 'Milestones', fa: 'دستاوردها', body: _jsx(MilestonesPage, {}) };
    if (a === 'plan')
        return { tab: 'me', title: 'Your plan', fa: 'برنامه', body: _jsx(PlanPage, {}) };
    if (a === 'settings')
        return { tab: 'me', title: 'Settings', fa: 'تنظیمات', body: _jsx(SettingsPage, { focus: b }) };
    // Old links (#/study, #/speak, #/listen, #/progress) still land somewhere sensible.
    const alias = { study: 'practice', speak: 'practice', listen: 'practice', progress: 'me' };
    const tab = (TABS.find((t) => t.id === a)?.id ?? alias[a] ?? 'today');
    const info = TABS.find((t) => t.id === tab);
    const body = tab === 'today' ? _jsx(Today, {}) : tab === 'me' ? _jsx(Progress, {}) : _jsx(Practice, {});
    return { tab, title: tab === 'today' ? 'Bolbol' : info.title, fa: tab === 'today' ? 'بلبل' : info.fa, body };
}
/** A quiet line under the title: the London date and a nudge toward June 2027. */
function greeting() {
    const d = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
    return `${d} · fluent by June 2027`;
}
export function App() {
    const { tab, title, fa, body } = resolve(route.value);
    const parts = route.value.split('/');
    const back = parts[1] === 'tool' ? (parts[3] ? `#/tool/${parts[2]}` : `#/${tab}`) : parts[1] === 'settings' || parts[1] === 'milestones' || parts[1] === 'plan' ? '#/me' : undefined;
    return (_jsxs("div", { class: "app", children: [_jsxs("header", { class: `top${back ? ' sub' : ''}`, children: [back && (_jsx("div", { class: "top-links", children: _jsxs("a", { class: "back", href: back, children: [_jsx(Icon, { name: "back", size: 22 }), "Back"] }) })), _jsxs("div", { class: "title-row", children: [tab === 'today' && title === 'Bolbol' && !back && _jsx(Bird, {}), _jsxs("h1", { children: [title, " ", fa && _jsx(FaText, { children: fa })] }), !route.value.startsWith('/settings') && _jsx("a", { class: "icon-btn", href: "#/settings", "aria-label": "Settings", children: _jsx(Icon, { name: "settings", size: 20 }) })] }), tab === 'today' && title === 'Bolbol' && _jsx("p", { children: greeting() })] }), _jsx("main", { class: tab === 'today' && !back ? 'wide' : undefined, children: body }, parts[1] === 'tool' || parts[1] === 'settings' ? route.value : `${route.value}#${syncTick.value}`), _jsx("nav", { class: "tabs", "aria-label": "Main", children: _jsx("div", { class: "inner", children: TABS.map((t) => (_jsxs("a", { href: `#/${t.id}`, "aria-current": t.id === tab ? 'page' : undefined, children: [_jsx("span", { class: "i", children: _jsx(Icon, { name: t.id, size: 22 }) }), t.label] }))) }) }), _jsx(Celebrate, {})] }));
}
