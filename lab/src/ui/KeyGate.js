import { Fragment as _Fragment, jsx as _jsx, jsxs as _jsxs } from "preact/jsx-runtime";
import { settings } from './state';
import { Icon } from './Icon';
const LABEL = { anthropic: 'Claude', openai: 'OpenAI', azureSpeech: 'Azure Speech' };
const TIME = { anthropic: 'about 5 minutes', openai: 'about 3 minutes', azureSpeech: 'about 10 minutes' };
/** Wraps a tool that needs an API key. When it's missing, says what it unlocks and links straight to its setup steps. */
export function KeyGate({ need, why, children }) {
    const missing = need.filter((k) => (k === 'azureSpeech' ? !settings.value.keys.azureSpeech?.key : !settings.value.keys[k]));
    if (missing.length === 0)
        return _jsx(_Fragment, { children: children });
    const first = missing[0];
    return (_jsxs("section", { class: "card stack", children: [_jsxs("div", { class: "row", style: { flexWrap: 'nowrap', gap: 14 }, children: [_jsx("span", { class: "icon", style: { background: 'var(--accent-soft)', color: 'var(--accent)', flex: 'none' }, children: _jsx(Icon, { name: "key", size: 22 }) }), _jsxs("div", { class: "grow", children: [_jsxs("div", { style: { fontWeight: 600 }, children: ["Switch this on with your ", missing.map((k) => LABEL[k]).join(' and '), " key"] }), _jsxs("div", { class: "small muted", children: [why ?? 'Claude checks your Persian here.', " Setting it up takes ", TIME[first], ", once. The key stays on this device."] })] })] }), _jsx("a", { class: "btn", href: `#/settings/${first}`, children: "Set it up" })] }));
}
