import { londonDate } from '../core/db';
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

/** Practice: what the plan uses now, grouped; the other built tools and what's coming are folded away. */
export function Practice() {
  const { now, nextWeek } = planTools(londonDate());
  const ready = TOOLS.filter((t) => t.status === 'ready' && t.tab !== 'progress');
  const inPlan = ready.filter((t) => now.has(t.slug));
  const more = ready.filter((t) => !now.has(t.slug));
  const later = TOOLS.filter((t) => t.status !== 'ready');
  return (
    <>
      {SECTIONS.filter((s) => s.id !== 'progress').map((s) => {
        const ts = inPlan.filter((t) => t.tab === s.id);
        if (!ts.length) return null;
        return (
          <section class="stack" key={s.id} style={{ gap: 8 }}>
            <h3 class="section-title">{s.title}</h3>
            <div class="card list">{ts.map((t) => <ToolCard key={t.slug} t={t} inList />)}</div>
          </section>
        );
      })}
      {more.length > 0 && <>
        <h3 class="section-title">More tools <span class="faint">for later weeks</span></h3>
        <details class="card">
          <summary><b>{more.length} more tools</b> <span class="small faint">not in today's plan</span></summary>
          <div class="list" style={{ marginBlockStart: 8 }}>
            {more.map((t) => (
              <div key={t.slug} class="row" style={{ flexWrap: 'nowrap' }}>
                <div class="grow"><ToolCard t={t} compact inList /></div>
                {nextWeek.has(t.slug) && <span class="pill small">Week {nextWeek.get(t.slug)}</span>}
              </div>
            ))}
          </div>
        </details>
      </>}
      <h3 class="section-title">Coming next</h3>
      <details class="card">
        <summary><b>{later.length} more tools</b> <span class="small faint">built one at a time</span></summary>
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
