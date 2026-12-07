import { SECTIONS, TOOLS, type Section, type ToolInfo } from '../tools/registry';
import { FaText } from '../ui/FaText';

export function ToolCard({ t, compact }: { t: ToolInfo; compact?: boolean }) {
  const href = t.href ?? `#/tool/${t.slug}`;
  return (
    <a class={`card tool ${t.status}${compact ? ' compact' : ''}`} href={href}>
      <div class="icon" aria-hidden="true">{t.icon}</div>
      <div class="grow">
        <div class="row" style={{ gap: 8 }}>
          <span class="name">{t.name}</span>
          {t.fa && <FaText class="muted">{t.fa}</FaText>}
        </div>
        {!compact && <div class="small muted">{t.blurb}</div>}
      </div>
      {t.status === 'ready' && <span class="go" aria-hidden="true">›</span>}
    </a>
  );
}

/** Practice: only what works today, grouped; what's coming is folded away. */
export function Practice() {
  const ready = TOOLS.filter((t) => t.status === 'ready' && t.tab !== 'progress');
  const later = TOOLS.filter((t) => t.status !== 'ready');
  return (
    <>
      {SECTIONS.filter((s) => s.id !== 'progress').map((s) => {
        const ts = ready.filter((t) => t.tab === s.id);
        if (!ts.length) return null;
        return (
          <section class="stack" key={s.id}>
            <h3 class="section-title">{s.title}</h3>
            {ts.map((t) => <ToolCard key={t.slug} t={t} />)}
          </section>
        );
      })}
      <details class="card">
        <summary><b>Coming next</b> <span class="small muted">({later.length} tools, built one at a time)</span></summary>
        <div class="stack" style={{ marginBlockStart: 10 }}>
          {later.map((t) => (
            <a key={t.slug} class="row small" href={`#/tool/${t.slug}`} style={{ flexWrap: 'nowrap', color: 'inherit', textDecoration: 'none' }}>
              <span aria-hidden="true">{t.icon}</span>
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
  return <>{TOOLS.filter((t) => t.tab === section).map((t) => <ToolCard key={t.slug} t={t} />)}</>;
}
