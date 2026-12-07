import { useEffect, useState } from 'preact/hooks';
import { settings, updateSettings, initSettings } from '../ui/state';
import { appearance, setAppearance, type Appearance } from '../ui/appearance';
import { deleteEverything, exportAll, importAll, type ExportFile } from '../core/db';
import { spendThisCycle, type Spend } from '../core/claude/budget';

function Field({ label, hint, children }: { label: string; hint?: string; children: preact.ComponentChildren }) {
  return (
    <label class="field">
      {label}
      {children}
      {hint && <span class="small muted hint">{hint}</span>}
    </label>
  );
}

export function SettingsPage() {
  const s = settings.value;
  const [spend, setSpend] = useState<Spend | null>(null);
  const [msg, setMsg] = useState('');
  useEffect(() => {
    spendThisCycle(s.monthlyBudgetUsd, s.creditCycleDay).then(setSpend);
  }, [s.monthlyBudgetUsd, s.creditCycleDay]);

  const setKey = (k: 'anthropic' | 'openai', v: string) => updateSettings({ keys: { ...settings.value.keys, [k]: v.trim() || undefined } });
  const setAzure = (patch: { key?: string; region?: string }) => {
    const cur = settings.value.keys.azureSpeech ?? { key: '', region: 'uksouth' };
    const next = { ...cur, ...patch };
    updateSettings({ keys: { ...settings.value.keys, azureSpeech: next.key ? next : undefined } });
  };

  const doExport = async () => {
    const file = await exportAll();
    const blob = new Blob([JSON.stringify(file)], { type: 'application/json' });
    const a = document.createElement('a');
    a.href = URL.createObjectURL(blob);
    a.download = `bolbol-${new Date().toISOString().slice(0, 10)}.json`;
    a.click();
    URL.revokeObjectURL(a.href);
  };
  const doImport = async (f: File | undefined) => {
    if (!f) return;
    try {
      const n = await importAll(JSON.parse(await f.text()) as ExportFile);
      setMsg(`Imported ${n} rows.`);
    } catch (e) {
      setMsg(e instanceof Error ? e.message : 'That file could not be read.');
    }
  };
  const doDelete = async () => {
    const typed = prompt('This deletes all your Bolbol data on this device. Type DELETE to confirm.');
    if (typed !== 'DELETE') return;
    await deleteEverything();
    await initSettings();
    setMsg('Everything was deleted.');
  };

  return (
    <>
      <section class="card stack">
        <h2>Appearance</h2>
        <div class="seg" role="tablist" aria-label="Appearance">
          {(['light', 'dark', 'auto'] as Appearance[]).map((a) => (
            <button key={a} role="tab" aria-selected={appearance.value === a} onClick={() => setAppearance(a)}>
              {a === 'light' ? 'Light' : a === 'dark' ? 'Dark' : 'Auto'}
            </button>
          ))}
        </div>
      </section>

      <section class="card stack">
        <h2>API keys</h2>
        <p class="small muted" style={{ margin: 0 }}>
          Keys stay on this device, in the browser's storage, and are only sent to their own provider. Anyone with access to this browser profile could read them.
        </p>
        <Field label="Anthropic (Claude)" hint="From console.anthropic.com, in the organisation your Max plan's $100 monthly API credit funds.">
          <input type="password" autocomplete="off" value={s.keys.anthropic ?? ''} placeholder="sk-ant-…" onChange={(e) => setKey('anthropic', e.currentTarget.value)} />
        </Field>
        <Field label="OpenAI (optional)" hint="Used for speech-to-text on short clips.">
          <input type="password" autocomplete="off" value={s.keys.openai ?? ''} placeholder="sk-…" onChange={(e) => setKey('openai', e.currentTarget.value)} />
        </Field>
        <Field label="Azure Speech key (optional)" hint="Free tier: 5 hours of speech-to-text and 0.5M characters of voices a month.">
          <input type="password" autocomplete="off" value={s.keys.azureSpeech?.key ?? ''} onChange={(e) => setAzure({ key: e.currentTarget.value.trim() })} />
        </Field>
        <Field label="Azure region" hint="The region of your Speech resource, e.g. uksouth.">
          <input type="text" value={s.keys.azureSpeech?.region ?? 'uksouth'} onChange={(e) => setAzure({ region: e.currentTarget.value.trim() })} />
        </Field>
        <button class="btn ghost" onClick={() => updateSettings({ keys: {} })}>Forget all keys</button>
      </section>

      <section class="card stack">
        <h2>Budget</h2>
        {spend && (
          <p style={{ margin: 0 }} class={spend.level === 'ok' ? '' : spend.level === 'warn' ? 'banner' : 'error-box'}>
            ${spend.usd.toFixed(2)} of ${s.monthlyBudgetUsd} used this credit cycle (forecast ${spend.forecastUsd.toFixed(2)}).
            {spend.level === 'pause' && ' Extra calls are paused; your daily habits keep working.'}
          </p>
        )}
        <div class="row">
          <div class="grow">
            <Field label="Monthly credit (US$)">
              <input type="number" min={1} value={s.monthlyBudgetUsd} onChange={(e) => updateSettings({ monthlyBudgetUsd: Number(e.currentTarget.value) || 100 })} />
            </Field>
          </div>
          <div class="grow">
            <Field label="Renews on day">
              <input type="number" min={1} max={28} value={s.creditCycleDay} onChange={(e) => updateSettings({ creditCycleDay: Number(e.currentTarget.value) || 26 })} />
            </Field>
          </div>
        </div>
      </section>

      <section class="card stack">
        <h2>Speech</h2>
        <Field label="Speech-to-text service" hint="The transcription test will tell you which one hears colloquial Persian best.">
          <select value={s.transcriber} onChange={(e) => updateSettings({ transcriber: e.currentTarget.value as typeof s.transcriber })}>
            <option value="openai">OpenAI</option>
            <option value="azure">Azure Speech</option>
            <option value="bridge">Local bridge on my computer</option>
          </select>
        </Field>
        {(
          <>
            <Field label="Bridge address" hint="Run lab/bridge on your computer; see its README.">
              <input type="text" value={s.bridgeUrl} onChange={(e) => updateSettings({ bridgeUrl: e.currentTarget.value.trim() })} />
            </Field>
            <Field label="Bridge pairing code" hint="Printed by the bridge when it starts.">
              <input type="password" autocomplete="off" value={s.bridgeToken ?? ''} onChange={(e) => updateSettings({ bridgeToken: e.currentTarget.value.trim() || undefined })} />
            </Field>
          </>
        )}
      </section>

      <section class="card stack">
        <h2>Privacy and study</h2>
        <Field label="Your friend's name" hint="Shown in the app only. It's removed before any text goes to Claude.">
          <input type="text" value={s.friendName ?? ''} onChange={(e) => updateSettings({ friendName: e.currentTarget.value.trim() || undefined })} />
        </Field>
        <Field label="Other names to hide" hint="Family and friends, one per line, in Persian and English spellings.">
          <textarea dir="auto" value={s.redactNames.join('\n')}
            onChange={(e) => updateSettings({ redactNames: e.currentTarget.value.split('\n').map((x) => x.trim()).filter(Boolean) })} />
        </Field>
        <Field label="New cards a day">
          <input type="number" min={0} max={100} value={s.dailyNew} onChange={(e) => updateSettings({ dailyNew: Number(e.currentTarget.value) })} />
        </Field>
        <label class="row" style={{ flexWrap: 'nowrap' }}>
          <input type="checkbox" checked={s.showFinglish} onChange={(e) => updateSettings({ showFinglish: e.currentTarget.checked })} />
          <span>Show Finglish (e.g. <i>nemidoonam</i>) under Persian</span>
        </label>
      </section>

      <section class="card stack">
        <h2>Your data</h2>
        <p class="small muted" style={{ margin: 0 }}>Everything lives on this device. Export a backup now and then.</p>
        <div class="row">
          <button class="btn" onClick={doExport}>Export</button>
          <label class="btn ghost">
            Import
            <input type="file" accept="application/json" hidden onChange={(e) => doImport(e.currentTarget.files?.[0])} />
          </label>
          <button class="btn danger" onClick={doDelete}>Delete everything</button>
        </div>
        {msg && <p class="banner" style={{ margin: 0 }}>{msg}</p>}
      </section>
    </>
  );
}
