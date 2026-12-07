import type { ComponentType } from 'preact';
import { REPO_URL, toolBySlug } from '../tools/registry';
import { TranscribeTest } from '../tools/transcribe-test';
import { Debrief } from '../tools/debrief';

/** Built tools, by slug. A tool is added here in the PR that builds it. */
const BUILT: Record<string, ComponentType<{ sub?: string }>> = {
  'transcribe-test': TranscribeTest,
  debrief: Debrief,
};

/** Shown for a brick that isn't built yet: what it will do, the number it moves, and its spec. */
export function ToolPage({ slug, sub }: { slug: string; sub?: string }) {
  const t = toolBySlug(slug);
  if (!t) return <div class="card">There's no tool called “{slug}”. <a href="#/today">Back to Today</a></div>;
  const Built = BUILT[slug];
  if (Built && t.status === 'ready') return <Built sub={sub} />;
  return (
    <section class="card stack">
      <div class="row">
        <span style={{ fontSize: '2rem' }} aria-hidden="true">{t.icon}</span>
        <div class="grow">
          <h2 style={{ margin: 0 }}>{t.name}</h2>
          {t.fa && <div class="fa muted">{t.fa}</div>}
        </div>
      </div>
      <p style={{ margin: 0 }}>{t.blurb}</p>
      {t.habit && <p class="small muted" style={{ margin: 0 }}>Daily habit {t.habit}</p>}
      {t.metric && <p class="small" style={{ margin: 0 }}><b>The number it moves:</b> {t.metric}</p>}
      <div class="banner">{t.status === 'next' ? 'Being built now, in ' : 'Coming in '}{t.phase}.</div>
      {t.spec && <a href={`${REPO_URL}/blob/main/docs/tools/${t.spec}`} target="_blank" rel="noopener">Read the spec</a>}
    </section>
  );
}
