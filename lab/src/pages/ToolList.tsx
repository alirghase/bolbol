import { dayFor, WEEKS, weekFor } from '../core/plan/plan';
import { SECTIONS, TOOLS, type Section, type ToolInfo } from '../tools/registry';
import { FaText } from '../ui/FaText';
import { Icon } from '../ui/Icon';

/** A tool row. `inList` drops the card chrome so several rows share one card (design.md §6). */
export function ToolCard({ t, compact, inList }: { t: ToolInfo; compact?: boolean; inList?: boolean }) {
  const href = t.href ?? `#/tool/${t.slug}`;
  return (
    <a class={`${inList ? '' : 'card '}tool ${t.status}${compact ? ' compact' : ''}`} href={href}>
      <div class="icon"><Icon name={t.slug} /></div>
      <div class="grow">
        <div class="row" style={{ gap: 8 }}>
          <span class="name">{t.name}</span>
          {t.fa && <FaText class="muted">{t.fa}</FaText>}
        </div>
        {!compact && <div class="small muted">{t.blurb}</div>}
      </div>
      {t.status === 'ready' && <span class="go"><Icon name="chevron" size={20} /></span>}
    </a>
  );
}

/**
 * The tools the plan uses now: every tool in today's blocks, Verb Coach (Memorise), Sara (Drill), and this week's tool.
 * Everything else is folded into More tools with the week it's next needed (focus mode, D-35).
 */
export function planTools(date: string): { now: Set<string>; nextWeek: Map<string, number> } {
  const w = weekFor(date);
  const now = new Set<string>([...dayFor(date).map((b) => b.tool), ...dayFor(date, 'light').map((b) => b.tool), 'verb-ladder', 'sara']);
  if (w && !w.upcoming) now.add(w.week.tool);
  const from = w && !w.upcoming ? w.week.n : 1;
  const nextWeek = new Map<string, number>();
  for (const wk of WEEKS) if (wk.n >= from && !nextWeek.has(wk.tool)) nextWeek.set(wk.tool, wk.n);
  return { now, nextWeek };
}

/**
 * More: every built tool, out of the way of the three modes on Today (B3, 18 Dec). Nothing here is
 * needed day to day; the tutor in the chat names one when it helps.
 */
export function Practice() {
  const ready = TOOLS.filter((t) => t.status === 'ready' && t.tab !== 'progress');
  const later = TOOLS.filter((t) => t.status !== 'ready' && !t.hidden);
  return (
    <>
      <p class="small muted" style={{ margin: 0 }}>Everything else Bolbol can do. You don't need any of it day to day: Today's three modes are the course, and your tutor will point you here when a tool helps.</p>
      {SECTIONS.filter((s) => s.id !== 'progress').map((s) => {
        const ts = ready.filter((t) => t.tab === s.id);
        if (!ts.length) return null;
        return (
          <details class="card" key={s.id}>
            <summary><b>{s.title}</b> <span class="small faint">{ts.length} tools</span></summary>
            <div class="list" style={{ marginBlockStart: 8 }}>{ts.map((t) => <ToolCard key={t.slug} t={t} compact inList />)}</div>
          </details>
        );
      })}
      <details class="card">
        <summary><b>The old day plan</b> <span class="small faint">rounds, missions, Daily Three</span></summary>
        <div class="stack small" style={{ marginBlockStart: 10, gap: 8 }}>
          <a href="#/start">Today's rounds (Start)</a>
          <a href="#/plan">The 26-week plan</a>
          <a href="#/tool/mirror/story">Daily Three story ladder</a>
          <a href="#/tool/sara/mission">Family missions with Sara</a>
        </div>
      </details>
      <details class="card">
        <summary><b>Coming later</b> <span class="small faint">{later.length} tools, built one at a time</span></summary>
        <div class="stack" style={{ marginBlockStart: 14, gap: 4 }}>
          {later.map((t) => (
            <a key={t.slug} class="row small" href={`#/tool/${t.slug}`} style={{ flexWrap: 'nowrap', color: 'inherit', textDecoration: 'none', minBlockSize: 40 }}>
              <span class="faint" style={{ display: 'grid' }}><Icon name={t.slug} size={20} /></span>
              <span class="grow">{t.name}</span>
              <span class={`pill ${t.status}`}>{t.status === 'next' ? 'Building now' : t.phase}</span>
            </a>
          ))}
        </div>
      </details>
    </>
  );
}

export function SectionList({ section }: { section: Section }) {
  return <>{TOOLS.filter((t) => t.tab === section).map((t) => <ToolCard key={t.slug} t={t} inList />)}</>;
}
