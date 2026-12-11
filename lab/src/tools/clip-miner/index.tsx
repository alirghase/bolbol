import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { db, type ContentRow, type SessionRow } from '../../core/db';
import { estimateUsd } from '../../core/claude/models';
import { dueCards } from '../../core/srs/review';
import { knownKeys } from '../../core/srs/vocab';
import { loadAudio } from '../../core/speech/audio-store';
import { MISS_TAGS } from '../../core/listen/drill';
import { saveRelisten } from '../../core/listen/relisten';
import { SOURCES, STEPS } from '../../core/listen/sources';
import { settings } from '../../ui/state';
import { go } from '../../ui/router';
import { FaText } from '../../ui/FaText';
import { Icon } from '../../ui/Icon';
import { ListenReview } from '../../ui/ListenReview';
import { SegmentDrill, type Gloss } from '../../ui/SegmentDrill';
import { useSegmentPlayer } from '../../ui/player';
import {
  DEFAULT_WINDOW, WINDOWS, clipSessions, createClip, deleteClip, fetchAudio, finishDrill, newWindow, pickTranscriber, processWindow,
  saveResult, seriesNames, type ClipState,
} from './logic';

export function ClipMiner({ sub }: { sub?: string }) {
  if (sub === 'review') return <ListenReview tool="clip-miner" back="#/tool/clip-miner" />;
  const [id, more] = (sub ?? '').split('/');
  if (id && more === 'relisten') return <Relisten id={id} />;
  return id ? <ClipView id={id} /> : <Home />;
}

const fmt = (s: number) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;

function Home() {
  const [past, setPast] = useState<SessionRow[]>([]);
  const [due, setDue] = useState(0);
  const [file, setFile] = useState<File | undefined>();
  const [link, setLink] = useState('');
  const [title, setTitle] = useState('');
  const [series, setSeries] = useState('');
  const [busy, setBusy] = useState<string | undefined>();
  const [problem, setProblem] = useState<string | undefined>();
  useEffect(() => {
    clipSessions().then(setPast);
    dueCards('clip-miner').then((c) => setDue(c.length));
  }, []);

  const add = async () => {
    setProblem(undefined);
    try {
      let f = file;
      if (!f && link.trim()) {
        setBusy('Downloading to this device…');
        f = await fetchAudio(link.trim(), settings.value);
      }
      if (!f) return setProblem('Pick an audio file, or paste a link to one.');
      setBusy('Saving on this device…');
      const s = await createClip({ file: f, title, url: link, series });
      go(`/tool/clip-miner/${s.id}`);
    } catch (e) {
      setProblem(e instanceof Error ? e.message : String(e));
      setBusy(undefined);
    }
  };

  return (
    <>
      {due > 0 && (
        <section class="card row">
          <div class="grow">
            <div style={{ fontWeight: 700 }}>{due} listening card{due === 1 ? '' : 's'} to review</div>
            <div class="small muted">Hear it, say it, then check</div>
          </div>
          <a class="btn sm" href="#/tool/clip-miner/review">Review</a>
        </section>
      )}

      <section class="card stack">
        <div>
          <h2 style={{ margin: 0 }}>Mine a clip</h2>
          <p class="muted" style={{ marginBlock: '4px 0' }}>
            Add any Persian audio you have: a podcast episode, your friend's voice note, a scene you recorded. Pick 90 seconds, then
            play, type what you hear and see what you missed.
          </p>
        </div>
        <label class="btn ghost" style={{ position: 'relative' }}>
          {file ? <bdi dir="auto">{file.name}</bdi> : 'Choose an audio file'}
          <input type="file" accept="audio/*,.opus,.m4a,.mp3,.ogg,.wav,.aac" style={{ position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }}
            onChange={(e) => { const f = e.currentTarget.files?.[0]; setFile(f); if (f && !title) setTitle(f.name.replace(/\.[^.]+$/, '')); }} />
        </label>
        <input type="text" inputMode="url" placeholder="Or paste a link to an audio file (mp3, m4a)" value={link} onInput={(e) => setLink(e.currentTarget.value)} />
        <input type="text" placeholder="Title, e.g. Channel B, episode 12" value={title} onInput={(e) => setTitle(e.currentTarget.value)} />
        <input type="text" list="clip-series" placeholder="Series (optional): clips from the same show" value={series} onInput={(e) => setSeries(e.currentTarget.value)} />
        <datalist id="clip-series">{seriesNames(past).map((n) => <option value={n} />)}</datalist>
        {problem && <div class="error-box">{problem}</div>}
        <button class="btn" disabled={!!busy || (!file && !link.trim())} onClick={add}>{busy ?? 'Add clip'}</button>
        <div class="small muted">The audio stays on this device. Only the part you pick goes to your transcriber.</div>
      </section>

      {past.length > 0 && (
        <>
          <h3 class="section-title">Your clips</h3>
          <section class="card list">
            {past.slice(0, 20).map((s) => {
              const st = s.analysis as ClipState;
              const label = st.stage === 'done'
                ? `${st.summary?.wer !== undefined ? `${Math.round(st.summary.wer * 100)}% missed · ` : ''}${st.cardIds.length} cards`
                : st.stage === 'drill' ? `${st.results.length} of ${st.segments.length} drilled` : 'pick a part';
              return (
                <a class="tool ready" href={`#/tool/clip-miner/${s.id}`}>
                  <div class="icon"><Icon name="clip-miner" /></div>
                  <div class="grow">
                    <div class="name"><bdi dir="auto">{st.title}</bdi></div>
                    <div class="small muted">{st.series ? <><bdi dir="auto">{st.series}</bdi> · </> : ''}{label}</div>
                  </div>
                  <span class="go"><Icon name="chevron" size={20} /></span>
                </a>
              );
            })}
          </section>
        </>
      )}

      <h3 class="section-title">Where to find audio <span class="faint">links to the originals</span></h3>
      {STEPS.map((step) => (
        <details class="card">
          <summary><div class="grow"><div style={{ fontWeight: 600 }}>{step.title}</div><div class="small muted">{step.line}</div></div></summary>
          <div class="stack" style={{ marginBlockStart: 12 }}>
            {SOURCES.filter((x) => x.step === step.id).map((x) => (
              <a href={x.href} target="_blank" rel="noopener" style={{ color: 'inherit', textDecoration: 'none' }}>
                <div class="row" style={{ gap: 8 }}>
                  <span style={{ fontWeight: 600, color: 'var(--accent)' }}>{x.name}</span>
                  {x.fa && <FaText class="muted">{x.fa}</FaText>}
                  <Icon name="external" size={16} />
                </div>
                <div class="small muted">{x.why}</div>
              </a>
            ))}
          </div>
        </details>
      ))}
    </>
  );
}

function useSession(id: string) {
  const [s, setS] = useState<SessionRow | null | undefined>(undefined);
  useEffect(() => { db.sessions.get(id).then((r) => setS(r ?? null)); }, [id]);
  return [s, setS] as const;
}

function ClipView({ id }: { id: string }) {
  const [s, setS] = useSession(id);
  if (s === undefined) return <p class="muted">Loading…</p>;
  if (s === null) return <div class="card">This clip is gone. <a href="#/tool/clip-miner">Add a new one</a></div>;
  const st = s.analysis as ClipState;
  if (st.stage === 'window') return <WindowPicker s={s} onChange={setS} />;
  if (st.stage === 'drill') return <Drill s={s} onChange={setS} />;
  return <Done s={s} onChange={setS} />;
}

function WindowPicker({ s, onChange }: { s: SessionRow; onChange: (s: SessionRow) => void }) {
  const st = s.analysis as ClipState;
  const [blob, setBlob] = useState<Blob | undefined>();
  const [missing, setMissing] = useState(false);
  const player = useSegmentPlayer(blob);
  const [length, setLength] = useState(st.window?.length ?? DEFAULT_WINDOW);
  const [start, setStart] = useState(st.window ? Math.min(st.window.start + st.window.length, Math.max(0, (st.original.durationSec ?? 0) - 30)) : 0);
  const [step, setStep] = useState<string | undefined>();
  const abort = useRef<AbortController | undefined>(undefined);
  useEffect(() => { loadAudio(st.original.path).then((b) => (b ? setBlob(b) : setMissing(true))); }, [s.id]);
  const duration = st.original.durationSec || player.duration || 0;
  const maxStart = Math.max(0, Math.floor(duration - Math.min(length, duration)));
  const len = duration ? Math.min(length, duration) : length;
  const transcriber = pickTranscriber(settings.value);
  const hasClaude = !!settings.value.keys.anthropic;

  const run = async () => {
    abort.current = new AbortController();
    setStep('Starting…');
    const known = await knownKeys();
    const next = await processWindow(s, Math.min(start, maxStart), len, settings.value, known, setStep, abort.current.signal);
    setStep(undefined);
    onChange(next);
  };

  if (missing) {
    return (
      <section class="card stack">
        <p style={{ margin: 0 }}>The audio for “<bdi dir="auto">{st.title}</bdi>” isn't on this device any more.</p>
        <button class="btn ghost" onClick={async () => { await deleteClip(s); go('/tool/clip-miner'); }}>Remove this clip</button>
      </section>
    );
  }

  return (
    <>
      <section class="card stack">
        <div>
          <h2 style={{ margin: 0 }}><bdi dir="auto">{st.title}</bdi></h2>
          <div class="small muted">{duration ? `${fmt(duration)} long` : 'Reading the file…'}{st.series ? <> · <bdi dir="auto">{st.series}</bdi></> : null}</div>
        </div>
        <div class="small muted">Pick the part to work on. 90 seconds is about 15 segments: one sitting.</div>
        <div class="seg" role="tablist" aria-label="Length">
          {WINDOWS.map((w) => <button role="tab" aria-selected={length === w} onClick={() => setLength(w)}>{w / 60 >= 1 && w % 60 === 0 ? `${w / 60} min` : `${w} s`}</button>)}
        </div>
        <label class="stack" style={{ gap: 6 }}>
          <span class="row small" style={{ justifyContent: 'space-between' }}>
            <span>From <b>{fmt(Math.min(start, maxStart))}</b> to <b>{fmt(Math.min(start, maxStart) + len)}</b></span>
          </span>
          <input type="range" min={0} max={maxStart} step={1} value={Math.min(start, maxStart)} disabled={!maxStart}
            onInput={(e) => setStart(Number(e.currentTarget.value))} style={{ inlineSize: '100%', padding: 0, background: 'none' }} aria-label="Start time" />
        </label>
        <button class="btn ghost" disabled={!player.ready} onClick={() => (player.playing ? player.stop() : player.play(Math.min(start, maxStart), Math.min(start, maxStart) + len))}>
          <Icon name="play" size={20} /> {player.playing ? 'Stop' : 'Preview this part'}
        </button>
        {step ? (
          <div class="banner" style={{ background: 'var(--accent-soft)', color: 'var(--ink)' }}>{step}</div>
        ) : (
          <>
            {st.error && <div class="error-box">{st.error}</div>}
            {!transcriber || !hasClaude ? (
              <div class="banner">
                {!transcriber ? 'Transcribing needs an Azure or OpenAI key, or the local bridge. ' : ''}
                {!hasClaude ? 'Cleaning up and glossing needs your Anthropic key. ' : ''}
                <a href="#/settings">Add them in Settings</a>
              </div>
            ) : (
              <div class="small muted">
                {transcriber.label}{transcriber.caps.words ? '' : ' (no word times: segments will be approximate; Azure or the bridge is better here)'}.
                Claude cleanup about ${estimateUsd('extract', 4000, 2000).toFixed(3)}.
              </div>
            )}
            <button class="btn" disabled={!transcriber || !hasClaude || !player.ready} onClick={run}>Transcribe this part</button>
          </>
        )}
      </section>
      {st.url && <a class="small" href={st.url} target="_blank" rel="noopener">Open the original</a>}
    </>
  );
}

function Drill({ s, onChange }: { s: SessionRow; onChange: (s: SessionRow) => void }) {
  const st = s.analysis as ClipState;
  const [blob, setBlob] = useState<Blob | undefined>();
  const [known, setKnown] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  const player = useSegmentPlayer(blob);
  useEffect(() => {
    if (st.window) loadAudio(st.window.path).then(setBlob);
    knownKeys().then(setKnown);
  }, [s.id]);
  const glosses = useMemo(() => new Map<string, Gloss>(st.glosses.map((g) => [g.key, { gloss: g.gloss, tr: g.tr }])), [st.glosses]);
  const ref = useRef(s);
  ref.current = s;

  if (busy) return <p class="muted">Saving…</p>;
  if (!st.segments.length) return <div class="card">Nothing to drill in this part. <button class="btn ghost" onClick={async () => onChange(await newWindow(s))}>Pick another part</button></div>;
  return (
    <>
      {st.approxTimes && <div class="banner">Segment times are estimated (your transcriber gives no word times), so a segment may start a word early or late.</div>}
      <SegmentDrill tool="clip-miner"
        segments={st.segments}
        player={player}
        known={known}
        glosses={glosses}
        results={st.results}
        onResult={async (r) => { const n = await saveResult(ref.current, r); ref.current = n; onChange(n); }}
        onDone={async () => { setBusy(true); onChange(await finishDrill(ref.current)); setBusy(false); }}
      />
      <button class="btn ghost" onClick={async () => { setBusy(true); onChange(await finishDrill(ref.current)); setBusy(false); }}>
        Stop here and see the summary
      </button>
    </>
  );
}

function Done({ s, onChange }: { s: SessionRow; onChange: (s: SessionRow) => void }) {
  const st = s.analysis as ClipState;
  const sum = st.summary;
  const missed = sum ? MISS_TAGS.map((t) => ({ ...t, n: sum.tags[t.id] })).filter((t) => t.n) : [];
  const gl = new Map(st.glosses.map((g) => [g.key, g]));
  return (
    <>
      <section class="card stack">
        <h2 style={{ margin: 0 }}>Clip done</h2>
        <div class="stats" style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }}>
          <div class="stat" style={{ padding: 0 }}>
            <div class="overline">Words missed</div>
            <div class="num">{sum?.wer !== undefined ? Math.round(sum.wer * 100) : '–'}<span class="unit">%</span></div>
          </div>
          <div class="stat" style={{ padding: 0 }}>
            <div class="overline">New cards</div>
            <div class="num">{st.cardIds.length}</div>
          </div>
        </div>
        <div class="small muted">
          {sum?.wer !== undefined ? 'Your goal: under 40% this month, under 10% by June. ' : 'Type at least one segment next time to measure how much you catch. '}
          {sum && sum.quick.got + sum.quick.partly + sum.quick.lost > 0 && `Without typing: ${sum.quick.got} got, ${sum.quick.partly} partly, ${sum.quick.lost} lost.`}
        </div>
        {missed.length > 0 && (
          <div class="row" style={{ gap: 6 }}>
            {missed.map((t) => <span class="pill planned">{t.label}: {t.n}</span>)}
          </div>
        )}
        <div class="small muted">It comes back tomorrow on Today, to hear once more at full speed with no text.</div>
        {st.cardIds.length > 0 && <a class="btn" href="#/tool/clip-miner/review">Review the new cards</a>}
        <button class="btn ghost" onClick={async () => onChange(await newWindow(s))}>Drill another part of this file</button>
        {st.url && <a class="small" href={st.url} target="_blank" rel="noopener">Open the original</a>}
      </section>

      {sum && sum.newWords.length > 0 && (
        <section class="card stack" style={{ gap: 6 }}>
          <h3 style={{ margin: 0 }}>New words you met</h3>
          {sum.newWords.map((w) => (
            <div><FaText style={{ fontWeight: 700 }}>{w.form}</FaText> <span class="muted">{gl.get(w.key)?.gloss ?? ''}</span></div>
          ))}
        </section>
      )}

      {st.reduced.length > 0 && (
        <section class="card stack" style={{ gap: 6 }}>
          <h3 style={{ margin: 0 }}>Said short</h3>
          <div class="small muted">How these were said, and how they are written in full.</div>
          {st.reduced.map((r) => <div><FaText style={{ fontWeight: 700 }}>{r.form}</FaText> <span class="muted">←</span> <FaText>{r.full}</FaText></div>)}
        </section>
      )}

      <details class="card">
        <summary style={{ cursor: 'pointer', fontWeight: 600 }}>Full transcript</summary>
        <div class="stack" style={{ marginBlockStart: 12 }}>
          {st.segments.map((g) => (
            <div class="turn"><FaText as="div">{g.fa}</FaText><div class="small muted">{g.en}</div></div>
          ))}
        </div>
      </details>
    </>
  );
}

function Relisten({ id }: { id: string }) {
  const [c, setC] = useState<ContentRow | null | undefined>();
  const [s] = useSession(id);
  const [blob, setBlob] = useState<Blob | undefined>();
  const [rated, setRated] = useState<number | undefined>();
  const player = useSegmentPlayer(blob);
  useEffect(() => { db.content.get(id).then((r) => setC(r ?? null)); }, [id]);
  useEffect(() => {
    const st = s?.analysis as ClipState | undefined;
    if (st?.window) loadAudio(st.window.path).then(setBlob);
  }, [s]);
  if (c === undefined || s === undefined) return <p class="muted">Loading…</p>;
  if (!c || !s) return <div class="card">This clip is gone.</div>;
  const st = s.analysis as ClipState;
  const rate = async (n: 1 | 2 | 3 | 4 | 5) => { await saveRelisten(id, n, 'clip-miner'); setRated(n); player.stop(); };
  return (
    <section class="card stack">
      <h2 style={{ margin: 0 }}>Re-listen: <bdi dir="auto">{c.title}</bdi></h2>
      <p class="muted" style={{ margin: 0 }}>Full speed, no text. Just listen, then say how clear it was.</p>
      <button class="btn ghost" disabled={!player.ready} onClick={() => (player.playing ? player.stop() : player.play(0))}>
        <Icon name="play" size={20} /> {player.playing ? 'Pause' : 'Play'}
      </button>
      {rated === undefined ? (
        <>
          <div class="small muted">How clear was it? 1 = lost, 5 = every word</div>
          <div class="seg" role="radiogroup" aria-label="Clarity">
            {([1, 2, 3, 4, 5] as const).map((n) => <button role="radio" aria-selected={false} onClick={() => rate(n)}>{n}</button>)}
          </div>
        </>
      ) : (
        <>
          <div class="banner" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>Saved: {rated} of 5.</div>
          <details>
            <summary style={{ cursor: 'pointer' }}>Show the transcript</summary>
            <div class="stack" style={{ marginBlockStart: 8 }}>{st.segments.map((g) => <FaText as="div">{g.fa}</FaText>)}</div>
          </details>
          <a class="btn" href="#/today">Back to Today</a>
        </>
      )}
    </section>
  );
}
