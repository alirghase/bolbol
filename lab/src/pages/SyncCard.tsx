import { useState } from 'preact/hooks';
import { syncNow, syncSignIn, syncSignOut, syncSignUp, syncStatus } from '../core/sync';
import { Icon } from '../ui/Icon';

function ago(at?: number): string {
  if (!at) return 'not yet';
  const s = Math.round((Date.now() - at) / 1000);
  if (s < 60) return 'just now';
  if (s < 3600) return `${Math.round(s / 60)} min ago`;
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' }).format(at);
}

/** Settings → Sync: sign in once per device; after that Bolbol syncs by itself (docs/core/sync.md). */
export function SyncCard() {
  const st = syncStatus.value;
  const [email, setEmail] = useState('');
  const [password, setPassword] = useState('');
  const [busy, setBusy] = useState(false);
  const [err, setErr] = useState('');

  const go = (fn: () => Promise<void>) => async (e?: Event) => {
    e?.preventDefault();
    setBusy(true);
    setErr('');
    try {
      await fn();
      setPassword('');
    } catch (x) {
      setErr(x instanceof Error ? x.message : 'That did not work.');
    } finally {
      setBusy(false);
    }
  };

  const pill = st.state === 'off' ? <span class="pill planned">Off</span>
    : st.state === 'error' ? <span class="pill bad">Not synced</span>
    : st.state === 'syncing' ? <span class="pill next">Syncing…</span>
    : <span class="pill ready">On</span>;

  return (
    <section class="card stack" id="key-sync">
      <div class="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <h2 style={{ margin: 0 }}>Sync</h2>
        {pill}
      </div>
      {st.state === 'off' ? (
        <>
          <p class="small muted" style={{ margin: 0 }}>
            Sign in on your phone and your Mac with the same account, and your cards, phrases, errors, journal and plan
            ticks stay the same on both. Your tutor can then see your real progress. Recordings and API keys never leave this device.
          </p>
          <form class="stack" onSubmit={go(() => syncSignIn(email, password))}>
            <label class="field">Email
              <input type="email" autocomplete="username" value={email} onInput={(e) => setEmail(e.currentTarget.value)} required />
            </label>
            <label class="field">Password
              <input type="password" autocomplete="current-password" minLength={8} value={password} onInput={(e) => setPassword(e.currentTarget.value)} required />
            </label>
            <div class="row">
              <button class="btn" type="submit" disabled={busy} aria-busy={busy}>{busy ? 'Signing in…' : 'Sign in'}</button>
              <button class="btn ghost" type="button" disabled={busy || !email || password.length < 8}
                onClick={go(() => syncSignUp(email, password))}>Create account</button>
            </div>
          </form>
        </>
      ) : (
        <>
          <p class="small muted" style={{ margin: 0 }}>
            Signed in as <b>{st.email}</b>. Last synced {ago(st.lastAt)}
            {st.pending > 0 && `, ${st.pending} change${st.pending === 1 ? '' : 's'} waiting`}.
          </p>
          <div class="row">
            <button class="btn ghost" onClick={() => void syncNow()} disabled={st.state === 'syncing'} aria-busy={st.state === 'syncing'}>
              <Icon name="sync" size={18} /> {st.state === 'syncing' ? 'Syncing…' : 'Sync now'}
            </button>
            <button class="btn ghost" onClick={go(syncSignOut)} disabled={busy}>Sign out</button>
          </div>
          {st.state === 'error' && st.message && <p class="error-box" role="status" style={{ margin: 0 }}>{st.message}</p>}
        </>
      )}
      {err && <p class={err.startsWith('Account made') ? 'banner' : 'error-box'} role="status" style={{ margin: 0 }}>{err}</p>}
    </section>
  );
}
