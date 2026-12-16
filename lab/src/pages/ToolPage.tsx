import type { ComponentType } from 'preact';
import { useEffect, useState } from 'preact/hooks';
import { Icon } from '../ui/Icon';
import { REPO_URL, toolBySlug } from '../tools/registry';

type ToolComponent = ComponentType<{ sub?: string }>;

/**
 * Built tools, by slug, loaded on first visit so each tool's code (and data such as the verb
 * table) stays out of the start-up bundle. A tool is added here in the PR that builds it.
 */
const BUILT: Record<string, () => Promise<ToolComponent>> = {
  'transcribe-test': () => import('../tools/transcribe-test').then((m) => m.TranscribeTest),
  debrief: () => import('../tools/debrief').then((m) => m.Debrief),
  'verb-ladder': () => import('../tools/verb-ladder').then((m) => m.VerbLadder),
  daftar: () => import('../tools/daftar').then((m) => m.Daftar),
  'use-it': () => import('../tools/use-it').then((m) => m.UseIt),
  mine: () => import('../tools/mine').then((m) => m.Mine),
  mirror: () => import('../tools/mirror').then((m) => m.Mirror),
  reader: () => import('../tools/reader').then((m) => m.GradedReader),
  'popup-reader': () => import('../tools/popup-reader').then((m) => m.PopupReader),
  register: () => import('../tools/register').then((m) => m.RegisterSwitcher),
  'clip-miner': () => import('../tools/clip-miner').then((m) => m.ClipMiner),
  listening: () => import('../tools/listening').then((m) => m.Listening),
  sara: () => import('../tools/sara').then((m) => m.Sara),
  'say-it': () => import('../tools/say-it').then((m) => m.SayIt),
  exam: () => import('../tools/exam').then((m) => m.Exam),
};

function Lazy({ slug, sub }: { slug: string; sub?: string }) {
  const [C, setC] = useState<{ c: ToolComponent } | { error: string } | null>(null);
  useEffect(() => {
    setC(null);
    BUILT[slug]!().then((c) => setC({ c }), (e: unknown) => setC({ error: e instanceof Error ? e.message : String(e) }));
  }, [slug]);
  if (!C) return <p class="muted">Loading…</p>;
  if ('error' in C) return <div class="card error-box">Couldn't load this tool. Check your connection and <a href="" onClick={() => location.reload()}>reload</a>.</div>;
  return <C.c sub={sub} />;
}

/** Shown for a brick that isn't built yet: what it will do, the number it moves, and its spec. */
export function ToolPage({ slug, sub }: { slug: string; sub?: string }) {
  const t = toolBySlug(slug);
  if (!t) return <div class="card">There's no tool called “{slug}”. <a href="#/today">Back to Today</a></div>;
  if (BUILT[slug] && t.status === 'ready') return <Lazy slug={slug} sub={sub} />;
  return (
    <section class="card stack">
      <div class="row">
        <div class="icon"><Icon name={t.slug} /></div>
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
