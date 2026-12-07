import { useEffect, useMemo, useState } from 'preact/hooks';
import { db, metricSeries, type ContentRow, type SessionRow } from '../../core/db';
import { estimateUsd } from '../../core/claude/models';
import { key } from '../../core/fa';
import { layout, loadClassifier, type Classifier, type ReadWord } from '../../core/read';
import { settings } from '../../ui/state';
import { go } from '../../ui/router';
import { FaText } from '../../ui/FaText';
import { Icon } from '../../ui/Icon';
import { ReadText } from '../../ui/ReadText';
import { GlossSheet } from '../../ui/GlossSheet';
import { MetricTile } from '../../ui/Spark';
import { hear } from '../../ui/speak';
import {
  THEMES, addLookup, alignedSentences, finishStory, generateStory, getBudget, libraryContent, loadLibrary, mineSentence, openStory, rs,
  stories, storyCoverage, type StoryRequest,
} from './logic';

export function GradedReader({ sub }: { sub?: string }) {
  return sub ? <Story id={sub} /> : <Library />;
}

/** Known words for a story: names of its people and places count as known. */
function useClassifier(targets?: string[], names?: string[]): Classifier | undefined {
  const [c, setC] = useState<Classifier>();
  useEffect(() => {
    loadClassifier(targets).then((cl) => {
      for (const n of names ?? []) for (const k of [key(n)]) cl.known.add(k);
      setC(cl);
    });
  }, [targets?.join('|'), names?.join('|')]);
  return c;
}

function Library() {
  const [list, setList] = useState<ContentRow[] | null>(null);
  const [error, setError] = useState<string>();
  const [series, setSeries] = useState<number[]>([]);
  const c = useClassifier();
  useEffect(() => {
    (async () => {
      try { for (const s of await loadLibrary()) await libraryContent(s); } catch { setError("Couldn't load the story library. It loads offline after your first visit."); }
      setList(await stories());
      setSeries((await metricSeries('read.lookupsPer100')).filter((m) => m.tool === 'reader').map((m) => m.value));
    })();
  }, []);
  const next = list?.find((s) => s.status !== 'done');

  return (
    <>
      {next && (
        <a class="card hero stack" href={`#/tool/reader/${next.id}`} style={{ textDecoration: 'none' }}>
          <span class="overline">Tonight's story</span>
          <bdi dir="auto" style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 600 }}>{next.title}</bdi>
          <span class="small muted">{wordsOf(next)} words · Tehrani and written · {next.status === 'started' ? 'carry on' : 'new'}</span>
        </a>
      )}
      {error && <div class="error-box">{error}</div>}
      {list && list.length > 0 && (
        <section class="card list">
          {list.map((s) => {
            const cov = c && s.paragraphs ? storyCoverage(s.paragraphs, c, [...(s.targets ?? []), ...(s.names ?? [])]) : undefined;
            return (
              <a class="tool ready" href={`#/tool/reader/${s.id}`}>
                <div class="icon"><Icon name={s.status === 'done' ? 'check' : 'reader'} /></div>
                <div class="grow">
                  <bdi dir="auto" class="name">{s.title}</bdi>
                  <div class="small muted">{wordsOf(s)} words{cov ? ` · you know ${Math.round(cov.spoken * 100)}%` : ''}{s.origin === 'generated' ? ' · written for you' : ''}</div>
                </div>
                <span class="go"><Icon name="chevron" /></span>
              </a>
            );
          })}
        </section>
      )}
      <NewStory c={c} />
      <MetricTile label="Lookups per 100 words" value={series.at(-1)} before={series.at(-2)} series={series.slice(-20)} empty="Read a story to see this. It starts near 15; the aim is under 3." />
    </>
  );
}

const wordsOf = (s: ContentRow) => (s.text ?? '').split(/\s+/).filter(Boolean).length;

function NewStory({ c }: { c: Classifier | undefined }) {
  const [req, setReq] = useState<StoryRequest>(() => ({ theme: 'Tehran life', length: 150, budget: getBudget(), register: 'both' }));
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const hasKey = !!settings.value.keys.anthropic;
  const cost = estimateUsd('generate', 30_000, req.length * 6);
  const make = async () => {
    if (!c) return;
    setBusy(true);
    setError(undefined);
    try {
      const g = await generateStory(req, c, settings.value);
      if (g.warning) sessionStorage.setItem('bolbol-reader-warning', g.warning);
      go(`/tool/reader/${g.content.id}`);
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); setBusy(false); }
  };
  return (
    <details class="card">
      <summary><h3 style={{ margin: 0 }}>Write me a new story</h3></summary>
      <div class="stack" style={{ marginBlockStart: 12 }}>
        <label class="field">Theme
          <select value={req.theme} onChange={(e) => setReq({ ...req, theme: e.currentTarget.value })}>{THEMES.map((t) => <option>{t}</option>)}</select>
        </label>
        <div class="field">Length
          <div class="seg">{([150, 300, 600] as const).map((n) => <button aria-selected={req.length === n} onClick={() => setReq({ ...req, length: n })}>{n} words</button>)}</div>
        </div>
        <div class="field">New words
          <div class="seg">{[3, 4, 5, 6, 8].map((n) => <button aria-selected={req.budget === n} onClick={() => setReq({ ...req, budget: n })}>{n}</button>)}</div>
        </div>
        <div class="field">Read mostly in
          <div class="seg">{(['spoken', 'formal', 'both'] as const).map((r) => <button aria-selected={req.register === r} onClick={() => setReq({ ...req, register: r })}>{r === 'spoken' ? 'Tehrani' : r === 'formal' ? 'Written' : 'Both'}</button>)}</div>
        </div>
        {error && <div class="error-box">{error}</div>}
        <button class="btn ghost" disabled={busy || !hasKey || !c} onClick={make}>{busy ? 'Writing it… (about a minute)' : `Write it · about $${cost.toFixed(2)}`}</button>
        <div class="small muted">
          {hasKey ? 'Claude writes it from words you know; Bolbol checks every word on this phone and asks for a rewrite if more than 5% are new.' : <>Writing new stories needs your Anthropic key: <a href="#/settings">add it in Settings</a>. The library above works without it.</>}
        </div>
      </div>
    </details>
  );
}

function Story({ id }: { id: string }) {
  const [content, setContent] = useState<ContentRow | null>();
  const [s, setS] = useState<SessionRow>();
  const [mode, setMode] = useState<'spoken' | 'formal'>('spoken');
  const [flip, setFlip] = useState<Set<number>>(new Set());
  const [active, setActive] = useState<ReadWord>();
  const [keep, setKeep] = useState<number>();
  const [note, setNote] = useState<string>();
  const [after, setAfter] = useState(false);
  const warning = useMemo(() => { const w = sessionStorage.getItem('bolbol-reader-warning'); sessionStorage.removeItem('bolbol-reader-warning'); return w; }, [id]);
  useEffect(() => {
    db.content.get(id).then(async (c) => {
      setContent(c ?? null);
      if (c) setS(await openStory(c));
    });
  }, [id]);
  const c = useClassifier(content?.targets, content?.names);
  const paras = content?.paragraphs ?? [];
  const regOf = (i: number) => (flip.has(i) ? (mode === 'spoken' ? 'formal' : 'spoken') : mode);
  const views = useMemo(() => (c ? paras.map((p, i) => layout(p[regOf(i)], c, i * 100)) : undefined), [c, paras, mode, flip]);

  if (content === undefined || !s || (content && !views)) return <p class="muted">Loading…</p>;
  if (content === null || !views) return <div class="card">This story is gone. <a href="#/tool/reader">Back to the library</a></div>;
  const st = rs(s);
  if (after || st.doneAt) return <After content={content} s={s} onDone={setS} />;

  const all = views.flatMap((v) => v.paragraphs);
  const sentences = Object.fromEntries(views.flatMap((v, i) => v.sentences.map((x, j) => [i * 100 + j, x])));
  const tap = async (w: ReadWord) => { setActive(w); setS(await addLookup(s, w.id)); };
  const toggle = (i: number) => { const n = new Set(flip); if (n.has(i)) n.delete(i); else n.add(i); setFlip(n); };
  const mine = async (i: number, sent: { spoken: string; formal?: string }) => {
    const r = await mineSentence(s, content, i, sent, settings.value);
    setNote(r === 'saved' ? 'Kept as a card, with both registers.' : 'Already a card.');
    setKeep(undefined);
    setS((await db.sessions.get(s.id))!);
  };

  return (
    <>
      <div class="seg" role="tablist" aria-label="Register">
        <button role="tab" aria-selected={mode === 'spoken'} onClick={() => { setMode('spoken'); setFlip(new Set()); }}>Tehrani</button>
        <button role="tab" aria-selected={mode === 'formal'} onClick={() => { setMode('formal'); setFlip(new Set()); }}>Written</button>
      </div>
      {warning && <div class="banner">{warning}</div>}
      <section class="card stack">
        <bdi dir="auto" style={{ fontFamily: 'var(--font-display)', fontSize: '1.3rem', fontWeight: 600 }}>{content.title}</bdi>
        <div class="read-stats">
          <span><b>{st.lookups.length}</b> lookups</span>
          <span><b>{st.mined.length}</b> of 3 sentences kept</span>
        </div>
        {all.map((p, i) => (
          <div class="read-para">
            <ReadText paragraphs={[p]} onTap={tap} active={active?.id} big />
            <div class="row para-tools">
              <button class="chip" onClick={() => toggle(i)} aria-pressed={flip.has(i)}>{regOf(i) === 'spoken' ? 'Written' : 'Tehrani'}</button>
              <button class="chip" onClick={() => hear(paras[i]![regOf(i)], 0.8)}><Icon name="sound" size={16} /> 0.8×</button>
              <button class="chip" onClick={() => setKeep(keep === i ? undefined : i)} aria-pressed={keep === i}><Icon name="star" size={16} /> Keep one</button>
            </div>
            {keep === i && (
              <div class="stack" style={{ gap: 6 }}>
                {alignedSentences(paras[i]!).map((x) => (
                  <button class="btn ghost" style={{ blockSize: 'auto', minBlockSize: 44, paddingBlock: 8, justifyContent: 'flex-start' }} onClick={() => mine(i, x)}><FaText>{x.spoken}</FaText></button>
                ))}
              </div>
            )}
          </div>
        ))}
        {note && <div class="small" style={{ color: 'var(--success)' }}>{note}</div>}
        <div class="small faint">Underlined: new to you. Teal: this story's new words. Tap any word. Read it aloud once in Tehrani.</div>
      </section>
      <button class="btn" onClick={() => setAfter(true)}>I've read it</button>
      {active && (
        <GlossSheet word={active} onClose={() => setActive(undefined)}
          ctx={{ tool: 'reader', sentence: sentences[active.sentence] ?? '', ...(c?.lex ? { lex: c.lex } : {}), sessionId: s.id, title: content.title }} />
      )}
    </>
  );
}

function After({ content, s, onDone }: { content: ContentRow; s: SessionRow; onDone: (s: SessionRow) => void }) {
  const st = rs(s);
  const qs = content.questions ?? [];
  const [shown, setShown] = useState<Set<number>>(new Set());
  const [answers, setAnswers] = useState<(boolean | undefined)[]>(st.answers ?? qs.map(() => undefined));
  const [busy, setBusy] = useState(false);
  const finish = async (rating: 'easy' | 'right' | 'hard') => {
    setBusy(true);
    onDone(await finishStory(s, content, answers.map((a) => a === true), rating));
  };
  if (st.doneAt) {
    const right = (st.answers ?? []).filter(Boolean).length;
    const per100 = s.wordCount ? (Math.round((1000 * st.lookups.length) / s.wordCount) / 10).toFixed(1) : '0';
    return (
      <section class="card stack">
        <h2 style={{ margin: 0 }}>Read</h2>
        <div class="muted">{s.wordCount} words, {st.lookups.length} lookups ({per100} per 100), {right} of {qs.length} questions, {st.mined.length} sentences kept.</div>
        <a class="btn" href="#/tool/reader">Back to the library</a>
      </section>
    );
  }
  return (
    <>
      <section class="card stack">
        <h2 style={{ margin: 0 }}>Three questions</h2>
        <div class="small muted">Answer out loud in Persian, then check.</div>
        {qs.map((q, i) => (
          <div class="stack" style={{ gap: 6 }}>
            <FaText as="p" class="reg-text flat">{q.q}</FaText>
            {shown.has(i) ? (
              <>
                <FaText as="p" class="muted flat">{q.a}</FaText>
                <div class="row" style={{ gap: 8 }}>
                  <button class="chip" aria-pressed={answers[i] === true} onClick={() => setAnswers(answers.map((a, j) => (j === i ? true : a)))}>I got it</button>
                  <button class="chip" aria-pressed={answers[i] === false} onClick={() => setAnswers(answers.map((a, j) => (j === i ? false : a)))}>I didn't</button>
                </div>
              </>
            ) : <button class="chip" style={{ justifySelf: 'start' }} onClick={() => setShown(new Set([...shown, i]))}>Show the answer</button>}
          </div>
        ))}
      </section>
      <section class="card stack">
        <h3 style={{ margin: 0 }}>How was it?</h3>
        <div class="small muted">This sets how many new words the next story has.</div>
        <div class="row" style={{ gap: 8 }}>
          <button class="btn ghost grow" style={{ paddingInline: 8 }} disabled={busy} onClick={() => finish('easy')}>Easy</button>
          <button class="btn grow" style={{ paddingInline: 8 }} disabled={busy} onClick={() => finish('right')}>Just right</button>
          <button class="btn ghost grow" style={{ paddingInline: 8 }} disabled={busy} onClick={() => finish('hard')}>Hard</button>
        </div>
      </section>
    </>
  );
}
