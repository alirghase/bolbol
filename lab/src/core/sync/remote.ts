import { z } from 'zod';
import { SYNC_CONFIG } from './config';

/**
 * The server side of sync: Supabase Auth (email + password) and one `records` table, spoken to with
 * plain fetch against its REST endpoints. No supabase-js: the whole surface is five requests, and a
 * client library would add ~50 kB to every page for them (D-38).
 */

/** One synced record as the server keeps it. `mt` is when the change happened on its device (ms). */
export interface RemoteRecord { tbl: string; id: string; mt: number; deleted: boolean; data: unknown; seq: number }
export type OutgoingRecord = Omit<RemoteRecord, 'seq'>;

/** What the sync engine needs from a server. Tests use an in-memory one. */
export interface Remote {
  push(rows: OutgoingRecord[]): Promise<void>;
  /** Records changed after `after` (a server sequence number), oldest first. */
  pull(after: number, limit: number): Promise<RemoteRecord[]>;
}

const Session = z.object({
  access_token: z.string(),
  refresh_token: z.string(),
  expires_at: z.number().optional(),
  expires_in: z.number().optional(),
  user: z.object({ id: z.string(), email: z.string().optional() }),
});
export type Session = z.infer<typeof Session>;

const RecordRow = z.object({
  tbl: z.string(), id: z.string(), mt: z.coerce.number(), deleted: z.boolean(), data: z.unknown(), seq: z.coerce.number(),
});

const LS_KEY = 'bolbol.sync.session';

export function loadSession(): Session | null {
  try {
    const parsed = Session.safeParse(JSON.parse(localStorage.getItem(LS_KEY) ?? 'null'));
    return parsed.success ? parsed.data : null;
  } catch {
    return null;
  }
}

function saveSession(s: Session | null) {
  if (s) localStorage.setItem(LS_KEY, JSON.stringify({ ...s, expires_at: s.expires_at ?? Math.floor(Date.now() / 1000) + (s.expires_in ?? 3600) }));
  else localStorage.removeItem(LS_KEY);
}

export class SyncError extends Error {
  constructor(message: string, readonly status = 0) { super(message); }
}

async function call(path: string, init: RequestInit & { token?: string } = {}): Promise<unknown> {
  const { url, publishableKey } = SYNC_CONFIG;
  if (!url || !publishableKey) throw new SyncError('Sync is not set up in this build.');
  const headers: Record<string, string> = { apikey: publishableKey, 'Content-Type': 'application/json' };
  if (init.token) headers.Authorization = `Bearer ${init.token}`;
  let res: Response;
  try {
    res = await fetch(url + path, { ...init, headers: { ...headers, ...(init.headers as Record<string, string> | undefined) } });
  } catch {
    throw new SyncError('Offline: will sync when you are back online.');
  }
  const text = await res.text();
  const body: unknown = text ? JSON.parse(text) : null;
  if (!res.ok) {
    const b = (body ?? {}) as { msg?: string; message?: string; error_description?: string; error?: string };
    throw new SyncError(b.msg ?? b.error_description ?? b.message ?? b.error ?? `Server said ${res.status}`, res.status);
  }
  return body;
}

// ---------- auth ----------

export async function signIn(email: string, password: string): Promise<Session> {
  const s = Session.parse(await call('/auth/v1/token?grant_type=password', { method: 'POST', body: JSON.stringify({ email, password }) }));
  saveSession(s);
  return s;
}

/** Creates the account. Returns a session, or null when Supabase wants the email confirmed first. */
export async function signUp(email: string, password: string): Promise<Session | null> {
  const redirect = encodeURIComponent(SYNC_CONFIG.siteUrl);
  const body = await call(`/auth/v1/signup?redirect_to=${redirect}`, { method: 'POST', body: JSON.stringify({ email, password }) });
  const s = Session.safeParse(body);
  if (s.success) { saveSession(s.data); return s.data; }
  return null;
}

export async function signOut(): Promise<void> {
  const s = loadSession();
  saveSession(null);
  if (s) await call('/auth/v1/logout', { method: 'POST', token: s.access_token }).catch(() => undefined);
}

/** A valid access token, refreshed when it has under a minute left. Null when signed out. */
export async function accessToken(): Promise<string | null> {
  const s = loadSession();
  if (!s) return null;
  if ((s.expires_at ?? 0) - 60 > Date.now() / 1000) return s.access_token;
  try {
    const next = Session.parse(await call('/auth/v1/token?grant_type=refresh_token', { method: 'POST', body: JSON.stringify({ refresh_token: s.refresh_token }) }));
    saveSession(next);
    return next.access_token;
  } catch (e) {
    // A refused refresh token means the sign-in is over; a network error means try later.
    if (e instanceof SyncError && e.status >= 400 && e.status < 500) saveSession(null);
    throw e;
  }
}

// ---------- records ----------

export const supabaseRemote: Remote = {
  async push(rows) {
    const token = await accessToken();
    if (!token) throw new SyncError('Signed out.');
    await call('/rest/v1/rpc/push_records', { method: 'POST', token, body: JSON.stringify({ rows }) });
  },
  async pull(after, limit) {
    const token = await accessToken();
    if (!token) throw new SyncError('Signed out.');
    const body = await call(`/rest/v1/records?select=tbl,id,mt,deleted,data,seq&seq=gt.${after}&order=seq.asc&limit=${limit}`, { token });
    return z.array(RecordRow).parse(body);
  },
};
