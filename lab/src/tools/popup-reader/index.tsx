import { useEffect, useMemo, useState } from 'preact/hooks';
import { db, metricSeries, type SessionRow } from '../../core/db';
import { knownShare, layout, loadClassifier, type Classifier, type ReadWord } from '../../core/read';
import { settings } from '../../ui/state';
import { go } from '../../ui/router';
import { ReadText } from '../../ui/ReadText';
import { GlossSheet } from '../../ui/GlossSheet';
import { MetricTile } from '../../ui/Spark';
import { SAMPLE, addLookup, checkText, createRead, finishRead, popupSessions, prefetchOnce, st, textOf } from './logic';

const DRAFT = 'bolbol-popup-draft';

export function PopupReader({ sub }: { sub?: string }) {
  return sub ? <Reader id={sub} /> : <Home />;
}

function Home() {
  const [text, setText] = useState(() => localStorage.getItem(DRAFT) ?? '');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [problem, setProblem] = useState<string>();
  const [past, setPast] = useState<SessionRow[]>([]);
  const [series, setSeries] = useState<number[]>([]);
  useEffect(() => {
    popupSessions().then(setPast);
    metricSeries('read.lookupsPer100').then((r) => setSeries(r.map((x) => x.value)));
  }, []);
  const open = async () => {
    const why = checkText(text);
    setProblem(why);
    if (why) return;
    const s = await createRead({ text, title, url });
    localStorage.removeItem(DRAFT);
    go(`/tool/popup-reader/${s.id}`);
  };
  return (
    <>
      <section class="card stack">
        <div>
          <h2 style={{ margin: 0 }}>Read anything</h2>
          <p class="muted" style={{ marginBlock: '4px 0' }}>
            Paste Persian from anywhere: BBC Persian, a post, a page. Tap any word for its meaning here, its vowels, its parts and how a Tehrani would say it.
          </p>
        </div>
        <textarea dir="rtl" lang="fa" class="fa" style={{ minBlockSize: 150 }} placeholder="متن فارسی را اینجا بگذارید…" value={text}
          onInput={(e) => { setText(e.currentTarget.value); localStorage.setItem(DRAFT, e.currentTarget.value); }} />
        <input type="text" placeholder="Title (optional)" value={title} onInput={(e) => setTitle(e.currentTarget.value)} />
        <input type="url" inputMode="url" placeholder="Link to the original (optional)" value={url} onInput={(e) => setUrl(e.currentTarget.value)} />
        {problem && <div class="error-box">{problem}</div>}
        <button class="btn" disabled={!text.trim()} onClick={open}>Read it</button>
        <div class="row small muted" style={{ justifyContent: 'space-between' }}>
          <span>The text stays on this phone. Only words you don't know go to Claude.</span>
          {!text.trim() && <button class="btn ghost sm" onClick={() => setText(SAMPLE)}>Try a sample</button>}
        </div>
      </section>
      <MetricTile label="Lookups per 100 words" value={series.at(-1)} before={series.at(-2)} series={series.slice(-20)} empty="Read one text to see how often you reach for help. The aim is under 3." />
      {past.length > 0 && (
        <section class="card list">
          {past.slice(0, 12).map((s) => (
            <a class="tool ready" href={`#/tool/popup-reader/${s.id}`}>
              <div class="grow">
                <bdi dir="auto" class="name">{st(s).title}</bdi>
                <div class="small muted">{st(s).words} words · {st(s).lookups.length} lookups{st(s).doneAt ? '' : ' · unfinished'}</div>
              </div>
            </a>
          ))}
        </section>
      )}
    </>
  );
}

function Reader({ id }: { id: string }) {
  const [s, setS] = useState<SessionRow | null>();
  const [text, setText] = useState('');
  const [c, setC] = useState<Classifier>();
  const [active, setActive] = useState<ReadWord>();
  const [bump, setBump] = useState(0);
  useEffect(() => {
    (async () => {
      const row = await db.sessions.get(id);
      if (!row) { setS(null); return; }
      setS(row);
      const t = await textOf(row);
      setText(t);
      const cl = await loadClassifier();
      setC(cl);
      if (navigator.onLine) prefetchOnce(row, t, cl, settings.value).then(setS);
    })();
  }, [id]);
  const view = useMemo(() => (c ? layout(text, c) : undefined), [text, c, bump]);

  if (s === undefined || (s && !view)) return <p class="muted">Loading…</p>;
  if (s === null || !view) return <div class="card">This text is gone. <a href="#/tool/popup-reader">Paste a new one</a></div>;
  const state = st(s);
  const unknown = view.words.length ? Math.round(100 * (1 - knownShare(view.words))) : 0;
  const tap = async (w: ReadWord) => {
    setActive(w);
    setS(await addLookup(s, w.id));
  };

  return (
    <>
      <section class="card stack">
        <div class="row" style={{ justifyContent: 'space-between' }}>
          <bdi dir="auto" style={{ fontWeight: 650 }}>{state.title}</bdi>
          {state.url && <a class="small" href={state.url} target="_blank" rel="noopener">Original</a>}
        </div>
        <div class="read-stats">
          <span><b>{view.words.length}</b> words</span>
          <span><b>{unknown}%</b> new to you</span>
          <span><b>{state.lookups.length}</b> lookups</span>
        </div>
        <ReadText paragraphs={view.paragraphs} onTap={tap} active={active?.id} big />
        <div class="small faint">Underlined: new to you. Dotted: words you're learning. Tap any word.</div>
      </section>
      {state.doneAt ? (
        <section class="card stack">
          <h2 style={{ margin: 0 }}>Read</h2>
          <div class="muted">{state.lookups.length} lookups in {view.words.length} words: {(Math.round((1000 * state.lookups.length) / Math.max(1, view.words.length)) / 10).toFixed(1)} per 100. Now read it aloud once, the Tehrani way.</div>
          <a class="btn ghost" href="#/tool/popup-reader">Read something else</a>
        </section>
      ) : (
        <button class="btn" onClick={async () => setS(await finishRead(s))}>Done reading</button>
      )}
      {active && (
        <GlossSheet word={active} prefetched={state.glosses[active.id]}
          ctx={{ tool: 'popup-reader', sentence: view.sentences[active.sentence] ?? '', ...(c?.lex ? { lex: c.lex } : {}), sessionId: s.id, title: state.title, ...(state.url ? { url: state.url } : {}) }}
          onClose={() => setActive(undefined)}
          onKnown={() => { loadClassifier().then((cl) => { setC(cl); setBump(bump + 1); }); }} />
      )}
    </>
  );
}
