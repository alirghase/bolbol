import { signal } from '@preact/signals';
import { onOutbox } from '../db/outbox';
import { lastSyncAt, pendingCount, resetSyncState, syncOnce } from './engine';
import { SyncError, loadSession, signIn, signOut, signUp, supabaseRemote } from './remote';

/**
 * When to sync: at start, when the app comes back to the front or online, a few seconds after any
 * change, and every few minutes while it's open. Nothing runs until the learner signs in.
 */

export interface SyncStatus {
  email?: string;
  state: 'off' | 'idle' | 'syncing' | 'error';
  lastAt?: number;
  pending: number;
  message?: string;
}

export const syncStatus = signal<SyncStatus>({ state: 'off', pending: 0 });
/** Goes up when a pull changed data on this device, so open screens can re-read. */
export const syncTick = signal(0);

const AFTER_CHANGE_MS = 4000;
const EVERY_MS = 3 * 60 * 1000;

let running: Promise<void> | null = null;
let again = false;
let timer: ReturnType<typeof setTimeout> | undefined;

async function refresh(patch: Partial<SyncStatus> = {}) {
  const s = loadSession();
  syncStatus.value = {
    ...syncStatus.value,
    ...(s ? { email: s.user.email } : { email: undefined, state: 'off' as const }),
    lastAt: await lastSyncAt(),
    pending: await pendingCount(),
    ...patch,
  };
}

/** Sync now (or right after the one in progress). Never throws: the status carries the error. */
export function syncNow(): Promise<void> {
  if (!loadSession()) return refresh({ state: 'off' });
  if (running) { again = true; return running; }
  running = (async () => {
    syncStatus.value = { ...syncStatus.value, state: 'syncing', message: undefined };
    try {
      const r = await syncOnce(supabaseRemote);
      if (r.changed) syncTick.value++;
      await refresh({ state: 'idle' });
    } catch (e) {
      await refresh({ state: loadSession() ? 'error' : 'off', message: e instanceof Error ? e.message : 'Sync failed.' });
    } finally {
      running = null;
      if (again) { again = false; void syncNow(); }
    }
  })();
  return running;
}

function soon(ms = AFTER_CHANGE_MS) {
  clearTimeout(timer);
  timer = setTimeout(() => void syncNow(), ms);
}

let started = false;
export function startAutoSync() {
  if (started) return;
  started = true;
  onOutbox(() => { if (loadSession()) soon(); });
  addEventListener('online', () => soon(500));
  addEventListener('visibilitychange', () => { if (document.visibilityState === 'visible') soon(500); });
  // The phrase screen (another page on this site) writes its progress to localStorage.
  addEventListener('storage', (e) => { if (e.key === 'p1000-progress') soon(); });
  setInterval(() => { if (document.visibilityState === 'visible') void syncNow(); }, EVERY_MS);
  void syncNow();
}

export async function syncSignIn(email: string, password: string): Promise<void> {
  await signIn(email.trim(), password);
  await syncNow();
}

/** Creates the account and signs in. Throws with a plain message when the email needs confirming. */
export async function syncSignUp(email: string, password: string): Promise<void> {
  const s = await signUp(email.trim(), password);
  if (!s) throw new SyncError('Account made. Open the confirmation email from Supabase, tap its link, then sign in here.');
  await syncNow();
}

export async function syncSignOut(): Promise<void> {
  await signOut();
  await resetSyncState();
  await refresh({ state: 'off', message: undefined });
}
