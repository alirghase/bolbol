import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useState } from 'preact/hooks';
import { syncNow, syncSignIn, syncSignOut, syncSignUp, syncStatus } from '../core/sync';
import { Icon } from '../ui/Icon';
function ago(at) {
    if (!at)
        return 'not yet';
    const s = Math.round((Date.now() - at) / 1000);
    if (s < 60)
        return 'just now';
    if (s < 3600)
        return `${Math.round(s / 60)} min ago`;
    return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(at);
}
/** Settings → Sync: sign in once per device; after that Bolbol syncs by itself (docs/core/sync.md). */
export function SyncCard() {
    const st = syncStatus.value;
    const [email, setEmail] = useState('');
    const [password, setPassword] = useState('');
    const [busy, setBusy] = useState(false);
    const [err, setErr] = useState('');
    const go = (fn) => async (e) => {
        e?.preventDefault();
        setBusy(true);
        setErr('');
        try {
            await fn();
            setPassword('');
        }
        catch (x) {
            setErr(x instanceof Error ? x.message : 'That did not work.');
        }
        finally {
            setBusy(false);
        }
    };
    const pill = st.state === 'off' ? _jsx("span", { class: "pill planned", children: "Off" })
        : st.state === 'error' ? _jsx("span", { class: "pill bad", children: "Not synced" })
            : st.state === 'syncing' ? _jsx("span", { class: "pill next", children: "Syncing\u2026" })
                : _jsx("span", { class: "pill ready", children: "On" });
    return (_jsxs("section", { class: "card stack", id: "key-sync", children: [_jsxs("div", { class: "row", style: { justifyContent: 'space-between', flexWrap: 'nowrap' }, children: [_jsx("h2", { style: { margin: 0 }, children: "Sync" }), pill] }), st.state === 'off' ? (_jsxs(_Fragment, { children: [_jsx("p", { class: "small muted", style: { margin: 0 }, children: "Sign in on your phone and your Mac with the same account, and your cards, phrases, errors, journal and plan ticks stay the same on both. Your tutor can then see your real progress. Recordings and API keys never leave this device." }), _jsxs("form", { class: "stack", onSubmit: go(() => syncSignIn(email, password)), children: [_jsxs("label", { class: "field", children: ["Email", _jsx("input", { type: "email", autocomplete: "username", value: email, onInput: (e) => setEmail(e.currentTarget.value), required: true })] }), _jsxs("label", { class: "field", children: ["Password", _jsx("input", { type: "password", autocomplete: "current-password", minLength: 8, value: password, onInput: (e) => setPassword(e.currentTarget.value), required: true })] }), _jsxs("div", { class: "row", children: [_jsx("button", { class: "btn", type: "submit", disabled: busy, "aria-busy": busy, children: busy ? 'Signing in…' : 'Sign in' }), _jsx("button", { class: "btn ghost", type: "button", disabled: busy || !email || password.length < 8, onClick: go(() => syncSignUp(email, password)), children: "Create account" })] })] })] })) : (_jsxs(_Fragment, { children: [_jsxs("p", { class: "small muted", style: { margin: 0 }, children: ["Signed in as ", _jsx("b", { children: st.email }), ". Last synced ", ago(st.lastAt), st.pending > 0 && `, ${st.pending} change${st.pending === 1 ? '' : 's'} waiting`, "."] }), _jsxs("div", { class: "row", children: [_jsxs("button", { class: "btn ghost", onClick: () => void syncNow(), disabled: st.state === 'syncing', "aria-busy": st.state === 'syncing', children: [_jsx(Icon, { name: "sync", size: 18 }), " ", st.state === 'syncing' ? 'Syncing…' : 'Sync now'] }), _jsx("button", { class: "btn ghost", onClick: go(syncSignOut), disabled: busy, children: "Sign out" })] }), st.state === 'error' && st.message && _jsx("p", { class: "error-box", role: "status", style: { margin: 0 }, children: st.message })] })), err && _jsx("p", { class: err.startsWith('Account made') ? 'banner' : 'error-box', role: "status", style: { margin: 0 }, children: err })] }));
}
