import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { settings, updateSettings } from './state';
import { Icon } from './Icon';
import type { KeyName } from '../core/db/settings';
import { checkAnthropicKey } from '../core/claude/client';
import { syncStatus } from '../core/sync';

const LABEL: Record<KeyName, string> = { anthropic: 'Claude', openai: 'OpenAI', azureSpeech: 'Azure Speech' };
const TIME: Record<KeyName, string> = { anthropic: 'about 5 minutes', openai: 'about 3 minutes', azureSpeech: 'about 10 minutes' };

/**
 * Wraps a tool that needs an API key. For the Claude key (every AI tool) the key is pasted right
 * here, with a plain word on why Sync sign-in isn't the same thing; once saved it follows the
 * learner to their other signed-in devices (D-47). Other keys link to their Settings steps.
 */
export function KeyGate({ need, why, children }: { need: KeyName[]; why?: string; children: ComponentChildren }) {
  const missing = need.filter((k) => (k === 'azureSpeech' ? !settings.value.keys.azureSpeech?.key : !settings.value.keys[k]));
  if (missing.length === 0) return <>{children}</>;
  const first = missing[0]!;
  if (first === 'anthropic') return <ClaudeKeyCard why={why} />;
  return (
    <section class="card stack">
      <div class="row" style={{ flexWrap: 'nowrap', gap: 14 }}>
        <span class="icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)', flex: 'none' }}><Icon name="key" size={22} /></span>
        <div class="grow">
          <div style={{ fontWeight: 600 }}>Switch this on with your {missing.map((k) => LABEL[k]).join(' and ')} key</div>
          <div class="small muted">{why ?? 'Claude checks your Persian here.'} Setting it up takes {TIME[first]}, once. The key stays on this device.</div>
        </div>
      </div>
      <a class="btn" href={`#/settings/${first}`}>Set it up</a>
    </section>
  );
}

/** One place to paste the Claude key, explained in plain words. */
export function ClaudeKeyCard({ why }: { why?: string }) {
  const [val, setVal] = useState('');
  const [busy, setBusy] = useState(false);
  const [msg, setMsg] = useState<{ ok: boolean; text: string }>();
  const signedIn = !!syncStatus.value.email;
  const save = async () => {
    const key = val.trim();
    if (!key) return;
    setBusy(true);
    setMsg(undefined);
    try {
      const check = await checkAnthropicKey(key, settings.value);
      if (!check.ok) { setMsg({ ok: false, text: check.message }); return; }
      await updateSettings({ keys: { ...settings.value.keys, anthropic: key }, keyChecks: { ...settings.value.keyChecks, anthropic: check } });
    } finally {
      setBusy(false);
    }
  };
  return (
    <section class="card stack" aria-label="Claude key">
      <div class="row" style={{ flexWrap: 'nowrap', gap: 14 }}>
        <span class="icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)', flex: 'none' }}><Icon name="key" size={22} /></span>
        <div class="grow">
          <div style={{ fontWeight: 600 }}>One step: paste your Claude key</div>
          <div class="small muted">{why ?? 'Claude checks your Persian here.'}</div>
        </div>
      </div>
      <p class="small" style={{ margin: 0 }}>
        {signedIn ? 'Signing in to Sync copies your progress, not this key. ' : ''}
        The key is what lets Bolbol talk to Claude, paid from your Max plan's monthly API credit. You paste it once.
        {signedIn ? ' After that, Bolbol copies it to your other devices that are signed in to Sync.' : ' Sign in to Sync (Settings) and your other devices get it too.'}
      </p>
      <label class="field">
        Claude key
        <input type="password" autocomplete="off" spellcheck={false} placeholder="sk-ant-…" value={val}
          onInput={(e) => setVal(e.currentTarget.value)} onKeyDown={(e) => { if (e.key === 'Enter') void save(); }} />
      </label>
      <button class="btn" onClick={save} disabled={busy || !val.trim()} aria-busy={busy}>
        <Icon name="check" size={18} /> {busy ? 'Checking…' : 'Save and check'}
      </button>
      {msg && <p class={msg.ok ? 'ok-box' : 'error-box'} role="status" style={{ margin: 0 }}>{msg.text}</p>}
      <p class="small muted" style={{ margin: 0 }}>
        No key yet? Open <a href="https://console.anthropic.com/settings/keys" target="_blank" rel="noopener">console.anthropic.com</a>, sign in with your Claude email, tap <b>Create key</b>, copy it (it starts with <code>sk-ant-</code>).
      </p>
      <a class="btn ghost" href="#/settings/anthropic">Show me step by step</a>
    </section>
  );
}
