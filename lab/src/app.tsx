import { route } from './ui/router';
import { TABS, tabOf, toolBySlug, type Tab } from './tools/registry';
import { Today } from './pages/Today';
import { Practice } from './pages/ToolList';
import { ToolPage } from './pages/ToolPage';
import { SettingsPage } from './pages/Settings';
import { Progress } from './pages/Progress';
import { MilestonesPage } from './pages/Milestones';
import { PlanPage } from './pages/Plan';
import { StagePage } from './pages/Stage';
import { StartBar, StartPage } from './pages/Start';
import { Celebrate } from './ui/Celebrate';
import { FaText } from './ui/FaText';
import { Icon } from './ui/Icon';
import { Bird } from './ui/Bird';
import { syncTick } from './core/sync';

function resolve(path: string): { tab: Tab; title: string; fa?: string; body: preact.JSX.Element } {
  const [, a = 'today', b = '', ...rest] = path.split('/');
  const c = rest.join('/'); // a tool's own sub-route, e.g. <id> or <id>/relisten
  if (a === 'tool') {
    const t = toolBySlug(b);
    return { tab: tabOf(t), title: t?.name ?? 'Not found', fa: t?.fa, body: <ToolPage slug={b} sub={c} /> };
  }
  if (a === 'milestones') return { tab: 'me', title: 'Milestones', fa: 'دستاوردها', body: <MilestonesPage /> };
  if (a === 'start') return { tab: 'today', title: b === 'mission' ? 'Next mission' : 'Start', fa: 'شروع', body: <StartPage sub={b} /> };
  if (a === 'stage') return { tab: 'today', title: 'Your stages', fa: 'مرحله‌ها', body: <StagePage /> };
  if (a === 'plan') return { tab: 'me', title: 'Your plan', fa: 'برنامه', body: <PlanPage /> };
  if (a === 'settings') return { tab: 'me', title: 'Settings', fa: 'تنظیمات', body: <SettingsPage focus={b} /> };
  // Old links (#/study, #/speak, #/listen, #/progress) still land somewhere sensible.
  const alias: Record<string, Tab> = { more: 'practice', study: 'practice', speak: 'practice', listen: 'practice', progress: 'me' };
  const tab = (TABS.find((t) => t.id === a)?.id ?? alias[a] ?? 'today') as Tab;
  const info = TABS.find((t) => t.id === tab)!;
  const body = tab === 'today' ? <Today /> : tab === 'me' ? <Progress /> : <Practice />;
  return { tab, title: tab === 'today' ? 'Bolbol' : info.title, fa: tab === 'today' ? 'بلبل' : info.fa, body };
}

/** A quiet line under the title: the London date and a nudge toward June 2027. */
function greeting(): string {
  const d = new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'long', day: 'numeric', month: 'long' }).format(new Date());
  return `${d} · fluent by June 2027`;
}

export function App() {
  const { tab, title, fa, body } = resolve(route.value);
  const parts = route.value.split('/');
  const back = parts[1] === 'tool' ? (parts[3] ? `#/tool/${parts[2]}` : `#/${tab}`) : parts[1] === 'settings' || parts[1] === 'milestones' || parts[1] === 'plan' ? '#/me' : parts[1] === 'start' ? (parts[2] ? '#/start' : '#/today') : parts[1] === 'stage' ? '#/today' : undefined;
  return (
    <div class="app">
      <header class={`top${back ? ' sub' : ''}`}>
        {back && (
          <div class="top-links">
            <a class="back" href={back}><Icon name="back" size={22} />Back</a>
          </div>
        )}
        <div class="title-row">
          {tab === 'today' && title === 'Bolbol' && !back && <Bird />}
          <h1>
            {title} {fa && <FaText>{fa}</FaText>}
          </h1>
          {!route.value.startsWith('/settings') && <a class="icon-btn" href="#/settings" aria-label="Settings"><Icon name="settings" size={20} /></a>}
        </div>
        {tab === 'today' && title === 'Bolbol' && <p>{greeting()}</p>}
      </header>
      {/* Home screens re-read after a sync brings changes; a tool mid-session is left alone. */}
      <main key={parts[1] === 'tool' || parts[1] === 'settings' ? route.value : `${route.value}#${syncTick.value}`} class={tab === 'today' && !back ? 'wide' : undefined}>{body}</main>
      <StartBar path={route.value} />
      <nav class="tabs" aria-label="Main">
        <div class="inner">
          {TABS.map((t) => (
            <a href={`#/${t.id}`} aria-current={t.id === tab ? 'page' : undefined}>
              <span class="i"><Icon name={t.id} size={22} /></span>
              {t.label}
            </a>
          ))}
        </div>
      </nav>
      <Celebrate />
    </div>
  );
}
