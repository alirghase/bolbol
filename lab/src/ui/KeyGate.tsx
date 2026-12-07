import type { ComponentChildren } from 'preact';
import { settings } from './state';
import { Icon } from './Icon';
import type { KeyName } from '../core/db/settings';

const LABEL: Record<KeyName, string> = { anthropic: 'Claude', openai: 'OpenAI', azureSpeech: 'Azure Speech' };
const TIME: Record<KeyName, string> = { anthropic: 'about 5 minutes', openai: 'about 3 minutes', azureSpeech: 'about 10 minutes' };

/** Wraps a tool that needs an API key. When it's missing, says what it unlocks and links straight to its setup steps. */
export function KeyGate({ need, why, children }: { need: KeyName[]; why?: string; children: ComponentChildren }) {
  const missing = need.filter((k) => (k === 'azureSpeech' ? !settings.value.keys.azureSpeech?.key : !settings.value.keys[k]));
  if (missing.length === 0) return <>{children}</>;
  const first = missing[0]!;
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
