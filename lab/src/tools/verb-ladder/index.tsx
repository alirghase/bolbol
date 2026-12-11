import { useEffect, useRef, useState } from 'preact/hooks';
import { FaText } from '../../ui/FaText';
import { Mixed } from '../../ui/Mixed';
import { MetricTile } from '../../ui/Spark';
import { Icon } from '../../ui/Icon';
import { metricSeries, type MetricRow, type ReviewRow } from '../../core/db';
import { FORM_INFO, PERSON_INFO, accepts, formsOf, paradigm, verbById, type Form, type Verb } from '../../core/fa/verbs';
import {
  Queue, SESSION_MS, activeVerbs, buildErrorReplay, buildSession, makeItem, openRungs, recordAnswer, saveSession, verbReviews,
  type Answer, type Item, type Mode, type Summary,
} from './logic';
import { Coach } from './coach';

type CueStyle = 'english' | 'grid';
const PREF = 'bolbol-verb-ladder';
interface Prefs { cue: CueStyle; speech: boolean; sound: boolean }
const loadPrefs = (): Prefs => ({ cue: 'english', speech: false, sound: true, ...(JSON.parse(localStorage.getItem(PREF) ?? '{}') as Partial<Prefs>) });

const sec = (ms: number) => (Number.isFinite(ms) ? `${(ms / 1000).toFixed(1)} s` : '–');

// ---------- speech ----------

let faVoice: SpeechSynthesisVoice | undefined | null = null;
function pickVoice(): SpeechSynthesisVoice | undefined {
  if (faVoice !== null) return faVoice;
  const vs = typeof speechSynthesis === 'undefined' ? [] : speechSynthesis.getVoices();
  if (!vs.length) return undefined;
  faVoice = vs.find((v) => v.lang.toLowerCase().startsWith('fa')) ?? undefined;
  return faVoice;
}
function say(text: string) {
  const v = pickVoice();
  if (!v) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = v;
  u.lang = v.lang;
  u.rate = 0.95;
  speechSynthesis.speak(u);
}

interface Recognition {
  lang: string; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onspeechend: (() => void) | null; onerror: (() => void) | null; onend: (() => void) | null;
  start(): void; stop(): void;
}
function recognitionCtor(): (new () => Recognition) | undefined {
  // Web Speech recognition isn't in TypeScript's DOM types yet; both names exist in browsers.
  const w = window as unknown as { SpeechRecognition?: new () => Recognition; webkitSpeechRecognition?: new () => Recognition };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

// ---------- tool ----------

export function VerbLadder({ sub }: { sub?: string }) {
  if (sub === 'coach') return <Coach />;
  return <Ladder />;
}

function Ladder() {
  const [prefs, setPrefs] = useState(loadPrefs);
  const [run, setRun] = useState<{ mode: Mode; ids: string[] } | null>(null);
  const [done, setDone] = useState<{ summary: Summary; answers: Answer[] } | null>(null);
  const savePrefs = (p: Partial<Prefs>) => { const n = { ...prefs, ...p }; setPrefs(n); localStorage.setItem(PREF, JSON.stringify(n)); };

  const start = async (mode: Mode, verbId?: string) => {
    setDone(null);
    const ids = await buildSession(mode, verbId);
    setRun({ mode, ids });
    scrollTo(0, 0);
  };

  if (run) {
    return (
      <Drill ids={run.ids} prefs={prefs} onEnd={async (answers) => {
        const summary = await saveSession(answers);
        setRun(null);
        setDone({ summary, answers });
        scrollTo(0, 0);
      }} />
    );
  }
  return <Home prefs={prefs} savePrefs={savePrefs} start={start} done={done} />;
}

function Home({ prefs, savePrefs, start, done }: { prefs: Prefs; savePrefs: (p: Partial<Prefs>) => void; start: (m: Mode, v?: string) => void; done: { summary: Summary; answers: Answer[] } | null }) {
  const [reviews, setReviews] = useState<ReviewRow[]>([]);
  const [med, setMed] = useState<MetricRow[]>([]);
  const [acc, setAcc] = useState<MetricRow[]>([]);
  const [errorCount, setErrorCount] = useState(0);
  const [pick, setPick] = useState(false);
  useEffect(() => {
    verbReviews().then(setReviews);
    metricSeries('verbs.medianMs').then(setMed);
    metricSeries('verbs.accuracy').then(setAcc);
    buildErrorReplay().then((r) => setErrorCount(r.ids.length));
  }, [done]);

  const overall = (rows: MetricRow[]) => rows.filter((r) => !r.tags?.form).map((r) => r.value);
  const medS = overall(med);
  const accS = overall(acc);
  const canSpeech = !!recognitionCtor();

  return (
    <>
      {done && <SummaryCard summary={done.summary} answers={done.answers} reviews={reviews} />}
      <section class="card stack">
        <h2 style={{ margin: 0 }}>Say it out loud, fast</h2>
        <p class="small" style={{ margin: 0 }}>
          Each cue asks for one form: <i>We went (yesterday)</i> is <FaText>رفتیم</FaText>. Say it aloud, tap to check, and mark yourself honestly. Answers slower than 2 seconds count as slow. A session is 5 minutes or 30 items.
        </p>
        <button class="btn" onClick={() => start('today')}><Icon name="play" size={18} />Today's ladder</button>
        <div class="grid2">
          <button class="btn ghost" onClick={() => start('mixed')}>Mixed</button>
          <button class="btn ghost" onClick={() => start('contrast')}>Contrast</button>
          <button class="btn ghost" onClick={() => start('errors')} disabled={!errorCount}>Error replay{errorCount ? ` (${errorCount})` : ''}</button>
          <button class="btn ghost" onClick={() => setPick(!pick)}>One verb…</button>
        </div>
        {pick && <VerbPicker reviews={reviews} start={(id) => start('ladder', id)} />}
      </section>

      <a class="card vl-coach" href="#/tool/verb-ladder/coach">
        <span class="icon"><Icon name="learn" size={22} /></span>
        <span>
          <span style={{ display: 'block', fontWeight: 600 }}>Coach</span>
          <span class="small muted">One question at a time: fill the blank, spot the mistake, switch the person. Get the rule when you miss one.</span>
        </span>
        <Icon name="chevron" size={18} class="chev" />
      </a>

      <section class="stats">
        <MetricTile label="Median answer time" value={medS.length ? medS.at(-1)! / 1000 : undefined} unit="s" before={medS.length > 1 ? medS.at(-2)! / 1000 : undefined} series={medS.slice(-20).map((x) => x / 1000)} />
        <MetricTile label="Accuracy" value={accS.length ? accS.at(-1)! * 100 : undefined} unit="%" lowerIsBetter={false} before={accS.length > 1 ? accS.at(-2)! * 100 : undefined} series={accS.slice(-20).map((x) => x * 100)} />
      </section>
      <ByTense med={med} acc={acc} />

      <section class="card stack">
        <h3 style={{ margin: 0 }}>Settings</h3>
        <label class="field">
          <span>Cue style</span>
          <select value={prefs.cue} onChange={(e) => savePrefs({ cue: e.currentTarget.value as CueStyle })}>
            <option value="english">English sentence</option>
            <option value="grid">Grid (person · tense · verb)</option>
          </select>
        </label>
        <label class="row" style={{ flexWrap: 'nowrap' }}>
          <input type="checkbox" checked={prefs.sound} onChange={(e) => savePrefs({ sound: e.currentTarget.checked })} />
          <span>Play the answer aloud (needs a Persian voice on this device)</span>
        </label>
        {canSpeech && (
          <label class="row" style={{ flexWrap: 'nowrap' }}>
            <input type="checkbox" checked={prefs.speech} onChange={(e) => savePrefs({ speech: e.currentTarget.checked })} />
            <span>Check my answer by speech (browser recognition; you can still override)</span>
          </label>
        )}
        <p class="small muted" style={{ margin: 0 }}>
          The verb table was drafted by Claude and hasn't been checked by a native speaker yet. If a form looks wrong, ask your friend, and tell me so I can fix the engine.
        </p>
      </section>
    </>
  );
}

function ByTense({ med, acc }: { med: MetricRow[]; acc: MetricRow[] }) {
  const forms = [...new Set(acc.map((r) => r.tags?.form).filter((f): f is string => !!f))] as Form[];
  if (!forms.length) return null;
  const last = (rows: MetricRow[], f: Form) => rows.filter((r) => r.tags?.form === f);
  return (
    <section class="card stack">
      <h3 style={{ margin: 0 }}>By tense</h3>
      <table class="small" style={{ inlineSize: '100%', borderCollapse: 'collapse' }}>
        <thead><tr><th style={{ textAlign: 'start' }}>Tense</th><th>Accuracy</th><th>Median</th><th>Sessions</th></tr></thead>
        <tbody>
          {forms.map((f) => {
            const a = last(acc, f);
            const m = last(med, f);
            return (
              <tr key={f}>
                <td>{FORM_INFO[f].label}</td>
                <td style={{ textAlign: 'center' }}>{Math.round((a.at(-1)?.value ?? 0) * 100)}%</td>
                <td style={{ textAlign: 'center' }}>{sec(m.at(-1)?.value ?? NaN)}</td>
                <td style={{ textAlign: 'center' }}>{a.length}</td>
              </tr>
            );
          })}
        </tbody>
      </table>
      <p class="small muted" style={{ margin: 0 }}>Target by the end of Phase 2: under 1 s and 90% on present, past, subjunctive and "right now".</p>
    </section>
  );
}

function activeVerbsInfo(verbs: Verb[], reviews: ReviewRow[]) {
  return verbs.map((verb) => {
    const r = openRungs(verb, reviews);
    return { verb, current: r.current.form, rungs: r.open.length, total: formsOf(verb).length };
  });
}

function VerbPicker({ reviews, start }: { reviews: ReviewRow[]; start: (id: string) => void }) {
  return (
    <div class="stack" style={{ maxBlockSize: 360, overflowY: 'auto' }}>
      {activeVerbsInfo(activeVerbs(), reviews).map(({ verb, current, rungs, total }) => (
        <button key={verb.id} class="card row" style={{ textAlign: 'start', padding: 10, flexWrap: 'nowrap', cursor: 'pointer' }} onClick={() => start(verb.id)}>
          <FaText class="grow">{verb.inf}</FaText>
          <span class="small">{verb.en}</span>
          <span class="pill small">{rungs}/{total} · {FORM_INFO[current].label}</span>
        </button>
      ))}
    </div>
  );
}

function SummaryCard({ summary, answers, reviews }: { summary: Summary; answers: Answer[]; reviews: ReviewRow[] }) {
  const verbs = [...new Set(answers.map((a) => a.id.split(':')[1]!))].map((id) => verbById(id)).filter((v) => !!v);
  const unlocks = verbs.map((v) => ({ v, r: openRungs(v, reviews) })).filter(({ r }) => r.next).slice(0, 4);
  return (
    <section class="card stack" style={{ boxShadow: '0 0 0 1.5px var(--success)' }}>
      <h2 style={{ margin: 0 }}>{summary.right}/{summary.n} right, median {sec(summary.medianMs)}</h2>
      {summary.slowOn && <p style={{ margin: 0 }}>Slow or shaky on <b>{FORM_INFO[summary.slowOn].label.toLowerCase()}</b>. Those come back sooner.</p>}
      {unlocks.map(({ v, r }) => (
        <p class="small" style={{ margin: 0 }} key={v.id}>
          <FaText>{v.inf}</FaText>: {r.current.need} to unlock {FORM_INFO[r.next!].label.toLowerCase()}.
        </p>
      ))}
    </section>
  );
}

// ---------- the drill ----------

function Drill({ ids, prefs, onEnd }: { ids: string[]; prefs: Prefs; onEnd: (answers: Answer[]) => void }) {
  const queue = useRef(new Queue(ids));
  const started = useRef(Date.now());
  const [current, setCurrent] = useState<Item | undefined>(() => makeItem(queue.current.next() ?? ''));
  const [shownAt, setShownAt] = useState(() => performance.now());
  const [revealMs, setRevealMs] = useState<number | null>(null);
  const [heard, setHeard] = useState<{ text: string; ok: boolean } | null>(null);
  const [listening, setListening] = useState(false);
  const answers = useRef<Answer[]>([]);
  const rec = useRef<Recognition | null>(null);

  useEffect(() => () => rec.current?.stop(), []);

  const reveal = (ms = performance.now() - shownAt) => {
    if (revealMs !== null || !current) return;
    setRevealMs(ms);
    if (prefs.sound) say(current.spoken);
  };

  const listen = () => {
    const Ctor = recognitionCtor();
    if (!Ctor || !current) return;
    const r = new Ctor();
    r.lang = 'fa-IR';
    r.interimResults = false;
    r.maxAlternatives = 3;
    let endAt = 0;
    r.onspeechend = () => { endAt = performance.now(); };
    r.onresult = (e) => {
      const alts = Array.from(e.results[0] ?? []).map((a) => a.transcript);
      const ok = alts.some((t) => accepts(current, t));
      setHeard({ text: alts[0] ?? '', ok });
      reveal((endAt || performance.now()) - shownAt);
    };
    r.onerror = () => setListening(false);
    r.onend = () => setListening(false);
    rec.current = r;
    setListening(true);
    r.start();
  };

  const mark = async (correct: boolean) => {
    if (!current || revealMs === null) return;
    const a = { id: current.id, correct, ms: revealMs, at: Date.now() };
    answers.current.push(a);
    await recordAnswer(a.id, correct, a.ms, a.at);
    queue.current.answer(current.id, correct);
    const nextId = queue.current.next();
    if (!nextId || Date.now() - started.current > SESSION_MS) return onEnd(answers.current);
    setCurrent(makeItem(nextId));
    setRevealMs(null);
    setHeard(null);
    setShownAt(performance.now());
  };

  if (!current) {
    return (
      <section class="card stack">
        <p style={{ margin: 0 }}>Nothing to drill right now.</p>
        <button class="btn" onClick={() => onEnd(answers.current)}>Back</button>
      </section>
    );
  }

  const p = PERSON_INFO[current.person];
  const f = FORM_INFO[current.form];
  const n = answers.current.length;
  const last = answers.current.at(-1);
  const wrongNow = heard ? !heard.ok : false;

  return (
    <section class="stack" style={{ minBlockSize: '60vh', alignContent: 'start' }}>
      <div class="row small muted" style={{ justifyContent: 'space-between' }}>
        <span>{n} done · {queue.current.left} left</span>
        <span>{last ? (last.correct ? '✓' : '✗') + ' ' + sec(last.ms) : ''}</span>
        <button class="btn ghost sm" onClick={() => onEnd(answers.current)}>Finish</button>
      </div>

      <div class="card stack" style={{ textAlign: 'center', paddingBlock: 28 }}>
        {prefs.cue === 'english' ? (
          <>
            <div style={{ fontSize: '1.5rem', fontWeight: 650, letterSpacing: '-0.01em' }}>{current.cue}</div>
            <div class="small muted"><FaText>{current.verb.inf}</FaText> · {f.label}</div>
          </>
        ) : (
          <div style={{ fontSize: '1.6rem', fontWeight: 650 }}>
            <FaText>{p.faSpoken} · {f.fa} · {current.verb.inf}</FaText>
            <div class="small muted" style={{ fontWeight: 400 }}>{p.en} · {f.label} · {current.verb.en}</div>
          </div>
        )}

        {revealMs !== null && (
          <div class="stack" style={{ marginBlockStart: 12 }}>
            <FaText as="div" class="big-fa">{current.spoken}</FaText>
            {current.formal !== current.spoken && <div class="small muted">formal <FaText>{current.formal}</FaText></div>}
            {current.variants.length > 0 && <div class="small muted">also fine: <FaText>{current.variants.join('، ')}</FaText></div>}
            {heard && <div class="small">Heard: <FaText>{heard.text || '…'}</FaText> {heard.ok ? '✓' : '✗'}</div>}
            <div class="small muted">{sec(revealMs)}{revealMs > 2000 ? ' · slow' : ''}</div>
            <table class="vl-table" aria-label={`${f.label} of ${current.verb.en}, every person`}>
              <tbody>
                {paradigm(current.verb, current.form).map((r) => (
                  <tr key={r.person} class={r.person === current.person ? 'on' : ''}>
                    <td>{PERSON_INFO[r.person].en}</td>
                    <td><FaText>{PERSON_INFO[r.person].faSpoken} {r.spoken}</FaText></td>
                    <td class="muted"><FaText>{r.formal}</FaText></td>
                  </tr>
                ))}
              </tbody>
            </table>
          </div>
        )}
      </div>

      {revealMs === null ? (
        <div class="stack">
          <button class="btn" style={{ minBlockSize: 60, fontSize: '1.0625rem' }} onClick={() => reveal()}>Show answer</button>
          {prefs.speech && recognitionCtor() && (
            <button class="btn ghost" onClick={listen} disabled={listening}>{listening ? 'Listening…' : <><Icon name="speak" size={18} />Say it</>}</button>
          )}
        </div>
      ) : (
        <>
          {(wrongNow || heard === null) && <p class="small" style={{ margin: 0 }}><Mixed text={f.rule} /></p>}
          <div class="row" style={{ flexWrap: 'nowrap' }}>
            <button class="btn danger grow" onClick={() => mark(false)}>Missed it</button>
            <button class="btn success grow" onClick={() => mark(true)}><Icon name="check" size={18} />Got it</button>
          </div>
          {heard && <p class="small muted" style={{ margin: 0 }}>Speech check says {heard.ok ? 'right' : 'not quite'}; tap whichever is true.</p>}
        </>
      )}
      {Date.now() - started.current > SESSION_MS * 0.9 && <p class="small muted">Nearly 5 minutes: this is the last one or two.</p>}
    </section>
  );
}
