import { route } from './ui/router';
import { TABS, toolBySlug, type Tab } from './tools/registry';
import { Today } from './pages/Today';
import { TabPage } from './pages/TabPage';
import { ToolPage } from './pages/ToolPage';
import { SettingsPage } from './pages/Settings';
import { Progress } from './pages/Progress';
import { FaText } from './ui/FaText';

function resolve(path: string): { tab: Tab; title: string; fa?: string; body: preact.JSX.Element } {
  const [, a = 'today', b = '', c = ''] = path.split('/');
  if (a === 'tool') {
    const t = toolBySlug(b);
    return { tab: t?.tab ?? 'today', title: t?.name ?? 'Not found', fa: t?.fa, body: <ToolPage slug={b} sub={c} /> };
  }
  if (a === 'settings') return { tab: 'progress', title: 'Settings', fa: 'تنظیمات', body: <SettingsPage /> };
  const tab = (TABS.find((t) => t.id === a)?.id ?? 'today') as Tab;
  const info = TABS.find((t) => t.id === tab)!;
  const body = tab === 'today' ? <Today /> : tab === 'progress' ? <Progress /> : <TabPage tab={tab} />;
  return { tab, title: tab === 'today' ? 'Bolbol' : info.title, fa: tab === 'today' ? 'بلبل' : info.fa, body };
}

export function App() {
  const { tab, title, fa, body } = resolve(route.value);
  return (
    <div class="app">
      <header class="top">
        <h1>
          {title} {fa && <FaText>{fa}</FaText>}
        </h1>
        {tab === 'today' && title === 'Bolbol' && <p>Your Farsi, every day, until June 2027.</p>}
      </header>
      <main>{body}</main>
      <nav class="tabs" aria-label="Main">
        <div class="inner">
          {TABS.map((t) => (
            <a href={`#/${t.id}`} aria-current={t.id === tab ? 'page' : undefined}>
              <span class="i" aria-hidden="true">{t.icon}</span>
              {t.label}
            </a>
          ))}
        </div>
      </nav>
    </div>
  );
}
