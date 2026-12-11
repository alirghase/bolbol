import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useState } from 'preact/hooks';
import { ALL_STEPS, FAMILIES, formatMeasure, nextStep } from '../core/milestones/defs';
import { cancel, newTopic, NUDGE_IDS, publish } from '../core/notify/ntfy';
import { Bird } from '../ui/Bird';
import { Icon } from '../ui/Icon';
import { appLink, checkNow, measures, milestoneSettings, notifySettings, syncNudge } from '../ui/milestones';
import { updateSettings } from '../ui/state';
export const FAMILY_ICON = {
    streak: 'flame', phrases: 'phrases', used: 'use-it', verbs: 'verb-ladder', pace: 'speak', speaking: 'mirror', writing: 'daftar', tests: 'flag',
};
const NTFY_APP = 'https://apps.apple.com/gb/app/ntfy/id1625396347';
function when(at) {
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short' }).format(at);
}
/** Milestones: what you've reached, what's next in each family, and how you're told about it. */
export function MilestonesPage() {
    useEffect(() => { void checkNow(); }, []);
    const m = measures.value;
    const ms = milestoneSettings();
    const reached = ms.reached;
    const off = ms.off;
    const count = ALL_STEPS.filter((s) => reached[s.id]).length;
    const latest = ALL_STEPS.filter((s) => reached[s.id]).sort((a, b) => reached[b.id] - reached[a.id])[0];
    const toggle = (id, on) => updateSettings({ milestones: { ...ms, reached, off: on ? off.filter((x) => x !== id) : [...off, id] } });
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card ms-hero", children: [_jsx(Bird, { size: 64 }), _jsxs("div", { class: "grow", children: [_jsx("div", { class: "headline", children: count ? `${count} of ${ALL_STEPS.length} milestones reached` : 'Your first milestone is close' }), _jsx("div", { class: "small muted", children: latest ? `Latest: ${latest.title}, ${when(reached[latest.id])}.` : 'Tick one habit today: a 3-day streak is the first one.' })] })] }), _jsxs("h3", { class: "section-title", children: ["On the way ", _jsx("span", { class: "faint", children: "lined up with your self-tests" })] }), _jsx("section", { class: "card list", children: FAMILIES.filter((f) => !off.includes(f.id)).map((f) => _jsx(FamilyRow, { id: f.id, m: m, reached: reached }, f.id)) }), _jsx(NotifyCard, {}), _jsx("h3", { class: "section-title", children: "What to celebrate" }), _jsx("section", { class: "card stack", style: { gap: 4 }, children: FAMILIES.map((f) => (_jsxs("label", { class: "switch-row", children: [_jsx("input", { type: "checkbox", checked: !off.includes(f.id), onChange: (e) => toggle(f.id, e.currentTarget.checked) }), _jsxs("span", { class: "grow", children: [_jsx("span", { style: { fontWeight: 600 }, children: f.name }), _jsx("span", { class: "small muted", style: { display: 'block' }, children: f.blurb })] })] }, f.id))) })] }));
}
function FamilyRow({ id, m, reached }) {
    const f = FAMILIES.find((x) => x.id === id);
    const next = m ? nextStep(id, m, reached) : undefined;
    const done = f.steps.filter((s) => reached[s.id]);
    const value = id === 'tests' ? undefined : m?.[id];
    return (_jsxs("div", { class: "ms-row", children: [_jsxs("div", { class: "head", children: [_jsx("span", { class: "icon", children: _jsx(Icon, { name: FAMILY_ICON[id], size: 22 }) }), _jsxs("div", { class: "grow", children: [_jsx("div", { class: "name", children: f.name }), _jsxs("div", { class: "small muted", children: [id === 'tests'
                                        ? `${done.length} of 4 passed`
                                        : `Now ${formatMeasure(id, value)}`, next ? ` · next: ${next.step.title}` : ' · all reached'] })] })] }), next && id !== 'tests' && (_jsx("div", { class: "bar", role: "progressbar", "aria-label": `${f.name}: progress to ${next.step.title}`, "aria-valuemin": 0, "aria-valuemax": 100, "aria-valuenow": Math.round(next.progress * 100), children: _jsx("span", { style: { inlineSize: `${Math.round(next.progress * 100)}%` } }) })), done.length > 0 && (_jsx("div", { class: "chips", children: done.map((s) => _jsxs("span", { class: "chip", title: `Reached ${when(reached[s.id])}`, children: [_jsx(Icon, { name: "check", size: 14 }), s.title] }, s.id)) }))] }));
}
/** Phone notifications through the free ntfy app (D-31): set up, test, nudge time, turn off. */
function NotifyCard() {
    const n = notifySettings();
    const [msg, setMsg] = useState(null);
    const [busy, setBusy] = useState(false);
    const set = async (patch, resync = false) => {
        await updateSettings({ notify: { ...notifySettings(), ...patch } });
        if (resync)
            await syncNudge();
    };
    const test = async () => {
        setBusy(true);
        try {
            await publish(notifySettings(), { title: 'Bolbol · سلام!', body: 'Phone notifications work. Milestones and the evening nudge will arrive here.', click: appLink('/milestones') });
            setMsg({ ok: true, text: 'Sent. It should be on your phone within a few seconds.' });
        }
        catch (e) {
            setMsg({ ok: false, text: e instanceof Error ? `${e.message} Check you're online and try again.` : 'Could not reach ntfy. Try again.' });
        }
        finally {
            setBusy(false);
        }
    };
    const turnOff = async () => {
        const cur = notifySettings();
        try {
            for (const id of NUDGE_IDS)
                await cancel(cur, id);
        }
        catch { /* offline: the queued nudges simply arrive once more */ }
        await updateSettings({ notify: { ...cur, topic: undefined, scheduled: [] } });
        setMsg(null);
    };
    const copy = async () => {
        try {
            await navigator.clipboard.writeText(n.topic ?? '');
            setMsg({ ok: true, text: 'Topic copied.' });
        }
        catch { /* the topic text is selectable */ }
    };
    const queued = (n.scheduled ?? [])[0];
    return (_jsxs(_Fragment, { children: [_jsxs("h3", { class: "section-title", children: ["On your phone ", _jsx("span", { class: "faint", children: "optional" })] }), _jsx("section", { class: "card stack", children: !n.topic ? (_jsxs(_Fragment, { children: [_jsxs("p", { class: "muted", style: { margin: 0 }, children: ["Get a notification when you reach a milestone, and a gentle nudge in the evening if you haven't done anything yet that day. It uses ", _jsx("b", { children: "ntfy" }), ", a free notification app, because Bolbol has no server of its own and your progress stays on this phone."] }), _jsx("button", { class: "btn", onClick: () => set({ topic: newTopic() }, true), children: "Set up phone notifications" })] })) : (_jsxs(_Fragment, { children: [_jsxs("ol", { class: "steps", children: [_jsxs("li", { children: ["Install the free ", _jsx("a", { href: NTFY_APP, target: "_blank", rel: "noopener", children: "ntfy app" }), " and allow notifications."] }), _jsxs("li", { children: ["In ntfy, tap ", _jsx("b", { children: "+" }), ", paste this topic and tap ", _jsx("b", { children: "Subscribe" }), ". Keep it to yourself: anyone with it could read your nudges."] })] }), _jsxs("div", { class: "row", style: { flexWrap: 'nowrap' }, children: [_jsx("div", { class: "topic grow", children: n.topic }), _jsx("button", { class: "btn ghost sm", onClick: copy, children: "Copy" })] }), _jsx("button", { class: "btn ghost", disabled: busy, onClick: test, children: busy ? 'Sending…' : 'Send a test' }), msg && _jsx("p", { class: msg.ok ? 'ok-box' : 'error-box', style: { margin: 0 }, role: "status", children: msg.text }), _jsx("hr", {}), _jsxs("label", { class: "switch-row", children: [_jsx("input", { type: "checkbox", checked: n.milestones, onChange: (e) => set({ milestones: e.currentTarget.checked }) }), _jsx("span", { class: "grow", children: "Tell me when I reach a milestone" })] }), n.milestones && (_jsxs("label", { class: "switch-row", children: [_jsx("input", { type: "checkbox", checked: n.details, onChange: (e) => set({ details: e.currentTarget.checked }) }), _jsxs("span", { class: "grow", children: ["Say which milestone", _jsx("span", { class: "small muted", style: { display: 'block' }, children: "Off: the notification only says you reached one. On: it names it, so ntfy's server sees that line." })] })] })), _jsxs("label", { class: "switch-row", children: [_jsx("input", { type: "checkbox", checked: n.nudge, onChange: (e) => set({ nudge: e.currentTarget.checked }, true) }), _jsxs("span", { class: "grow", children: ["Evening nudge if nothing's ticked", _jsx("span", { class: "small muted", style: { display: 'block' }, children: n.nudge && queued ? `Next one queued for ${new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'long', hour: 'numeric', minute: '2-digit', hour12: true }).format(queued)}; it's cancelled as soon as you tick a habit.` : 'Never miss twice.' })] })] }), n.nudge && (_jsxs("label", { class: "field", children: ["Nudge time (UK)", _jsx("input", { type: "time", value: n.nudgeTime, onChange: (e) => e.currentTarget.value && set({ nudgeTime: e.currentTarget.value }, true) })] })), _jsx("p", { class: "small muted", style: { margin: 0 }, children: "ntfy.sh only ever sees this topic and the message text, never your phrases, recordings or numbers. The nudge is queued there in advance, which is how it reaches you when Bolbol is closed." }), _jsx("button", { class: "btn ghost", onClick: turnOff, children: "Turn off phone notifications" })] })) })] }));
}
