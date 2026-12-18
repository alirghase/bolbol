import { useEffect, useRef, useState } from 'preact/hooks';
import { ClaudeError } from '../../core/claude/client';
import { canRecognise, listen, type Listening } from '../../core/speech/browser-stt';
import { normalise } from '../../core/fa';
import { verbById } from '../../core/fa/verbs';
import { settings } from '../../ui/state';
import { FaText } from '../../ui/FaText';
import { Icon } from '../../ui/Icon';
import { KeyGate } from '../../ui/KeyGate';
import { Mixed } from '../../ui/Mixed';
import { MetricTile } from '../../ui/Spark';
import { canHear, hear } from '../../ui/speak';
import { CORE_VERBS, PATTERNS, PATTERN_INFO, type Kind } from './coach-prompts';
import {
  SUMMARY_EVERY, buildInput, coachTurn, coachWeek, earlierMisses, finishSession, focusLabel, isRight, localCheck, prepare, recordResult,
  settle, startSession, starter, streaks, type Asked, type Check, type CoachDone, type Focus, type Result, type Via,
} from './coach-logic';
import type { Feedback, Summary } from './coach-schema';
import './coach.css';

const PREF = 'bolbol-verb-coach';
interface Prefs { tr: boolean; sound: boolean }
const loadPrefs = (): Prefs => ({ tr: true, sound: true, ...(JSON.parse(localStorage.getItem(PREF) ?? '{}') as Partial<Prefs>) });

const KIND_LABEL: Record<Kind, string> = {
  conjugate: 'Conjugate', fill: 'Fill the blank', 'en-fa': 'English → Persian', 'fa-en': 'Persian → English',
  spot: 'Spot the mistake', switch: 'Switch the person', transform: 'Change it',
};

export function Coach() {
  const [prefs, setPrefs] = useState(loadPrefs);
  const [focus, setFocus] = useState<Focus | null>(null);
  const [done, setDone] = useState<CoachDone | null>(null);
  const savePrefs = (p: Partial<Prefs>) => { const n = { ...prefs, ...p }; setPrefs(n); localStorage.setItem(PREF, JSON.stringify(n)); };
  return (
    <KeyGate need={['anthropic']} why="The coach is Claude, asking and checking one verb question at a time.">
      {focus
        ? <Session focus={focus} prefs={prefs} savePrefs={savePrefs} onEnd={(d) => { setFocus(null); setDone(d); scrollTo(0, 0); }} />
        : <CoachHome start={(f) => { setDone(null); setFocus(f); scrollTo(0, 0); }} done={done} prefs={prefs} savePrefs={savePrefs} />}
    </KeyGate>
  );
}

// ---------- start ----------

function CoachHome({ start, done, prefs, savePrefs }: { start: (f: Focus) => void; done: CoachDone | null; prefs: Prefs; savePrefs: (p: Partial<Prefs>) => void }) {
  const [week, setWeek] = useState<{ answers: number; accuracy?: number; sessions: number }>();
  useEffect(() => { coachWeek().then(setWeek); }, [done]);
  return (
    <>
      {done && done.n > 0 && (
        <section class="card stack coach-done">
          <div class="overline">Session done</div>
          <h2 style={{ margin: 0 }}>{done.right} of {done.n} right</h2>
          {done.review.length > 0
            ? <p class="small" style={{ margin: 0 }}>These come back sooner in the Ladder and Error replay: <Mixed text={done.review.join('، ')} /></p>
            : <p class="small" style={{ margin: 0 }}>Nothing missed. آفرین!</p>}
        </section>
      )}
      <section class="card stack">
        <FaText as="div" class="coach-hi">فردا باید زود ___ (رسیدن، ما)</FaText>
        <p class="small muted" style={{ margin: 0 }}>
          Verbs inside real sentences, one at a time: fill the gap, say the whole line in Persian, or fix a mistake. Typed or said, in Persian or Finglish. Miss one and you get the rule and the parts:
        </p>
        <FaText as="div" class="coach-eg">ب + رس + یم = برسیم</FaText>
        <button class="btn" onClick={() => start({ kind: 'mixed' })}><Icon name="play" size={18} />Start</button>
      </section>

      <details class="card stack">
        <summary><b>Pick a verb or a pattern</b> <span class="small faint">optional</span></summary>
        <h3 style={{ margin: 0 }}>One verb</h3>
        <div class="coach-grid">
          {CORE_VERBS.map((id) => {
            const v = verbById(id)!;
            return (
              <button key={id} class="coach-pick" onClick={() => start({ kind: 'verb', verb: id })}>
                <FaText class="coach-pick-fa">{v.inf}</FaText>
                <span class="small muted">{v.en}</span>
              </button>
            );
          })}
        </div>
        <h3 style={{ margin: 0 }}>One pattern</h3>
        <div class="coach-grid">
          {PATTERNS.map((p) => (
            <button key={p} class="coach-pick" onClick={() => start({ kind: 'pattern', pattern: p })}>
              <span style={{ fontWeight: 600 }}>{PATTERN_INFO[p].label}</span>
              <FaText class="coach-pick-ex">{PATTERN_INFO[p].fa}</FaText>
            </button>
          ))}
        </div>
      </details>

      <section class="stats">
        <MetricTile label="Answered this week" value={week?.answers || undefined} empty="Do a drill to start counting" />
        <MetricTile label="Right this week" value={week?.accuracy !== undefined ? Math.round(week.accuracy * 100) : undefined} unit="%" lowerIsBetter={false} empty="Shows after your first answers" />
      </section>

      <section class="card stack">
        <label class="row" style={{ flexWrap: 'nowrap' }}>
          <input type="checkbox" checked={prefs.tr} onChange={(e) => savePrefs({ tr: e.currentTarget.checked })} />
          <span>Show Finglish under the Persian</span>
        </label>
        <label class="row" style={{ flexWrap: 'nowrap' }}>
          <input type="checkbox" checked={prefs.sound} onChange={(e) => savePrefs({ sound: e.currentTarget.checked })} />
          <span>Read the right answer aloud (needs a Persian voice on this device)</span>
        </label>
        <p class="small muted" style={{ margin: 0 }}>
          Runs on Claude Haiku for speed: about $0.002 a question, so 100 questions is roughly 20p of your API credit. Missed forms go to your error log and come back in the Ladder.
        </p>
      </section>
    </>
  );
}

// ---------- a session ----------

interface Pending { answer: string; via: Via; check: Check }

function Session({ focus, prefs, savePrefs, onEnd }: { focus: Focus; prefs: Prefs; savePrefs: (p: Partial<Prefs>) => void; onEnd: (d: CoachDone) => void }) {
  const [asked, setAsked] = useState<Asked>();
  const [results, setResults] = useState<Result[]>([]);
  const [feedback, setFeedback] = useState<{ fb: Feedback; answer: string; via: Via } | null>(null);
  const [summary, setSummary] = useState<Summary | null>(null);
  const [pending, setPending] = useState<Pending | null>(null);
  const [err, setErr] = useState<{ msg: string; retry: () => void } | null>(null);
  const [draft, setDraft] = useState('');
  const [mic, setMicState] = useState<Listening | null>(null);
  const micRef = useRef<Listening | null>(null);
  const setMic = (l: Listening | null) => { micRef.current = l; setMicState(l); };
  const sessionId = useRef<Promise<string> | undefined>(undefined);
  const earlier = useRef<string[]>([]);
  const resultsRef = useRef<Result[]>([]);
  const inputRef = useRef<HTMLInputElement>(null);
  const ended = useRef(false);

  const refocus = () => setTimeout(() => inputRef.current?.focus({ preventScroll: true }), 30);

  /** Ask Claude for the next turn: feedback on `p` (if any) and the next question. */
  const ask = async (prev: Asked | undefined, p: Pending | null) => {
    setErr(null);
    setPending(p);
    const input = buildInput({ focus, results: resultsRef.current, earlier: earlier.current, asked: prev, answer: p?.answer, via: p?.via, check: p?.check });
    try {
      const { turn: raw } = await coachTurn(settings.value, input);
      const turn = settle(raw, p?.check);
      if (prev && p) {
        const fb = turn.feedback;
        const verdict = fb?.verdict ?? (p.check === 'matched' ? 'correct' : 'wrong');
        const r: Result = { q: prev.q, cell: prev.cell, answer: p.answer, via: p.via, verdict, ms: performance.now() - prev.shownAt, at: Date.now() };
        const next = [...resultsRef.current, r];
        resultsRef.current = next;
        setResults(next);
        await recordResult(await sessionId.current!, next, r, fb);
        setFeedback(fb ? { fb, answer: p.answer, via: p.via } : null);
        if (fb && prefs.sound && !isRight(fb.verdict)) hear(fb.right.fa);
      }
      setSummary(turn.summary);
      setAsked(prepare(turn.question));
      setDraft('');
      setPending(null);
      refocus();
    } catch (e) {
      const msg = e instanceof ClaudeError ? e.message : 'Something went wrong. Try again.';
      setErr({ msg, retry: () => ask(prev, p) });
    }
  };

  useEffect(() => {
    sessionId.current = startSession(focus);
    earlierMisses().then((m) => { earlier.current = m; });
    const first = starter(focus);
    if (first) { setAsked(prepare(first)); refocus(); } else ask(undefined, null);
    return () => { micRef.current?.cancel(); if (!ended.current) sessionId.current?.then((id) => finishSession(id, resultsRef.current)); };
    // eslint-disable-next-line react-hooks/exhaustive-deps -- runs once per session
  }, []);

  const submit = (text: string, via: Via) => {
    if (!asked || pending) return;
    const answer = via === 'gave-up' ? '' : normalise(text.trim());
    if (via !== 'gave-up' && !answer) return;
    const check: Check = via === 'gave-up' ? 'gave up' : localCheck(asked, answer);
    if (check === 'matched' && prefs.sound) hear(asked.q.answers[0]?.fa ?? answer);
    void ask(asked, { answer, via, check });
  };

  const talk = async () => {
    if (mic) { mic.stop(); return; }
    const l = listen((t) => setDraft(t));
    setMic(l);
    try {
      const said = await l.done;
      setMic(null);
      if (said) submit(said, 'spoken');
    } catch (e) {
      setMic(null);
      setErr({ msg: e instanceof Error ? e.message : String(e), retry: () => { setErr(null); refocus(); } });
    }
  };

  const end = async () => {
    ended.current = true;
    mic?.cancel();
    onEnd(await finishSession(await sessionId.current!, resultsRef.current));
  };

  const n = results.length;
  const right = results.filter((r) => isRight(r.verdict)).length;
  const s = streaks(results);
  const q = asked?.q;

  return (
    <section class="coach">
      <div class="row coach-top">
        <button class="btn ghost sm" onClick={end}><Icon name="close" size={16} />End</button>
        <span class="small muted grow" style={{ textAlign: 'center' }}>
          {focusLabel(focus)} · {n ? `${right}/${n} right` : 'first question'}{s.right >= 2 ? ` · ${s.right} in a row` : ''}
        </span>
        <button class="btn ghost sm" aria-pressed={prefs.tr} onClick={() => savePrefs({ tr: !prefs.tr })} title="Show Finglish">Finglish</button>
      </div>

      {pending && pending.check === 'matched' && (
        <div class="coach-quick ok"><Icon name="check" size={18} />Right! <FaText>{pending.answer}</FaText></div>
      )}
      {!pending && feedback && <FeedbackCard f={feedback.fb} answer={feedback.answer} via={feedback.via} tr={prefs.tr} />}
      {!pending && summary && <SummaryCard s={summary} n={n} right={right} />}

      {pending ? (
        <div class="card coach-q coach-wait">
          {pending.check !== 'matched' && <div class="small muted">{pending.via === 'gave-up' ? 'Getting the answer…' : <>Checking <FaText>{pending.answer}</FaText>…</>}</div>}
          <span class="coach-dots" aria-label="Thinking"><i /><i /><i /></span>
        </div>
      ) : q ? (
        <div class="card coach-q" key={n}>
          <div class="overline">{n + 1} · {KIND_LABEL[q.kind]}</div>
          <div class="coach-ask"><Mixed text={q.ask} /></div>
          {q.fa && (
            <div>
              <FaText as="div" class="coach-q-fa">{q.fa}</FaText>
              {prefs.tr && q.faTr && <div class="coach-tr">{q.faTr}</div>}
            </div>
          )}
          {q.hint && <div class="banner small"><b>Hint:</b> <Mixed text={q.hint} /></div>}
        </div>
      ) : (
        !err && <div class="card coach-q coach-wait"><span class="coach-dots" aria-label="Thinking"><i /><i /><i /></span></div>
      )}

      {err && (
        <div class="card error-box stack">
          <span>{err.msg}</span>
          <button class="btn sm" onClick={err.retry}>Try again</button>
        </div>
      )}

      <form class="coach-compose" onSubmit={(e) => { e.preventDefault(); submit(draft, 'typed'); }}>
        <div class="coach-type">
          <input
            ref={inputRef}
            value={draft}
            onInput={(e) => setDraft(e.currentTarget.value)}
            placeholder={q?.kind === 'fa-en' ? 'Type the English' : 'Persian or Finglish'}
            dir="auto"
            autocomplete="off"
            autocapitalize="off"
            spellcheck={false}
            enterkeyhint="send"
            aria-label="Your answer"
            disabled={!!pending || !q}
          />
          {canRecognise() && q?.kind !== 'fa-en' && (
            <button type="button" class={`coach-mic${mic ? ' on' : ''}`} onClick={talk} disabled={!!pending || !q} aria-label={mic ? 'Stop listening' : 'Say it'}>
              <Icon name={mic ? 'stop' : 'speak'} size={20} />
            </button>
          )}
          <button type="submit" class="coach-send" disabled={!!pending || !q || !draft.trim()} aria-label="Check"><Icon name="send" size={20} /></button>
        </div>
        <div class="row small" style={{ justifyContent: 'space-between' }}>
          <span class="muted">{mic ? 'Listening… tap the square when you finish' : 'Enter to check'}</span>
          <button type="button" class="coach-link" onClick={() => submit('', 'gave-up')} disabled={!!pending || !q}>Don't know</button>
        </div>
      </form>
    </section>
  );
}

function FaLine({ fa, tr, en, showTr, big }: { fa: string; tr?: string; en?: string; showTr: boolean; big?: boolean }) {
  return (
    <div>
      <FaText as="div" class={big ? 'coach-answer' : 'coach-line'}>{fa}</FaText>
      {showTr && tr && <div class="coach-tr">{tr}</div>}
      {en && <div class="small muted">{en}</div>}
    </div>
  );
}

function FeedbackCard({ f, answer, via, tr }: { f: Feedback; answer: string; via: Via; tr: boolean }) {
  const ok = f.verdict === 'correct';
  const almost = f.verdict === 'almost';
  const heard = f.heard || answer;
  return (
    <div class={`card stack coach-fb ${ok ? 'ok' : almost ? 'almost' : 'wrong'}`}>
      <div class="row coach-verdict" style={{ flexWrap: 'nowrap' }}>
        <Icon name={ok ? 'check' : almost ? 'star' : 'close'} size={18} />
        <span class="grow">{ok ? 'Right' : almost ? 'Almost' : via === 'gave-up' ? "Here's how" : 'Not quite'}</span>
        {canHear() && <button class="coach-link" onClick={() => hear(f.right.fa)} aria-label="Hear it"><Icon name="sound" size={18} /></button>}
      </div>
      {!ok && via !== 'gave-up' && heard && <div class="small">You said <FaText class="coach-said">{heard}</FaText></div>}
      <FaLine fa={f.right.fa} tr={f.right.tr} en={f.right.en} showTr={tr} big />
      {f.formal && f.formal !== f.right.fa && <div class="small muted">written <FaText>{f.formal}</FaText></div>}
      {!ok && f.parts.length > 1 && (
        <FaText as="div" class="coach-parts">
          {f.parts.map((p, i) => <span key={i}>{i > 0 && <b>+</b>}<span class="coach-part">{p}</span></span>)}
          {wholeOf(f) && <><b>=</b><span class="coach-part whole">{wholeOf(f)}</span></>}
        </FaText>
      )}
      {f.note && <p class="small" style={{ margin: 0 }}><Mixed text={f.note} /></p>}
      {ok && f.example && (
        <div class="coach-example">
          <FaLine fa={f.example.fa} tr={f.example.tr} en={f.example.en} showTr={tr} />
        </div>
      )}
    </div>
  );
}

/** The word the parts build, when it appears in the answer (ب + رس + یم = برسیم). */
function wholeOf(f: Feedback): string | undefined {
  const strip = (x: string) => x.replace(/[\u200c\s]/g, '');
  const joined = strip(f.parts.join(''));
  const word = f.right.fa.split(/\s+/).find((w) => strip(w) === joined);
  if (word) return word;
  return strip(f.right.fa).includes(joined) && f.right.fa.split(/\s+/).length <= 2 ? f.right.fa : undefined;
}

function SummaryCard({ s, n, right }: { s: Summary; n: number; right: number }) {
  return (
    <div class="card stack coach-summary">
      <div class="overline">After {n - (n % SUMMARY_EVERY) || n} questions · {right}/{n} right</div>
      <p style={{ margin: 0 }}>{s.line}</p>
      {s.mastered.length > 0 && <div class="small"><b>Got it:</b> <Mixed text={s.mastered.join('، ')} /></div>}
      {s.review.length > 0 && <div class="small"><b>To review:</b> <Mixed text={s.review.join('، ')} /></div>}
    </div>
  );
}
