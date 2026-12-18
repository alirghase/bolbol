import { useEffect, useRef, useState } from 'preact/hooks';
import { db, type SessionRow } from '../../core/db';
import { ClaudeError } from '../../core/claude/client';
import { availableTranscribers, startRecording, type Recording } from '../../core/speech';
import { canRecognise, captionAll, type Captioning } from '../../core/speech/browser-stt';
import { speakAzure, speakDevice, VOICES } from '../../core/speech/tts';
import { wordCount } from '../../core/fa';
import { settings } from '../../ui/state';
import { go } from '../../ui/router';
import { FaText } from '../../ui/FaText';
import { Icon } from '../../ui/Icon';
import { KeyGate } from '../../ui/KeyGate';
import { Mixed } from '../../ui/Mixed';
import { TASKS, taskDef, promptIndex, type TaskId } from './tasks';
import {
  CRITERIA, CRITERION_LABEL, DRIFT_LIMIT, PASS, baseline, createExam, deleteExam, driftCheck, examSessions, isVoid, markAll, monthOf,
  nextTask, promptOf, saveAnswer, setDisputed, siblingPrompt, speakingScore, stateOf, target, type Answer, type ExamState,
} from './logic';

const MONTHS = ['Dec 2026 (baseline)', '9 Jan', '9 Feb', '9 Mar', '9 Apr', '9 May', '9 Jun (re-sit)'];

function mmss(sec: number): string {
  const s = Math.max(0, Math.ceil(sec));
  return `${Math.floor(s / 60)}:${String(s % 60).padStart(2, '0')}`;
}

function why(e: unknown): string {
  return e instanceof ClaudeError || e instanceof Error ? e.message : String(e);
}

export function Exam({ sub }: { sub?: string }) {
  return (
    <KeyGate need={['anthropic']} why="Sara marks each answer against the exam's five criteria.">
      {sub?.startsWith('practice/') ? <PracticeStart task={sub.slice(9) as TaskId} /> : sub ? <Session id={sub} /> : <Home />}
    </KeyGate>
  );
}

function Home() {
  const [rows, setRows] = useState<SessionRow[] | null>(null);
  const [base, setBase] = useState<SessionRow>();
  const [busy, setBusy] = useState('');
  const [err, setErr] = useState('');
  useEffect(() => { examSessions().then(setRows); baseline().then(setBase); }, []);
  const idx = promptIndex(new Date());
  const month = monthOf();
  const open = rows?.find((r) => stateOf(r).kind === 'full' && stateOf(r).stage !== 'done');
  const full = async () => { const s = open ?? await createExam('full', TASKS.map((t) => t.id)); go(`/tool/exam/${s.id}`); };
  const drift = async () => {
    setErr(''); setBusy('Re-marking your baseline…');
    try { const s = await driftCheck(settings.value); if (s) go(`/tool/exam/${s.id}`); } catch (e) { setErr(why(e)); } finally { setBusy(''); }
  };
  const driftDone = rows?.some((r) => stateOf(r).kind === 'drift' && stateOf(r).month === month && stateOf(r).stage === 'done');
  return (
    <>
      <section class="card stack">
        <div class="overline">Monthly test · {MONTHS[idx] ?? month}</div>
        <h2 style={{ margin: 0 }}>The exam, with Sara as examiner</h2>
        <p class="small muted" style={{ margin: 0 }}>
          Six speaking tasks (A1 to C1) and one writing task, on prompts you haven't seen. Each answer is marked twice, independently, on the exam's
          five criteria (0 to 5). If the two marks disagree by more than a point, a third mark decides. Pass is an average of {PASS}.
        </p>
        <p class="small muted" style={{ margin: 0 }}>About 45 minutes. Costs roughly $0.60 to $1 of API credit to mark.</p>
        <button class="btn" onClick={full}>{open ? 'Carry on with this month’s test' : 'Start this month’s test'}</button>
      </section>
      <section class="card stack">
        <h3 style={{ margin: 0 }}>Practise one task</h3>
        <p class="small muted" style={{ margin: 0 }}>A fresh prompt of the same kind, so the test prompts stay unseen. Marked the same way.</p>
        <div class="stack" style={{ gap: 6 }}>
          {TASKS.map((t) => (
            <a key={t.id} class="btn ghost sm" style={{ justifyContent: 'space-between' }} href={`#/tool/exam/practice/${t.id}`}>
              <span>{t.name}</span><span class="small muted">{t.level}{target(t.id, idx) ? ` · target ${target(t.id, idx)}` : ''}</span>
            </a>
          ))}
        </div>
      </section>
      {base && (
        <section class="card stack">
          <h3 style={{ margin: 0 }}>Is the examiner steady?</h3>
          <p class="small muted" style={{ margin: 0 }}>
            Once a month, Sara re-marks your first test. If the marks move more than {DRIFT_LIMIT} on average, this month's comparison doesn't count.
          </p>
          {busy ? <p class="small muted">{busy}</p> : <button class={`btn sm${driftDone ? ' ghost' : ''}`} onClick={drift}>{driftDone ? 'Run the check again' : 'Run the drift check'}</button>}
          {err && <div class="error-box">{err}</div>}
        </section>
      )}
      {rows && rows.length > 0 && (
        <section class="card stack">
          <h3 style={{ margin: 0 }}>Your tests</h3>
          {rows.map((r) => <PastRow key={r.id} s={r} />)}
        </section>
      )}
    </>
  );
}

function PastRow({ s }: { s: SessionRow }) {
  const st = stateOf(s);
  const sp = speakingScore(st);
  const label = st.kind === 'stage' ? `Stage ${st.stageNo} test` : st.kind === 'full' ? `Test · ${st.month}` : st.kind === 'drift' ? `Drift check · ${st.month}` : `Practice · ${taskDef(st.tasks[0]!).name}`;
  const value = st.kind === 'drift'
    ? (st.drift !== undefined ? `moved ${st.drift}` : '')
    : st.kind === 'practice' ? (st.answers[st.tasks[0]!]?.final?.score ?? '').toString() : sp !== undefined ? `speaking ${sp}` : '';
  return (
    <a class="row" href={`#/tool/exam/${s.id}`} style={{ justifyContent: 'space-between' }}>
      <span>{label}</span>
      <span class="small muted">{st.stage === 'done' ? value : 'not finished'}</span>
    </a>
  );
}

/** Makes a practice session with a fresh sibling prompt, then swaps itself for it. */
function PracticeStart({ task }: { task: TaskId }) {
  const [msg, setMsg] = useState('');
  useEffect(() => {
    if (!TASKS.some((t) => t.id === task)) { setMsg('There is no such task.'); return; }
    siblingPrompt(task, settings.value)
      .catch(() => undefined) // offline or a failed call: practise on this month's own prompt instead
      .then((p) => createExam('practice', [task], new Date(), p))
      .then((s) => location.replace(`#/tool/exam/${s.id}`), (e: unknown) => setMsg(why(e)));
  }, [task]);
  if (!msg) return <p class="muted">Writing you a fresh prompt…</p>;
  return <section class="card stack"><p style={{ margin: 0 }}>{msg}</p><a class="btn" href="#/tool/exam">Back</a></section>;
}

function Session({ id }: { id: string }) {
  const [s, setS] = useState<SessionRow | null>();
  useEffect(() => { db.sessions.get(id).then((x) => setS(x ?? null)); }, [id]);
  if (s === undefined) return <p class="muted">Loading…</p>;
  if (s === null || s.tool !== 'exam') return <div class="card">This test is gone. <a href="#/tool/exam">Back to the monthly test</a></div>;
  const st = stateOf(s);
  const t = nextTask(st);
  if (st.stage === 'answering' && t) return <TaskRun key={t} s={s} task={t} onChange={setS} />;
  if (st.stage !== 'done') return <Marking s={s} onChange={setS} />;
  return <Results s={s} onChange={setS} />;
}

type Phase = 'ready' | 'prep' | 'talk' | 'check';

function TaskRun({ s, task, onChange }: { s: SessionRow; task: TaskId; onChange: (s: SessionRow) => void }) {
  const st = stateOf(s);
  const d = taskDef(task);
  const p = promptOf(st, task);
  const [phase, setPhase] = useState<Phase>(d.kind === 'write' ? 'talk' : 'ready');
  const [left, setLeft] = useState(d.prep);
  const [text, setText] = useState('');
  const [heardBy, setHeardBy] = useState<Answer['heardBy']>('typed');
  const [err, setErr] = useState('');
  const [note, setNote] = useState('');
  const rec = useRef<Recording | null>(null);
  const cap = useRef<Captioning | null>(null);
  const t0 = useRef(0);
  const [heard, setHeard] = useState('');
  const stt = availableTranscribers(settings.value);
  const captions = !stt.length && canRecognise();
  // With no way to hear you on this device, you type what you would say, inside the same time.
  const typing = d.kind === 'write' || (!stt.length && !canRecognise());
  const n = st.tasks.indexOf(task);
  useEffect(() => () => { rec.current?.cancel(); cap.current?.cancel(); }, []);

  useEffect(() => {
    if (phase !== 'prep' && phase !== 'talk') return;
    const id = setInterval(() => setLeft((x) => x - 1), 1000);
    return () => clearInterval(id);
  }, [phase]);
  useEffect(() => {
    if (left > 0) return;
    if (phase === 'prep') void begin();
    else if (phase === 'talk' && d.kind === 'speak') void stop();
  }, [left, phase]);

  const begin = async () => {
    setErr('');
    setLeft(d.talk);
    t0.current = Date.now();
    if (!typing) {
      try {
        rec.current = await startRecording();
        if (captions) cap.current = captionAll(setHeard);
      } catch {
        setNote('The microphone is not available, so type what you would say instead.');
      }
    }
    setPhase('talk');
  };

  const stop = async () => {
    const r = rec.current, c = cap.current;
    rec.current = null; cap.current = null;
    setPhase('check');
    if (!r) { setHeardBy('typed'); return; }
    const [blob, live] = await Promise.all([r.stop(), c ? c.stop() : Promise.resolve('')]);
    if (stt[0]) {
      setNote('Turning your speech into text…');
      try {
        const tr = await stt[0].transcribe(blob, { speakers: 1 });
        setText(tr.text); setHeardBy('transcriber'); setNote('');
        return;
      } catch (e) {
        setNote(`The transcriber didn't work (${why(e)}). ${live ? 'Using what the browser heard.' : 'Type what you said.'}`);
      }
    }
    if (live) { setText(live); setHeardBy('browser'); if (!stt[0]) setNote(''); } else setHeardBy('typed');
  };

  const save = async () => {
    if (!text.trim()) { setErr(d.kind === 'write' ? 'Write your answer first.' : 'There is no answer yet. Type what you said.'); return; }
    const dur = t0.current ? (Date.now() - t0.current) / 1000 : undefined;
    onChange(await saveAnswer(s, task, text, heardBy, settings.value, dur));
  };
  const skip = async () => onChange(await saveAnswer(s, task, '', 'typed', settings.value));

  const hear = async (line: string) => {
    try {
      const az = settings.value.keys.azureSpeech;
      if (az?.key) { const { blob } = await speakAzure(line, VOICES.female, az, { tool: 'exam' }); await new Audio(URL.createObjectURL(blob)).play(); }
      else await speakDevice(line);
    } catch { /* no voice on this device: the line is on screen */ }
  };

  const words = wordCount(text);
  return (
    <section class="card stack">
      <div class="overline">{st.tasks.length > 1 ? `Task ${n + 1} of ${st.tasks.length} · ` : ''}{d.name} · {d.level}</div>
      <p style={{ margin: 0 }}>{p.task}{p.register ? ` (${p.register === 'formal' ? 'formal, written Persian' : 'informal, chat Persian'})` : ''}</p>
      {p.lines && p.lines.length > 0 && (
        <ol class="stack" style={{ gap: 6, margin: 0, paddingInlineStart: 22 }}>
          {p.lines.map((l, i) => (
            <li key={i}>
              <span class="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
                <FaText class="grow">{l}</FaText>
                <button class="btn sm ghost" aria-label="Hear it" onClick={() => hear(l)}><Icon name="play" size={16} /></button>
              </span>
            </li>
          ))}
        </ol>
      )}
      {phase === 'ready' && (
        <>
          <p class="small muted" style={{ margin: 0 }}>
            {d.prep ? `${d.prep} seconds to think, then ${mmss(d.talk)} to answer. ` : `${mmss(d.talk)} to answer. `}
            {typing ? 'This device can’t hear Persian, so you type what you would say, in the same time.' : 'Speak; it stops by itself at the end.'}
          </p>
          <button class="btn" onClick={() => { if (d.prep) { setLeft(d.prep); setPhase('prep'); } else void begin(); }}>{d.prep ? 'Start thinking time' : 'Start'}</button>
        </>
      )}
      {phase === 'prep' && (
        <>
          <div style={{ fontSize: '2.6rem', fontWeight: 800, textAlign: 'center', fontVariantNumeric: 'tabular-nums' }}>{mmss(left)}</div>
          <p class="small muted" style={{ margin: 0, textAlign: 'center' }}>Think. Don't write a script.</p>
          <button class="btn ghost" onClick={() => void begin()}>Start answering now</button>
        </>
      )}
      {phase === 'talk' && (
        <>
          <div style={{ fontSize: '2.6rem', fontWeight: 800, textAlign: 'center', fontVariantNumeric: 'tabular-nums', color: left < 15 ? 'var(--danger, var(--pomegranate))' : undefined }}>{mmss(left)}</div>
          {(typing || !rec.current) && (
            <>
              <textarea dir="rtl" lang="fa" rows={d.kind === 'write' ? 10 : 6} value={text} aria-label="Your answer" onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
              {d.kind === 'write' && <div class="small muted">{words} words</div>}
            </>
          )}
          {captions && rec.current && <FaText as="p" class="small muted" style={{ minBlockSize: '1.5em' }}>{heard || '…'}</FaText>}
          {note && <p class="small muted" style={{ margin: 0 }}>{note}</p>}
          {typing || !rec.current
            ? <button class="btn" onClick={() => { setHeardBy('typed'); void save(); }}>Done</button>
            : <button class="btn danger" onClick={() => void stop()}>Stop</button>}
        </>
      )}
      {phase === 'check' && (
        <>
          <p class="small muted" style={{ margin: 0 }}>
            Check the text. Fix only words it misheard. Keep your own mistakes: they are what gets marked.
          </p>
          <textarea dir="rtl" lang="fa" rows={6} value={text} aria-label="Your answer" onInput={(e) => setText((e.target as HTMLTextAreaElement).value)} />
          {note && <p class="small muted" style={{ margin: 0 }}>{note}</p>}
          <button class="btn" onClick={() => void save()}>{n + 1 < st.tasks.length ? 'Next task' : 'Finish and mark'}</button>
        </>
      )}
      {err && <div class="error-box">{err}</div>}
      {phase !== 'check' && phase !== 'talk' && st.tasks.length > 1 && <button class="btn ghost sm" onClick={() => void skip()}>Skip this task (scores 0)</button>}
      {n === 0 && phase === 'ready' && <button class="btn ghost sm" onClick={async () => { await deleteExam(s); go('/tool/exam'); }}>Cancel</button>}
    </section>
  );
}

function Marking({ s, onChange }: { s: SessionRow; onChange: (s: SessionRow) => void }) {
  const [prog, setProg] = useState<[number, number]>([0, 0]);
  const [err, setErr] = useState('');
  const [busy, setBusy] = useState(false);
  const run = async () => {
    setErr(''); setBusy(true);
    try { onChange(await markAll(s, settings.value, (a, b) => setProg([a, b]))); } catch (e) { setErr(why(e)); } finally { setBusy(false); }
  };
  useEffect(() => { void run(); }, []);
  return (
    <section class="card stack">
      <h2 style={{ margin: 0 }}>Marking</h2>
      <p class="small muted" style={{ margin: 0 }}>Each answer is marked twice, separately. This can take a minute or two.</p>
      {busy && <p style={{ margin: 0 }}>{prog[1] ? `${prog[0]} of ${prog[1]} answers marked…` : 'Starting…'}</p>}
      {err && <><div class="error-box">{err} Your answers are saved.</div><button class="btn" onClick={() => void run()}>Retry</button></>}
    </section>
  );
}

function Results({ s, onChange }: { s: SessionRow; onChange: (s: SessionRow) => void }) {
  const st = stateOf(s);
  const sp = speakingScore(st);
  const voided = isVoid(st);
  return (
    <>
      <section class="card stack">
        <div class="overline">{st.kind === 'stage' ? `Stage ${st.stageNo} test` : st.kind === 'full' ? `Monthly test · ${MONTHS[st.index] ?? st.month}` : st.kind === 'drift' ? 'Drift check' : 'Practice'}</div>
        {st.kind === 'stage' && (
          <h2 style={{ margin: 0 }}>{st.passed ? `Passed. Stage ${(st.stageNo ?? 0) + 1} is open.` : 'Not yet.'}{sp !== undefined ? ` Speaking ${sp} / 5` : ''}</h2>
        )}
        {st.kind === 'stage' && !st.passed && <p class="small" style={{ margin: 0 }}>The bar is speaking 3.5 and every task at 3 or more. Work on the top fixes below, then take it again with your tutor's go.</p>}
        {st.kind === 'drift'
          ? <h2 style={{ margin: 0 }}>{st.drift === undefined ? 'No change measured' : st.drift > DRIFT_LIMIT ? `Moved ${st.drift}: this month's comparison doesn't count` : `Moved ${st.drift}: the examiner is steady`}</h2>
          : sp !== undefined && st.kind === 'full' && <h2 style={{ margin: 0 }}>Speaking {sp} / 5</h2>}
        {voided && <div class="error-box">You disputed more than 15% of the marks, so this test doesn't count. Take it again with fresh prompts next month, or re-mark.</div>}
        <p class="small muted" style={{ margin: 0 }}>Marking cost ${st.costUsd.toFixed(2)}.</p>
      </section>
      {st.tasks.map((t) => st.answers[t] && <TaskResult key={t} st={st} a={st.answers[t]!} onDispute={async (v) => onChange(await setDisputed(s, t, v))} />)}
      {st.kind === 'stage' ? <a class="btn ghost" href="#/stage">Back to your stages</a> : <a class="btn ghost" href="#/tool/exam">Back to the monthly test</a>}
    </>
  );
}

function TaskResult({ st, a, onDispute }: { st: ExamState; a: Answer; onDispute: (v: boolean) => void }) {
  const d = taskDef(a.task);
  const f = a.final;
  const goal = st.kind === 'full' ? target(a.task, st.index) : undefined;
  const m = a.marks?.[0];
  if (!f) return null;
  return (
    <section class="card stack" style={{ gap: 8 }}>
      <div class="row" style={{ justifyContent: 'space-between' }}>
        <b>{d.name} <span class="small muted">{d.level}</span></b>
        <b>{f.score} / 5{goal !== undefined ? <span class="small" style={{ color: f.score >= goal ? 'var(--ok, var(--accent))' : 'var(--danger, var(--pomegranate))' }}> {f.score >= goal ? 'met' : 'below'} target {goal}</span> : f.score >= PASS ? <span class="small muted"> pass</span> : null}</b>
      </div>
      <table class="small" style={{ inlineSize: '100%' }}>
        <tbody>
          {CRITERIA.map((c) => (
            <tr key={c}><td>{CRITERION_LABEL[c]}</td><td style={{ textAlign: 'end' }}><b>{f.scores[c]}</b></td></tr>
          ))}
        </tbody>
      </table>
      <div class="small muted">Marked {f.marks} times{f.englishWords ? ` · ${f.englishWords} English words` : ''}{a.heardBy === 'typed' ? ' · typed' : ''}</div>
      {m && <p class="small" style={{ margin: 0 }}><Mixed text={m.summary} /></p>}
      {m?.topFix.right && (
        <div class="stack" style={{ gap: 4 }}>
          <div class="small muted" style={{ fontWeight: 700 }}>TOP FIX</div>
          {m.topFix.wrong && <FaText as="div" class="small"><del>{m.topFix.wrong}</del></FaText>}
          <FaText as="div">{m.topFix.right}</FaText>
          <div class="small muted"><Mixed text={m.topFix.why} /></div>
        </div>
      )}
      {m && (
        <details>
          <summary class="small">Why these marks</summary>
          <ul class="small stack" style={{ gap: 4, margin: 0, paddingInlineStart: 18 }}>
            {CRITERIA.map((c) => <li key={c}><b>{CRITERION_LABEL[c]}:</b> <Mixed text={m.criteria[c].evidence} /></li>)}
          </ul>
          <FaText as="p" class="small muted">{a.text}</FaText>
        </details>
      )}
      {st.kind !== 'drift' && (
        <label class="small row" style={{ gap: 6 }}>
          <input type="checkbox" checked={!!a.disputed} onChange={(e) => onDispute((e.target as HTMLInputElement).checked)} /> I think this mark is wrong
        </label>
      )}
    </section>
  );
}
