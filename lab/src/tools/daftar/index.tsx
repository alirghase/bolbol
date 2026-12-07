import { useEffect, useState } from 'preact/hooks';
import { db, metricSeries, type SessionRow } from '../../core/db';
import { errorFamily, wordCount } from '../../core/fa';
import { estimateUsd } from '../../core/claude/models';
import { wordDiff } from '../../core/metrics/wer';
import { settings } from '../../ui/state';
import { go } from '../../ui/router';
import { KeyGate } from '../../ui/KeyGate';
import { FaText } from '../../ui/FaText';
import { WordAlign } from '../../ui/WordAlign';
import { CardReview } from '../../ui/CardReview';
import { MetricTile } from '../../ui/Spark';
import {
  checkEntry, checkScript, counts, createEntry, daftarSessions, promptFor, saveEntry, saveRewrite, setDisputed,
  type DaftarState, type Register,
} from './logic';

const DRAFT = 'bolbol-daftar-draft';

export function Daftar({ sub }: { sub?: string }) {
  return <KeyGate need={['anthropic']} why="Claude corrects tonight's entry and rewrites it in spoken and formal Persian.">{sub ? <EntryView id={sub} /> : <Home />}</KeyGate>;
}

function Home() {
  const [text, setText] = useState(() => localStorage.getItem(DRAFT) ?? '');
  const [register, setRegister] = useState<Register>('spoken');
  const [problem, setProblem] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [past, setPast] = useState<SessionRow[]>([]);
  const [series, setSeries] = useState<number[]>([]);
  useEffect(() => {
    daftarSessions().then(setPast);
    metricSeries('write.errorsPer100').then((r) => setSeries(r.map((x) => x.value)));
  }, []);
  const p = promptFor();
  const words = wordCount(text);
  const sentences = text.split(/[.!?؟。\n]+/).filter((x) => x.trim()).length;

  const check = async () => {
    const why = checkScript(text);
    setProblem(why);
    if (why) return;
    setBusy(true);
    const s = await createEntry(text, register);
    localStorage.removeItem(DRAFT);
    go(`/tool/daftar/${s.id}`);
  };

  return (
    <>
      <section class="card stack">
        <div>
          <div class="overline">Tonight</div>
          <div style={{ fontWeight: 650, fontSize: '1.125rem' }}>{p.en}</div>
          <FaText class="muted">{p.fa}</FaText>
        </div>
        <div class="seg" role="tablist" aria-label="Register">
          <button role="tab" aria-selected={register === 'spoken'} onClick={() => setRegister('spoken')}>Spoken</button>
          <button role="tab" aria-selected={register === 'formal'} onClick={() => setRegister('formal')}>Formal</button>
        </div>
        <textarea dir="rtl" lang="fa" class="fa" style={{ minBlockSize: 160 }} placeholder="امروز…" value={text}
          onInput={(e) => { setText(e.currentTarget.value); localStorage.setItem(DRAFT, e.currentTarget.value); }} />
        <div class="row small muted" style={{ justifyContent: 'space-between' }}>
          <span>{sentences} sentence{sentences === 1 ? '' : 's'} · {words} words</span>
          <span>Aim for 3 to 6</span>
        </div>
        {problem && <div class="error-box">{problem}</div>}
        <button class="btn" disabled={busy || words < 3} onClick={check}>{busy ? 'Saving…' : 'Check my Persian'}</button>
        <p class="small muted" style={{ margin: 0 }}>
          Half-spaces and letters are fixed for free on this phone first. The rest goes to Claude, about ${estimateUsd('correct', 6000, 1500).toFixed(2)} an entry. Your draft is kept if you leave.
        </p>
      </section>

      {series.length > 0 && <MetricTile label="Written errors per 100 words" value={series.at(-1)} before={series.at(-2)} series={series.slice(-20)} />}

      {past.length > 0 && (
        <section class="card stack">
          <h3 style={{ margin: 0 }}>Past entries</h3>
          {past.map((s) => {
            const st = s.analysis as DaftarState;
            return (
              <a key={s.id} href={`#/tool/daftar/${s.id}`} class="row" style={{ textDecoration: 'none', color: 'inherit', borderBlockStart: '1px solid var(--line)', paddingBlockStart: 8, flexWrap: 'nowrap' }}>
                <span class="grow" style={{ overflow: 'hidden' }}>
                  <span class="small muted">{new Date(s.startedAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })}</span>{' '}
                  <FaText>{st.original.slice(0, 40)}{st.original.length > 40 ? '…' : ''}</FaText>
                </span>
                {s.status === 'done' ? <span class="small">{counts(st).errorsPer100.toFixed(1)}/100</span> : <span class="pill next">Open</span>}
              </a>
            );
          })}
        </section>
      )}
    </>
  );
}

function EntryView({ id }: { id: string }) {
  const [s, setS] = useState<SessionRow | null | undefined>(undefined);
  const [running, setRunning] = useState(false);
  const [saving, setSaving] = useState(false);
  useEffect(() => { db.sessions.get(id).then((x) => setS(x ?? null)); }, [id]);
  const st = s?.analysis as DaftarState | undefined;

  const run = async (from: SessionRow) => {
    setRunning(true);
    setS(await checkEntry(from, settings.value));
    setRunning(false);
  };
  useEffect(() => { if (s && st?.stage === 'written' && !st.error && !running) void run(s); }, [s?.id]);

  if (s === undefined) return <p class="muted">Loading…</p>;
  if (!s || !st) return <div class="card">This entry isn't on this device. <a href="#/tool/daftar">Back</a></div>;

  return (
    <>
      <a href="#/tool/daftar" class="small">← All entries</a>
      {st.stage === 'written' && (
        <section class="card stack">
          <h3 style={{ margin: 0 }}>{running ? 'Checking…' : 'Not checked yet'}</h3>
          <FaText as="p">{st.original}</FaText>
          {st.error && <div class="error-box">{st.error}</div>}
          {!running && <button class="btn" onClick={() => run(s)}>{st.error ? 'Try again' : 'Check'}</button>}
          {running && <p class="small muted" style={{ margin: 0 }}>Usually 10 to 15 seconds.</p>}
        </section>
      )}
      {st.stage !== 'written' && st.result && <Results s={s} st={st} setS={setS} saving={saving} onSave={async (cards) => { setSaving(true); setS(await saveEntry(s, cards, settings.value)); setSaving(false); scrollTo(0, 0); }} />}
    </>
  );
}

function Results({ s, st, setS, saving, onSave }: {
  s: SessionRow; st: DaftarState; setS: (s: SessionRow) => void; saving: boolean; onSave: (cards: Parameters<typeof saveEntry>[1]) => void;
}) {
  const r = st.result!;
  const [open, setOpen] = useState<number | null>(null);
  const [rewriting, setRewriting] = useState(false);
  const [rewrite, setRewrite] = useState(st.rewrite ?? '');
  const c = counts(st);
  const done = st.stage === 'done';
  const toggleDispute = async (i: number) => {
    const d = st.disputed.includes(i) ? st.disputed.filter((x) => x !== i) : [...st.disputed, i];
    setS(await setDisputed(s, d));
  };

  return (
    <>
      {done && (
        <section class="card stack" style={{ borderColor: 'var(--pistachio)' }}>
          <h3 style={{ margin: 0 }}>Saved. Habit 7 ticked.</h3>
          <p class="small" style={{ margin: 0 }}>{c.errors} error{c.errors === 1 ? '' : 's'} in {c.words} words ({c.errorsPer100.toFixed(1)} per 100){st.recallScore !== undefined ? `, rewrite from memory ${Math.round(st.recallScore * 100)}%` : ''}.</p>
        </section>
      )}

      {st.repairs.length > 0 && (
        <details class="card">
          <summary><b>{st.repairs.length} mechanical fix{st.repairs.length === 1 ? '' : 'es'}</b> <span class="small muted">(half-spaces, letters, punctuation: not counted)</span></summary>
          <div class="stack small" style={{ marginBlockStart: 8 }}>
            {st.repairs.slice(0, 20).map((x, i) => <div key={i}><FaText>{x.from}</FaText> → <FaText>{x.to}</FaText></div>)}
          </div>
        </details>
      )}

      <section class="card stack">
        <h3 style={{ margin: 0 }}>Corrected</h3>
        {rewriting && !done ? <p class="muted small" style={{ margin: 0 }}>Hidden while you rewrite it from memory.</p> : <WordAlign ops={wordDiff(st.repaired, r.corrected)} />}
        <p class="small" style={{ margin: 0 }}>{r.praise}</p>
      </section>

      {r.errors.length > 0 && (
        <section class="card stack">
          <h3 style={{ margin: 0 }}>Changes ({r.errors.length})</h3>
          {r.errors.map((e, i) => {
            const disputed = st.disputed.includes(i);
            return (
              <div key={i} style={{ background: 'var(--soft)', borderRadius: 12, padding: 10, opacity: disputed ? 0.6 : 1 }}>
                <button onClick={() => setOpen(open === i ? null : i)} style={{ all: 'unset', cursor: 'pointer', display: 'block', inlineSize: '100%' }}>
                  <div class="fa" dir="rtl" lang="fa"><del style={{ color: 'var(--pomegranate)' }}>{e.wrong}</del> ← <b style={{ color: 'var(--pistachio-ink)' }}>{e.right}</b></div>
                  <div class="small muted">{errorFamily(e.type)} · {e.type}{e.again ? ' · ' : ''}{e.again && <b style={{ color: 'var(--pomegranate)' }}>again</b>}</div>
                </button>
                {(open === i || e.unexplained) && (
                  <div class="small stack" style={{ gap: 6, marginBlockStart: 6 }}>
                    <span>{e.explanation}</span>
                    {!done && <button class="btn ghost sm" style={{ justifySelf: 'start' }} onClick={() => toggleDispute(i)}>{disputed ? 'Count it after all' : 'I think this was right'}</button>}
                  </div>
                )}
              </div>
            );
          })}
        </section>
      )}

      {r.top3.length > 0 && (
        <section class="card stack">
          <h3 style={{ margin: 0 }}>Three things to take away</h3>
          <ol class="small" style={{ margin: 0, paddingInlineStart: 20 }}>{r.top3.map((t, i) => <li key={i}>{t.point}</li>)}</ol>
        </section>
      )}

      <section class="card stack">
        <h3 style={{ margin: 0 }}>How a Tehrani would say it</h3>
        <FaText as="p">{r.spoken}</FaText>
        <details>
          <summary class="small">Formal written version</summary>
          <FaText as="p">{r.formal}</FaText>
        </details>
      </section>

      <section class="card stack">
        <h3 style={{ margin: 0 }}>Rewrite it from memory</h3>
        {st.recallScore !== undefined && !rewriting ? (
          <>
            <p class="small" style={{ margin: 0 }}><b>{Math.round(st.recallScore * 100)}%</b> matched the corrected version.</p>
            <WordAlign ops={wordDiff(r.corrected, st.rewrite ?? '')} />
            {!done && <button class="btn ghost" onClick={() => setRewriting(true)}>Try again</button>}
          </>
        ) : !rewriting ? (
          <>
            <p class="small" style={{ margin: 0 }}>Read the corrected version once more, then hide it and type it again. This is the step that makes it stick.</p>
            {!done && <button class="btn ghost" onClick={() => { setRewrite(''); setRewriting(true); }}>Hide it and start</button>}
          </>
        ) : (
          <>
            <textarea dir="rtl" lang="fa" class="fa" value={rewrite} onInput={(e) => setRewrite(e.currentTarget.value)} />
            <button class="btn" disabled={!rewrite.trim()} onClick={async () => { setS(await saveRewrite(s, rewrite)); setRewriting(false); }}>Compare</button>
          </>
        )}
      </section>

      {!done && (
        <section class="card stack">
          <h3 style={{ margin: 0 }}>New cards</h3>
          <CardReview drafts={r.cards} saving={saving} onSave={onSave} />
          <p class="small muted" style={{ margin: 0 }}>This check cost about ${st.costUsd.toFixed(2)}.</p>
        </section>
      )}
    </>
  );
}
