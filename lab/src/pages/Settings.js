import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useState } from 'preact/hooks';
import { settings, updateSettings, initSettings } from '../ui/state';
import { appearance, setAppearance } from '../ui/appearance';
import { db, deleteEverything, exportAll, importAll } from '../core/db';
import { spendThisCycle, toolSpendThisCycle } from '../core/claude/budget';
import { KeySetup } from './KeySetup';
import { Icon } from '../ui/Icon';
import { SyncCard } from './SyncCard';
import { syncStatus } from '../core/sync';
function Field({ label, hint, children }) {
    return (_jsxs("label", { class: "field", children: [label, children, hint && _jsx("span", { class: "small muted hint", children: hint })] }));
}
export function SettingsPage({ focus }) {
    const s = settings.value;
    // #/settings/anthropic (from a tool's "Set it up") scrolls to that key's card.
    useEffect(() => {
        if (focus)
            requestAnimationFrame(() => document.getElementById(`key-${focus}`)?.scrollIntoView({ block: 'start', behavior: 'smooth' }));
    }, [focus]);
    const [spend, setSpend] = useState(null);
    const [msg, setMsg] = useState('');
    const [sara, setSara] = useState();
    useEffect(() => {
        spendThisCycle(s.monthlyBudgetUsd, s.creditCycleDay).then(setSpend);
    }, [s.monthlyBudgetUsd, s.creditCycleDay]);
    useEffect(() => {
        (async () => {
            const spent = await toolSpendThisCycle('sara', s.creditCycleDay);
            const chats = (await db.sessions.where('tool').equals('sara').toArray()).filter((x) => x.status === 'done');
            const costs = chats.slice(-10).map((x) => x.analysis?.costUsd ?? 0);
            setSara({ spent, chats: chats.length, ...(costs.length ? { perChat: costs.reduce((a, b) => a + b, 0) / costs.length } : {}) });
        })();
    }, [s.creditCycleDay]);
    const doExport = async () => {
        const file = await exportAll();
        const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
        const a = document.createElement('a');
        a.href = URL.createObjectURL(blob);
        a.download = `bolbol-${new Date().toISOString().slice(0, 10)}.json`;
        a.click();
        URL.revokeObjectURL(a.href);
    };
    const doImport = async (f) => {
        if (!f)
            return;
        try {
            const n = await importAll(JSON.parse(await f.text()));
            setMsg(`Imported ${n} rows.`);
        }
        catch (e) {
            setMsg(e instanceof Error ? e.message : 'That file could not be read.');
        }
    };
    const doDelete = async () => {
        const typed = prompt('This deletes all your Bolbol data on this device. Type DELETE to confirm.');
        if (typed !== 'DELETE')
            return;
        await deleteEverything();
        await initSettings();
        setMsg('Everything was deleted.');
    };
    return (_jsxs(_Fragment, { children: [_jsx(KeySetup, { focus: focus }), _jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "Appearance" }), _jsx("div", { class: "seg", role: "tablist", "aria-label": "Appearance", children: ['light', 'dark', 'auto'].map((a) => (_jsx("button", { role: "tab", "aria-selected": appearance.value === a, onClick: () => setAppearance(a), children: a === 'light' ? 'Light' : a === 'dark' ? 'Dark' : 'Auto' }, a))) })] }), _jsxs("a", { class: "card tool ready", href: "#/milestones", children: [_jsx("span", { class: "icon", children: _jsx(Icon, { name: "flag", size: 22 }) }), _jsxs("div", { class: "grow", children: [_jsx("div", { class: "name", children: "Milestones and notifications" }), _jsx("div", { class: "small muted", children: "What to celebrate, and an evening nudge on your phone." })] }), _jsx("span", { class: "go", children: _jsx(Icon, { name: "chevron", size: 20 }) })] }), _jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "Budget" }), spend && (_jsxs("p", { style: { margin: 0 }, class: spend.level === 'ok' ? '' : spend.level === 'warn' ? 'banner' : 'error-box', children: ["$", spend.usd.toFixed(2), " of $", s.monthlyBudgetUsd, " used this credit cycle (forecast $", spend.forecastUsd.toFixed(2), ").", spend.level === 'pause' && ' Extra calls are paused; your daily habits keep working.'] })), _jsxs("div", { class: "row", children: [_jsx("div", { class: "grow", children: _jsx(Field, { label: "Monthly credit (US$)", children: _jsx("input", { type: "number", min: 1, value: s.monthlyBudgetUsd, onChange: (e) => updateSettings({ monthlyBudgetUsd: Number(e.currentTarget.value) || 100 }) }) }) }), _jsx("div", { class: "grow", children: _jsx(Field, { label: "Renews on day", children: _jsx("input", { type: "number", min: 1, max: 28, value: s.creditCycleDay, onChange: (e) => updateSettings({ creditCycleDay: Number(e.currentTarget.value) || 26 }) }) }) })] })] }), _jsxs("section", { class: "card stack", id: "key-sara", children: [_jsx("h2", { children: "Sara Voice" }), sara && (_jsxs("p", { style: { margin: 0 }, class: sara.spent >= s.saraCapUsd ? 'error-box' : sara.spent >= s.saraCapUsd * 0.8 ? 'banner' : 'small muted', children: ["$", sara.spent.toFixed(2), " of your $", s.saraCapUsd, " Sara cap used this credit cycle.", ' ', sara.perChat !== undefined
                                ? `Your chats cost about $${sara.perChat.toFixed(2)} each, so the cap covers about ${Math.max(0, Math.floor((s.saraCapUsd - sara.spent) / Math.max(sara.perChat, 0.01)))} more.`
                                : 'A 15-minute chat is roughly $0.15 to $0.30, so $20 covers a chat most days.', sara.spent >= s.saraCapUsd && ' Sara is paused until the cycle renews, or raise the cap.'] })), _jsx(Field, { label: "Monthly cap for Sara (US$)", hint: "Comes out of the monthly credit above. Sara stops at the cap; the rest of Bolbol keeps working.", children: _jsx("input", { type: "number", min: 0, step: 1, value: s.saraCapUsd, onChange: (e) => updateSettings({ saraCapUsd: Math.max(0, Number(e.currentTarget.value) || 0) }) }) }), _jsxs("label", { class: "row", style: { flexWrap: 'nowrap' }, children: [_jsx("input", { type: "checkbox", checked: s.saraAutoSend, onChange: (e) => updateSettings({ saraAutoSend: e.currentTarget.checked }) }), _jsx("span", { children: "Send what I say straight away (faster). Turn off to check the words first." })] })] }), _jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "Speech" }), _jsx(Field, { label: "Speech-to-text service", hint: "The transcription test will tell you which one hears colloquial Persian best.", children: _jsxs("select", { value: s.transcriber, onChange: (e) => updateSettings({ transcriber: e.currentTarget.value }), children: [_jsx("option", { value: "openai", children: "OpenAI" }), _jsx("option", { value: "azure", children: "Azure Speech" }), _jsx("option", { value: "bridge", children: "Local bridge on my computer" })] }) }), (_jsxs(_Fragment, { children: [_jsx(Field, { label: "Bridge address", hint: "Run lab/bridge on your computer; see its README.", children: _jsx("input", { type: "text", value: s.bridgeUrl, onChange: (e) => updateSettings({ bridgeUrl: e.currentTarget.value.trim() }) }) }), _jsx(Field, { label: "Bridge pairing code", hint: "Printed by the bridge when it starts.", children: _jsx("input", { type: "password", autocomplete: "off", value: s.bridgeToken ?? '', onChange: (e) => updateSettings({ bridgeToken: e.currentTarget.value.trim() || undefined }) }) })] }))] }), _jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "Privacy and study" }), _jsx(Field, { label: "Your friend's name", hint: "Shown in the app only. It's removed before any text goes to Claude.", children: _jsx("input", { type: "text", value: s.friendName ?? '', onChange: (e) => updateSettings({ friendName: e.currentTarget.value.trim() || undefined }) }) }), _jsx(Field, { label: "Other names to hide", hint: "Family and friends, one per line, in Persian and English spellings.", children: _jsx("textarea", { dir: "auto", value: s.redactNames.join('\n'), onChange: (e) => updateSettings({ redactNames: e.currentTarget.value.split('\n').map((x) => x.trim()).filter(Boolean) }) }) }), _jsx(Field, { label: "New cards a day", children: _jsx("input", { type: "number", min: 0, max: 100, value: s.dailyNew, onChange: (e) => updateSettings({ dailyNew: Number(e.currentTarget.value) }) }) }), _jsxs("label", { class: "row", style: { flexWrap: 'nowrap' }, children: [_jsx("input", { type: "checkbox", checked: s.showFinglish, onChange: (e) => updateSettings({ showFinglish: e.currentTarget.checked }) }), _jsxs("span", { children: ["Show Finglish (e.g. ", _jsx("i", { children: "nemidoonam" }), ") under Persian"] })] })] }), _jsx(SyncCard, {}), _jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "Your data" }), _jsx("p", { class: "small muted", style: { margin: 0 }, children: syncStatus.value.state === 'off'
                            ? 'Everything lives on this device. Turn on Sync above, or export a backup now and then.'
                            : 'A copy is kept in your sync account. Delete everything clears this device only; it fills again at the next sync unless you sign out first.' }), _jsxs("div", { class: "row", children: [_jsx("button", { class: "btn", onClick: doExport, children: "Export" }), _jsxs("label", { class: "btn ghost", children: ["Import", _jsx("input", { type: "file", accept: "application/json", hidden: true, onChange: (e) => doImport(e.currentTarget.files?.[0]) })] }), _jsx("button", { class: "btn danger", onClick: doDelete, children: "Delete everything" })] }), msg && _jsx("p", { class: "banner", style: { margin: 0 }, children: msg })] })] }));
}
