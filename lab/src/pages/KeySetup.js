import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useState } from 'preact/hooks';
import { settings, updateSettings } from '../ui/state';
import { Icon } from '../ui/Icon';
import { checkAnthropicKey } from '../core/claude/client';
import { checkAzureKey, checkOpenAIKey, cleanRegion } from '../core/speech';
export function keyStatus(k, s = settings.value) {
    const has = k === 'azureSpeech' ? !!s.keys.azureSpeech?.key : !!s.keys[k];
    if (!has)
        return 'missing';
    const c = s.keyChecks?.[k];
    return !c ? 'untested' : c.ok ? 'ok' : 'bad';
}
const PILL = {
    missing: ['planned', 'Not added'], untested: ['next', 'Not tested'], ok: ['ready', 'Working'], bad: ['bad', 'Needs a look'],
};
function Pill({ status }) {
    const [cls, text] = PILL[status];
    return _jsx("span", { class: `pill ${cls}`, children: text });
}
function setCheck(k, c) {
    updateSettings({ keyChecks: { ...settings.value.keyChecks, [k]: c } });
}
function Ext({ href, children }) {
    return _jsx("a", { href: href, target: "_blank", rel: "noopener", children: children });
}
/** What each key switches on, as a checklist at the top of Settings. */
function Overview() {
    const s = settings.value;
    const claude = keyStatus('anthropic', s);
    const azure = keyStatus('azureSpeech', s);
    const openai = keyStatus('openai', s);
    const both = [azure, openai];
    const stt = both.includes('ok') ? 'ok' : both.includes('bad') ? 'bad' : both.includes('untested') ? 'untested' : 'missing';
    const rows = [
        ['debrief', 'Corrections', 'Debrief, Daftar and Speaking fixes. Claude key.', claude],
        ['mirror', 'Speed and pauses', 'Measured in Speaking mode. Azure key.', azure],
        ['transcribe-test', 'Hearing recordings', 'Your recordings as text. Azure or OpenAI key.', stt],
    ];
    const done = rows.filter((r) => r[3] === 'ok').length;
    return (_jsxs("section", { class: "card stack", id: "keys", children: [_jsx("h2", { children: "Switch on the AI" }), _jsxs("p", { class: "small muted", style: { margin: 0 }, children: [done === 3 ? 'Everything is switched on.' : `${done} of 3 switched on. Paste each key once, below, and tap Test.`, ' ', "Keys stay in this browser and are only sent to their own company."] }), _jsx("div", { children: rows.map(([icon, name, what, st]) => (_jsxs("div", { class: "key-row", children: [_jsx("span", { class: "icon", style: { background: 'var(--accent-soft)', color: 'var(--accent)' }, children: _jsx(Icon, { name: icon, size: 22 }) }), _jsxs("div", { class: "grow", children: [_jsx("div", { class: "name", children: name }), _jsx("div", { class: "small muted", children: what })] }), _jsx(Pill, { status: st })] }, name))) })] }));
}
function KeyCard(p) {
    const s = settings.value;
    const [busy, setBusy] = useState(false);
    const status = keyStatus(p.k, s);
    const check = s.keyChecks?.[p.k];
    const test = async () => {
        setBusy(true);
        try {
            setCheck(p.k, await p.onTest());
        }
        finally {
            setBusy(false);
        }
    };
    return (_jsxs("section", { class: "card stack", id: `key-${p.k}`, children: [_jsxs("div", { class: "row", style: { justifyContent: 'space-between', flexWrap: 'nowrap' }, children: [_jsx("h2", { style: { margin: 0 }, children: p.title }), _jsx(Pill, { status: status })] }), _jsx("p", { class: "small muted", style: { margin: 0 }, children: p.unlocks }), _jsxs("details", { open: p.open, children: [_jsxs("summary", { children: [_jsx("b", { children: "How to get it" }), " ", _jsx("span", { class: "small muted", children: p.time })] }), _jsx("ol", { class: "steps", style: { marginBlockStart: 10 }, children: p.steps })] }), p.fields, _jsx("div", { class: "row", children: _jsxs("button", { class: "btn ghost", onClick: test, disabled: busy || status === 'missing', "aria-busy": busy, children: [_jsx(Icon, { name: "check", size: 18 }), " ", busy ? 'Testing…' : 'Test key'] }) }), check && !busy && _jsx("p", { class: check.ok ? 'ok-box' : 'error-box', role: "status", style: { margin: 0 }, children: check.message })] }));
}
/** The key setup flow: what each key unlocks, plain steps to get it, and a Test button. */
export function KeySetup({ focus }) {
    const s = settings.value;
    const setKey = (k, v) => {
        const val = v.trim() || undefined;
        if (val === s.keys[k])
            return;
        updateSettings({ keys: { ...settings.value.keys, [k]: val }, keyChecks: { ...settings.value.keyChecks, [k]: undefined } });
    };
    const setAzure = (patch) => {
        const cur = settings.value.keys.azureSpeech ?? { key: '', region: 'uksouth' };
        const next = { ...cur, ...patch };
        if (next.key === cur.key && next.region === cur.region)
            return;
        updateSettings({
            keys: { ...settings.value.keys, azureSpeech: next.key ? next : undefined },
            keyChecks: { ...settings.value.keyChecks, azureSpeech: undefined },
        });
    };
    const testAzure = async () => {
        const a = settings.value.keys.azureSpeech;
        const r = await checkAzureKey(a?.key ?? '', a?.region ?? '');
        // With no OpenAI key, Azure is the only transcriber, so make it the default.
        if (r.ok && !settings.value.keys.openai && settings.value.transcriber === 'openai')
            await updateSettings({ transcriber: 'azure' });
        return r;
    };
    const firstMissing = ['anthropic', 'azureSpeech', 'openai'].find((k) => keyStatus(k, s) !== 'ok');
    return (_jsxs(_Fragment, { children: [_jsx(Overview, {}), _jsx(KeyCard, { k: "anthropic", title: "Claude key", time: "about 5 minutes", open: focus === 'anthropic' || (firstMissing === 'anthropic' && !s.keys.anthropic), unlocks: "Switches on corrections in Debrief, Daftar and Speaking. Paid from your Max plan's $100 monthly API credit; Bolbol pauses extras at 90%.", onTest: () => checkAnthropicKey(settings.value.keys.anthropic ?? '', settings.value), steps: _jsxs(_Fragment, { children: [_jsxs("li", { children: ["Open ", _jsx(Ext, { href: "https://console.anthropic.com", children: "console.anthropic.com" }), " and sign in with the same email as your Claude Max plan."] }), _jsxs("li", { children: ["Open ", _jsx("b", { children: "Billing" }), " and check your monthly API credit is there. If you see more than one organisation, switch to the one with the credit."] }), _jsxs("li", { children: ["Open ", _jsx("b", { children: "API keys" }), ", tap ", _jsx("b", { children: "Create key" }), ", name it ", _jsx("b", { children: "Bolbol" }), ", and copy it. It starts with ", _jsx("code", { children: "sk-ant-" }), " and is shown only once."] }), _jsxs("li", { children: ["Paste it below and tap ", _jsx("b", { children: "Test key" }), ". The test costs well under a penny."] })] }), fields: _jsxs("label", { class: "field", children: ["Claude key", _jsx("input", { type: "password", autocomplete: "off", spellcheck: false, value: s.keys.anthropic ?? '', placeholder: "sk-ant-\u2026", onInput: (e) => setKey('anthropic', e.currentTarget.value) })] }) }), _jsx(KeyCard, { k: "azureSpeech", title: "Azure Speech key", time: "about 10 minutes", open: focus === 'azureSpeech' || (firstMissing === 'azureSpeech' && !s.keys.azureSpeech?.key), unlocks: "Measures your speed and pauses in Speaking mode, tells you and your friend apart in Debrief, and gives cards a natural Persian voice. The free tier covers 5 hours of speech a month.", onTest: testAzure, steps: _jsxs(_Fragment, { children: [_jsxs("li", { children: ["Open ", _jsx(Ext, { href: "https://portal.azure.com", children: "portal.azure.com" }), " and sign in, or create a free Azure account. It asks for a card to prove who you are; the free tier doesn't charge it."] }), _jsxs("li", { children: ["In the search bar at the top, type ", _jsx("b", { children: "Speech service" }), ", open it and tap ", _jsx("b", { children: "Create" }), "."] }), _jsxs("li", { children: ["Fill in: Resource group ", _jsx("b", { children: "Create new" }), ", call it ", _jsx("b", { children: "bolbol" }), ". Region ", _jsx("b", { children: "UK South" }), ". Name ", _jsx("b", { children: "bolbol-speech" }), " (or anything free). Pricing tier ", _jsx("b", { children: "Free F0" }), "."] }), _jsxs("li", { children: ["Tap ", _jsx("b", { children: "Review + create" }), ", then ", _jsx("b", { children: "Create" }), ". When it says the deployment is complete, tap ", _jsx("b", { children: "Go to resource" }), "."] }), _jsxs("li", { children: ["In the menu, open ", _jsx("b", { children: "Keys and Endpoint" }), ". Copy ", _jsx("b", { children: "KEY 1" }), " and the ", _jsx("b", { children: "Location/Region" }), " (for example ", _jsx("code", { children: "uksouth" }), ")."] }), _jsxs("li", { children: ["Paste both below and tap ", _jsx("b", { children: "Test key" }), ". The test sends one second of quiet audio. If it says the region doesn't offer fast transcription, make a second resource in ", _jsx("b", { children: "West Europe" }), " and use that."] })] }), fields: _jsxs(_Fragment, { children: [_jsxs("label", { class: "field", children: ["Azure key (KEY 1)", _jsx("input", { type: "password", autocomplete: "off", spellcheck: false, value: s.keys.azureSpeech?.key ?? '', onInput: (e) => setAzure({ key: e.currentTarget.value.trim() }) })] }), _jsxs("label", { class: "field", children: ["Region", _jsx("input", { type: "text", autocomplete: "off", spellcheck: false, value: s.keys.azureSpeech?.region ?? 'uksouth', placeholder: "uksouth", onChange: (e) => setAzure({ region: cleanRegion(e.currentTarget.value) }) })] })] }) }), _jsx(KeyCard, { k: "openai", title: "OpenAI key (optional)", time: "about 3 minutes", open: focus === 'openai', unlocks: "A second speech-to-text service for short clips. Only worth adding if the Transcription test shows it hears you better than Azure.", onTest: () => checkOpenAIKey(settings.value.keys.openai ?? ''), steps: _jsxs(_Fragment, { children: [_jsxs("li", { children: ["Open ", _jsx(Ext, { href: "https://platform.openai.com", children: "platform.openai.com" }), ", sign in, and add a few dollars of credit under ", _jsx("b", { children: "Billing" }), "."] }), _jsxs("li", { children: ["Open ", _jsx("b", { children: "API keys" }), ", tap ", _jsx("b", { children: "Create new secret key" }), ", and copy it. It starts with ", _jsx("code", { children: "sk-" }), "."] }), _jsxs("li", { children: ["Paste it below and tap ", _jsx("b", { children: "Test key" }), ". The test is free."] })] }), fields: _jsxs("label", { class: "field", children: ["OpenAI key", _jsx("input", { type: "password", autocomplete: "off", spellcheck: false, value: s.keys.openai ?? '', placeholder: "sk-\u2026", onInput: (e) => setKey('openai', e.currentTarget.value) })] }) }), _jsxs("section", { class: "card stack", children: [_jsx("p", { class: "small muted", style: { margin: 0 }, children: "Anyone who can open this browser profile could read the keys. To remove them from this device, tap below." }), _jsx("button", { class: "btn ghost", onClick: () => updateSettings({ keys: {}, keyChecks: {} }), children: "Forget all keys" })] })] }));
}
/** A quiet card on Today until Claude and Azure are both switched on. */
export function SetupNudge() {
    const s = settings.value;
    const claude = keyStatus('anthropic', s);
    const azure = keyStatus('azureSpeech', s);
    if (claude === 'ok' && azure === 'ok')
        return null;
    const target = claude !== 'ok' ? 'anthropic' : 'azureSpeech';
    const line = claude === 'ok'
        ? 'Corrections are on. Add the Azure key so Speaking can measure your pauses and speed.'
        : claude === 'missing'
            ? 'Debrief and Daftar need your Claude key before they can correct anything. Setting up takes about 15 minutes, once.'
            : claude === 'bad'
                ? 'Your Claude key needs a look. Open Settings to see what went wrong.'
                : 'Your Claude key is saved. Tap Test key in Settings to check it works.';
    return (_jsxs("a", { class: "card tool ready", href: `#/settings/${target}`, children: [_jsx("span", { class: "icon", children: _jsx(Icon, { name: "key", size: 22 }) }), _jsxs("div", { class: "grow", children: [_jsx("div", { class: "name", children: "Switch on the AI" }), _jsx("div", { class: "small muted", children: line })] }), _jsx("span", { class: "go", children: _jsx(Icon, { name: "chevron", size: 20 }) })] }));
}
