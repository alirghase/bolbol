import { TOOLS, type Tab, type ToolInfo } from '../tools/registry';

const STATUS_LABEL = { ready: 'Ready', next: 'Building now', planned: '' } as const;

export function ToolCard({ t }: { t: ToolInfo }) {
  const href = t.href ?? `#/tool/${t.slug}`;
  return (
    <a class={`card tool ${t.status}`} href={href}>
      <div class="icon" aria-hidden="true">{t.icon}</div>
      <div class="grow">
        <div class="row">
          <span class="name">{t.name}</span>
          {t.fa && <span class="fa muted">{t.fa}</span>}
        </div>
        <div class="small muted">{t.blurb}</div>
        <div style={{ marginBlockStart: 6 }}>
          <span class={`pill ${t.status}`}>{STATUS_LABEL[t.status] || t.phase}</span>
        </div>
      </div>
    </a>
  );
}

export function ToolList({ tab }: { tab: Tab }) {
  const tools = TOOLS.filter((t) => t.tab === tab);
  const order = { ready: 0, next: 1, planned: 2 } as const;
  return (
    <>
      {[...tools].sort((a, b) => order[a.status] - order[b.status]).map((t) => (
        <ToolCard key={t.slug} t={t} />
      ))}
    </>
  );
}
