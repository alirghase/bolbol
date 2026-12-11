import { z } from 'zod';
import { SYNC_CONFIG } from './config';
const Session = z.object({
    access_token: z.string(),
    refresh_token: z.string(),
    expires_at: z.number().optional(),
    expires_in: z.number().optional(),
    user: z.object({ id: z.string(), email: z.string().optional() }),
});
const RecordRow = z.object({
    tbl: z.string(), id: z.string(), mt: z.coerce.number(), deleted: z.boolean(), data: z.unknown(), seq: z.coerce.number(),
});
const LS_KEY = 'bolbol.sync.session';
export function loadSession() {
    try {
        const parsed = Session.safeParse(JSON.parse(localStorage.getItem(LS_KEY) ?? 'null'));
        return parsed.success ? parsed.data : null;
    }
    catch {
        return null;
    }
}
function saveSession(s) {
    if (s)
        localStorage.setItem(LS_KEY, JSON.stringify({ ...s, expires_at: s.expires_at ?? Math.floor(Date.now() / 1000) + (s.expires_in ?? 3600) }));
    else
        localStorage.removeItem(LS_KEY);
}
export class SyncError extends Error {
    status;
    constructor(message, status = 0) {
        super(message);
        this.status = status;
    }
}
async function call(path, init = {}) {
    const { url, publishableKey } = SYNC_CONFIG;
    if (!url || !publishableKey)
        throw new SyncError('Sync is not set up in this build.');
    const headers = { apikey: publishableKey, 'Content-Type': 'application/json' };
    if (init.token)
        headers.Authorization = `Bearer ${init.token}`;
    let res;
    try {
        res = await fetch(url + path, { ...init, headers: { ...headers, ...init.headers } });
    }
    catch {
        throw new SyncError('Offline: will sync when you are back online.');
    }
    const text = await res.text();
    const body = text ? JSON.parse(text) : null;
    if (!res.ok) {
        const b = (body ?? {});
        throw new SyncError(b.msg ?? b.error_description ?? b.message ?? b.error ?? `Server said ${res.status}`, res.status);
    }
    return body;
}
// ---------- auth ----------
export async function signIn(email, password) {
    const s = Session.parse(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) }));
    saveSession(s);
    return s;
}
/** Creates the account. Returns a session, or null when Supabase wants the email confirmed first. */
export async function signUp(email, password) {
    const redirect = encodeURIComponent(SYNC_CONFIG.siteUrl);
    const body = await call(`/auth/v1/signup?redirect_to=${redirect}`, { method: 'POST', body: JSON.stringify({ email, password }) });
    const s = Session.safeParse(body);
    if (s.success) {
        saveSession(s.data);
        return s.data;
    }
    return null;
}
export async function signOut() {
    const s = loadSession();
    saveSession(null);
    if (s)
        await call('/auth/v1/logout', { method: 'POST', token: s.access_token }).catch(() => undefined);
}
/** A valid access token, refreshed when it has under a minute left. Null when signed out. */
export async function accessToken() {
    const s = loadSession();
    if (!s)
        return null;
    if ((s.expires_at ?? 0) - 60 > Date.now() / 1000)
        return s.access_token;
    try {
        const next = Session.parse(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: s.refresh_token }) }));
        saveSession(next);
        return next.access_token;
    }
    catch (e) {
        // A refused refresh token means the sign-in is over; a network error means try later.
        if (e instanceof SyncError && e.status >= 400 && e.status < 500)
            saveSession(null);
        throw e;
    }
}
// ---------- records ----------
export const supabaseRemote = {
    async push(rows) {
        const token = await accessToken();
        if (!token)
            throw new SyncError('Signed out.');
        await call('/rest/v1/rpc/push_records', { method: 'POST', token, body: JSON.stringify({ rows }) });
    },
    async pull(after, limit) {
        const token = await accessToken();
        if (!token)
            throw new SyncError('Signed out.');
        const body = await call(`/rest/v1/records?select=tbl,id,mt,deleted,data,seq&seq=gt.${after}&order=seq.asc&limit=${limit}`, { token });
        return z.array(RecordRow).parse(body);
    },
};
