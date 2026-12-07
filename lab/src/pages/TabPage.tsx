import { ToolList } from './ToolList';
import type { Tab } from '../tools/registry';

const INTRO: Partial<Record<Tab, string>> = {
  study: 'Spaced repetition: the phrases and verb forms you need, at the moment you\'re about to forget them.',
  speak: 'Everything you say and write becomes tomorrow\'s practice.',
  listen: 'Lots of Persian you can almost fully understand.',
};

export function TabPage({ tab }: { tab: Tab }) {
  return (
    <>
      {INTRO[tab] && <p class="muted" style={{ margin: '0 4px' }}>{INTRO[tab]}</p>}
      <ToolList tab={tab} />
    </>
  );
}
