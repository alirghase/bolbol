import { useState } from 'preact/hooks';
import type { ComponentChildren } from 'preact';
import { settings, updateSettings } from '../ui/state';
import { Icon } from '../ui/Icon';
import type { KeyCheck, KeyName } from '../core/db/settings';
import { checkAnthropicKey } from '../core/claude/client';
import { checkAzureKey, checkOpenAIKey, cleanRegion } from '../core/speech';

type Status = 'missing' | 'untested' | 'ok' | 'bad';

export function keyStatus(k: KeyName, s = settings.value): Status {
  const has = k === 'azureSpeech' ? !!s.keys.azureSpeech?.key : !!s.keys[k];
  if (!has) return 'missing';
  const c = s.keyChecks?.[k];
  return !c ? 'untested' : c.ok ? 'ok' : 'bad';
}

const PILL: Record<Status, [string, string]> = {
  missing: ['planned', 'Not added'], untested: ['next', 'Not tested'], ok: ['ready', 'Working'], bad: ['bad', 'Needs a look'],
};

function Pill({ status }: { status: Status }) {
  const [cls, text] = PILL[status];
  return <span class={`pill ${cls}`}>{text}</span>;
}

function setCheck(k: KeyName, c: KeyCheck | undefined) {
  updateSettings({ keyChecks: { ...settings.value.keyChecks, [k]: c } });
}

function Ext({ href, children }: { href: string; children: ComponentChildren }) {
  return <a href={href} target="_blank" rel="noopener">{children}</a>;
}

/** What each key switches on, as a checklist at the top of Settings. */
function Overview() {
  const s = settings.value;
  const claude = keyStatus('anthropic', s);
  const azure = keyStatus('azureSpeech', s);
  const openai = keyStatus('openai', s);
  const both = [azure, openai];
  const stt: Status = both.includes('ok') ? 'ok' : both.includes('bad') ? 'bad' : both.includes('untested') ? 'untested' : 'missing';
  const rows: [string, string, string, Status][] = [
    ['debrief', 'Corrections', 'Debrief, Daftar and Speaking fixes. Claude key.', claude],
    ['mirror', 'Speed and pauses', 'Measured in Speaking mode. Azure key.', azure],
    ['transcribe-test', 'Hearing recordings', 'Your recordings as text. Azure or OpenAI key.', stt],
  ];
  const done = rows.filter((r) => r[3] === 'ok').length;
  return (
    <section class="card stack" id="keys">
      <h2>Switch on the AI</h2>
      <p class="small muted" style={{ margin: 0 }}>
        {done === 3 ? 'Everything is switched on.' : `${done} of 3 switched on. Paste each key once, below, and tap Test.`}{' '}
        Keys are only sent to their own company. Your Claude key is copied to your other devices signed in to Sync; the others stay on this device.
      </p>
      <div>
        {rows.map(([icon, name, what, st]) => (
          <div class="key-row" key={name}>
            <span class="icon" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}><Icon name={icon} size={22} /></span>
            <div class="grow">
              <div class="name">{name}</div>
              <div class="small muted">{what}</div>
            </div>
            <Pill status={st} />
          </div>
        ))}
      </div>
    </section>
  );
}

function KeyCard(p: {
  k: KeyName; title: string; time: string; unlocks: string; steps: ComponentChildren; fields: ComponentChildren;
  onTest: () => Promise<KeyCheck>; open: boolean;
}) {
  const s = settings.value;
  const [busy, setBusy] = useState(false);
  const status = keyStatus(p.k, s);
  const check = s.keyChecks?.[p.k];
  const test = async () => {
    setBusy(true);
    try {
      setCheck(p.k, await p.onTest());
    } finally {
      setBusy(false);
    }
  };
  return (
    <section class="card stack" id={`key-${p.k}`}>
      <div class="row" style={{ justifyContent: 'space-between', flexWrap: 'nowrap' }}>
        <h2 style={{ margin: 0 }}>{p.title}</h2>
        <Pill status={status} />
      </div>
      <p class="small muted" style={{ margin: 0 }}>{p.unlocks}</p>
      <details open={p.open}>
        <summary><b>How to get it</b> <span class="small muted">{p.time}</span></summary>
        <ol class="steps" style={{ marginBlockStart: 10 }}>{p.steps}</ol>
      </details>
      {p.fields}
      <div class="row">
        <button class="btn ghost" onClick={test} disabled={busy || status === 'missing'} aria-busy={busy}>
          <Icon name="check" size={18} /> {busy ? 'Testing…' : 'Test key'}
        </button>
      </div>
      {check && !busy && <p class={check.ok ? 'ok-box' : 'error-box'} role="status" style={{ margin: 0 }}>{check.message}</p>}
    </section>
  );
}

/** The key setup flow: what each key unlocks, plain steps to get it, and a Test button. */
export function KeySetup({ focus }: { focus?: string }) {
  const s = settings.value;
  const setKey = (k: 'anthropic' | 'openai', v: string) => {
    const val = v.trim() || undefined;
    if (val === s.keys[k]) return;
    updateSettings({ keys: { ...settings.value.keys, [k]: val }, keyChecks: { ...settings.value.keyChecks, [k]: undefined } });
  };
  const setAzure = (patch: { key?: string; region?: string }) => {
    const cur = settings.value.keys.azureSpeech ?? { key: '', region: 'uksouth' };
    const next = { ...cur, ...patch };
    if (next.key === cur.key && next.region === cur.region) return;
    updateSettings({
      keys: { ...settings.value.keys, azureSpeech: next.key ? next : undefined },
      keyChecks: { ...settings.value.keyChecks, azureSpeech: undefined },
    });
  };
  const testAzure = async () => {
    const a = settings.value.keys.azureSpeech;
    const r = await checkAzureKey(a?.key ?? '', a?.region ?? '');
    // With no OpenAI key, Azure is the only transcriber, so make it the default.
    if (r.ok && !settings.value.keys.openai && settings.value.transcriber === 'openai') await updateSettings({ transcriber: 'azure' });
    return r;
  };
  const firstMissing = (['anthropic', 'azureSpeech', 'openai'] as KeyName[]).find((k) => keyStatus(k, s) !== 'ok');

  return (
    <>
      <Overview />

      <KeyCard k="anthropic" title="Claude key" time="about 5 minutes" open={focus === 'anthropic' || (firstMissing === 'anthropic' && !s.keys.anthropic)}
        unlocks="Switches on corrections in Debrief, Daftar and Speaking. Paid from your Max plan's $100 monthly API credit; Bolbol pauses extras at 90%."
        onTest={() => checkAnthropicKey(settings.value.keys.anthropic ?? '', settings.value)}
        steps={<>
          <li>Open <Ext href="https://console.anthropic.com">console.anthropic.com</Ext> and sign in with the same email as your Claude Max plan.</li>
          <li>Open <b>Billing</b> and check your monthly API credit is there. If you see more than one organisation, switch to the one with the credit.</li>
          <li>Open <b>API keys</b>, tap <b>Create key</b>, name it <b>Bolbol</b>, and copy it. It starts with <code>sk-ant-</code> and is shown only once.</li>
          <li>Paste it below and tap <b>Test key</b>. The test costs well under a penny.</li>
        </>}
        fields={<>
          <label class="field">
            Claude key
            <input type="password" autocomplete="off" spellcheck={false} value={s.keys.anthropic ?? ''} placeholder="sk-ant-…"
              onInput={(e) => setKey('anthropic', e.currentTarget.value)} />
          </label>
          <label class="row small" style={{ gap: 8, flexWrap: 'nowrap' }}>
            <input type="checkbox" checked={s.shareClaudeKey !== false} onChange={(e) => updateSettings({ shareClaudeKey: e.currentTarget.checked })} />
            <span>Copy this key to my other devices signed in to Sync</span>
          </label>
        </>} />

      <KeyCard k="azureSpeech" title="Azure Speech key" time="about 10 minutes" open={focus === 'azureSpeech' || (firstMissing === 'azureSpeech' && !s.keys.azureSpeech?.key)}
        unlocks="Measures your speed and pauses in Speaking mode, tells you and your friend apart in Debrief, and gives cards a natural Persian voice. The free tier covers 5 hours of speech a month."
        onTest={testAzure}
        steps={<>
          <li>Open <Ext href="https://portal.azure.com">portal.azure.com</Ext> and sign in, or create a free Azure account. It asks for a card to prove who you are; the free tier doesn't charge it.</li>
          <li>In the search bar at the top, type <b>Speech service</b>, open it and tap <b>Create</b>.</li>
          <li>Fill in: Resource group <b>Create new</b>, call it <b>bolbol</b>. Region <b>UK South</b>. Name <b>bolbol-speech</b> (or anything free). Pricing tier <b>Free F0</b>.</li>
          <li>Tap <b>Review + create</b>, then <b>Create</b>. When it says the deployment is complete, tap <b>Go to resource</b>.</li>
          <li>In the menu, open <b>Keys and Endpoint</b>. Copy <b>KEY 1</b> and the <b>Location/Region</b> (for example <code>uksouth</code>).</li>
          <li>Paste both below and tap <b>Test key</b>. The test sends one second of quiet audio. If it says the region doesn't offer fast transcription, make a second resource in <b>West Europe</b> and use that.</li>
        </>}
        fields={<>
          <label class="field">
            Azure key (KEY 1)
            <input type="password" autocomplete="off" spellcheck={false} value={s.keys.azureSpeech?.key ?? ''}
              onInput={(e) => setAzure({ key: e.currentTarget.value.trim() })} />
          </label>
          <label class="field">
            Region
            <input type="text" autocomplete="off" spellcheck={false} value={s.keys.azureSpeech?.region ?? 'uksouth'} placeholder="uksouth"
              onChange={(e) => setAzure({ region: cleanRegion(e.currentTarget.value) })} />
          </label>
        </>} />

      <KeyCard k="openai" title="OpenAI key (optional)" time="about 3 minutes" open={focus === 'openai'}
        unlocks="A second speech-to-text service for short clips. Only worth adding if the Transcription test shows it hears you better than Azure."
        onTest={() => checkOpenAIKey(settings.value.keys.openai ?? '')}
        steps={<>
          <li>Open <Ext href="https://platform.openai.com">platform.openai.com</Ext>, sign in, and add a few dollars of credit under <b>Billing</b>.</li>
          <li>Open <b>API keys</b>, tap <b>Create new secret key</b>, and copy it. It starts with <code>sk-</code>.</li>
          <li>Paste it below and tap <b>Test key</b>. The test is free.</li>
        </>}
        fields={
          <label class="field">
            OpenAI key
            <input type="password" autocomplete="off" spellcheck={false} value={s.keys.openai ?? ''} placeholder="sk-…"
              onInput={(e) => setKey('openai', e.currentTarget.value)} />
          </label>
        } />

      <section class="card stack">
        <p class="small muted" style={{ margin: 0 }}>
          Anyone who can open this browser profile could read the keys. To remove them from this device, tap below.
        </p>
        <button class="btn ghost" onClick={() => updateSettings({ keys: {}, keyChecks: {} })}>Forget all keys</button>
      </section>
    </>
  );
}

/** A quiet card on Today until Claude and Azure are both switched on. */
export function SetupNudge() {
  const s = settings.value;
  const claude = keyStatus('anthropic', s);
  const azure = keyStatus('azureSpeech', s);
  if (claude === 'ok' && azure === 'ok') return null;
  const target = claude !== 'ok' ? 'anthropic' : 'azureSpeech';
  const line = claude === 'ok'
    ? 'Corrections are on. Add the Azure key so Speaking can measure your pauses and speed.'
    : claude === 'missing'
      ? 'Debrief and Daftar need your Claude key before they can correct anything. Setting up takes about 15 minutes, once.'
      : claude === 'bad'
        ? 'Your Claude key needs a look. Open Settings to see what went wrong.'
        : 'Your Claude key is saved. Tap Test key in Settings to check it works.';
  return (
    <a class="card tool ready" href={`#/settings/${target}`}>
      <span class="icon"><Icon name="key" size={22} /></span>
      <div class="grow">
        <div class="name">Switch on the AI</div>
        <div class="small muted">{line}</div>
      </div>
      <span class="go"><Icon name="chevron" size={20} /></span>
    </a>
  );
}
