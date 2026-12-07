import type { ComponentChildren } from 'preact';
import { settings } from './state';

type KeyName = 'anthropic' | 'openai' | 'azureSpeech';
const LABEL: Record<KeyName, string> = { anthropic: 'Anthropic (Claude)', openai: 'OpenAI', azureSpeech: 'Azure Speech' };

/** Wraps a tool that needs an API key. Shows one line and a link to Settings when it's missing. */
export function KeyGate({ need, children }: { need: KeyName[]; children: ComponentChildren }) {
  const missing = need.filter((k) => !settings.value.keys[k]);
  if (missing.length === 0) return <>{children}</>;
  return (
    <div class="card">
      <p style={{ marginBlockStart: 0 }}>
        This needs your {missing.map((k) => LABEL[k]).join(' and ')} key. It stays on this device.
      </p>
      <a class="btn" href="#/settings">Add it in Settings</a>
    </div>
  );
}
