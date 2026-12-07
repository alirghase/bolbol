import { render } from 'preact';
import { registerSW } from 'virtual:pwa-register';
import './ui/theme.css';
import { App } from './app';
import { initSettings } from './ui/state';
import { applyAppearance } from './ui/appearance';

applyAppearance();

initSettings().finally(() => render(<App />, document.getElementById('app')!));

const update = registerSW({
  onNeedRefresh() {
    if (confirm('A new version of Bolbol is ready. Reload now?')) void update(true);
  },
});
