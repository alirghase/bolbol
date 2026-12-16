import { useEffect, useRef, useState } from 'preact/hooks';
import type { SessionRow } from '../../core/db';
import { availableTranscribers, bridge, startRecording, type Recording, type Transcriber } from '../../core/speech';
import { canRecognise, listen, type Listening } from '../../core/speech/browser-stt';
import { settings } from '../../ui/state';
import { FaText } from '../../ui/FaText';
import { Icon } from '../../ui/Icon';
import { canHear, hear } from '../../ui/speak';
import type { Prompt } from './deck';
import {
  ROUND_MS, bestScore, hintFor, judge, localVerdict, missedPrompts, multiplier, nextStreak, pastRounds, points, roundOrder, saveRound,
  type Answer, type RoundSummary, type Verdict,
} from './logic';
import '../sara/sara.css';
import './say-it.css';

/** After you stop talking for this long, your answer is sent. Shorter than Sara's: answers here are one line. */
const END_SILENCE_MS = 900;
/** No sound for this long: show the first word as a hint. */
const HINT_AFTER_MS = 5000;
/** The longest one answer can take before it's sent anyway. */
const MAX_ANSWER_MS = 9000;

type Ear = { kind: 'service'; t: Transcriber } | { kind: 'browser' } | { kind: 'none' };

/** Same order as Sara: your speech service (the free Mac bridge first while it runs), else the browser, else typing. */
function ear(): Ear {
  const s = settings.value;
  const list = availableTranscribers(s);
  const t = list.find((x) => x.id === s.transcriber) ?? list[0];
  if (t) return { kind: 'service', t };
  if (canRecognise()) return { kind: 'browser' };
  return { kind: 'none' };
}

export function SayIt() {
  const [phase, setPhase] = useState<'home' | 'play' | 'done'>('home');
  const [result, setResult] = useState<{ summary: RoundSummary; newCards: number; newBest: boolean; answers: Answer[] }>();
  return phase === 'play'
    ? <Round onEnd={async (answers, cost, startedAt) => { const r = await saveRound(answers, cost, startedAt); setResult({ ...r, answers }); setPhase('done'); }} />
    : phase === 'done' && result
      ? <Done r={result} onAgain={() => setPhase('play')} onHome={() => setPhase('home')} />
      : <Home onStart={() => setPhase('play')} />;
}

function Home({ onStart }: { onStart: () => void }) {
  const [past, setPast] = useState<SessionRow[]>([]);
  useEffect(() => { pastRounds().then(setPast); }, []);
  const e = ear();
  const best = bestScore();
  return (
    <div class="stack">
      <section class="card stack sayit-hero">
        <p class="overline" style={{ margin: 0 }}>Voice game</p>
        <h2 style={{ margin: 0 }}>Say It Fast <FaText>سریع بگو</FaText></h2>
        <p style={{ margin: 0 }}>
          60 seconds. An English line appears: say it in spoken Tehrani, out loud. Right answers score 10, plus a speed bonus,
          and every 3 in a row raises your multiplier. Miss one and you see the spoken form, the Finglish and the formal form, and it comes back later.
        </p>
        <div class="row sayit-stats">
          <span class="pill">Best {best}</span>
          <span class="pill">{past.length ? `${past.length} rounds played` : 'First round'}</span>
        </div>
        <button class="btn" onClick={onStart}><Icon name="speak" size={20} /> Start a round</button>
        <p class="small muted" style={{ margin: 0 }}>
          {e.kind === 'service'
            ? (bridge.value.online && e.t.id === 'bridge' ? 'Listening with the free Persian Whisper on your Mac.' : `Listening with ${e.t.label}.`)
            : e.kind === 'browser' ? "Listening with the browser's own speech recognition." : 'No speech service here, so you type. Start the Mac bridge to play by voice.'}
          {' '}Close calls get one quick check from Claude Haiku (well under a cent a round); everything else is scored on your device.
        </p>
      </section>
      {past.length > 0 && (
        <section class="card stack">
          <h3 style={{ margin: 0 }}>Recent rounds</h3>
          <ul class="list sayit-past">
            {past.map((s) => (
              <li key={s.id} class="row">
                <span class="grow small">{new Date(s.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                <span class="small muted">{s.metrics?.right ?? 0}/{s.metrics?.tried ?? 0} right</span>
                <b>{s.metrics?.score ?? 0}</b>
              </li>
            ))}
          </ul>
        </section>
      )}
    </div>
  );
}

type Mic = 'idle' | 'listening' | 'checking';

function Round({ onEnd }: { onEnd: (answers: Answer[], costUsd: number, startedAt: number) => void }) {
  const queue = useRef<Prompt[]>(roundOrder());
  const requeued = useRef(new Set<string>());
  const answers = useRef<Answer[]>([]);
  const cost = useRef(0);
  const startedAt = useRef(Date.now());
  const left = useRef(ROUND_MS);
  const ended = useRef(false);
  const cancelListen = useRef<(() => void) | undefined>(undefined);
  const finishListen = useRef<(() => void) | undefined>(undefined);

  const [idx, setIdx] = useState(0);
  const [shownAt, setShownAt] = useState(performance.now());
  const [mic, setMic] = useState<Mic>('idle');
  const [feedback, setFeedback] = useState<Answer & { p: Prompt }>();
  const [hint, setHint] = useState(false);
  const [caption, setCaption] = useState('');
  const [typed, setTyped] = useState('');
  const [score, setScore] = useState(0);
  const [streak, setStreak] = useState(0);
  const [clock, setClock] = useState(ROUND_MS);
  const [err, setErr] = useState('');
  const how = useRef(ear());
  const p = queue.current[idx % queue.current.length]!;

  const end = () => {
    if (ended.current) return;
    ended.current = true;
    cancelListen.current?.();
    onEnd(answers.current, cost.current, startedAt.current);
  };

  // The clock runs only while a card is up and nothing is being checked.
  useEffect(() => {
    let last = performance.now();
    const id = setInterval(() => {
      const now = performance.now();
      const dt = now - last;
      last = now;
      if (mic !== 'checking' && !feedback) left.current -= dt;
      setClock(Math.max(0, left.current));
      if (left.current <= 0 && mic !== 'checking') { clearInterval(id); end(); }
    }, 100);
    return () => clearInterval(id);
  }, [mic, feedback]);

  // A new card: start listening by itself.
  useEffect(() => {
    if (feedback || ended.current) return;
    setShownAt(performance.now());
    setHint(false);
    setTyped('');
    if (how.current.kind !== 'none') void startListening();
    return () => cancelListen.current?.();
  }, [idx, feedback]);

  const answer = async (said: string, skipped = false) => {
    cancelListen.current = undefined;
    finishListen.current = undefined;
    const ms = performance.now() - shownAt;
    let verdict: Verdict = skipped ? 'skip' : localVerdict(p, said);
    let tip: string | undefined;
    if (verdict === 'close') {
      setMic('checking');
      const j = await judge(p, said, settings.value);
      cost.current += j.costUsd;
      verdict = j.verdict;
      tip = j.tip;
    }
    setMic('idle');
    const pts = points(verdict, ms, streak) - (hint && verdict === 'right' ? 3 : 0);
    const a: Answer = { id: p.id, said, verdict, points: Math.max(0, pts), ms: Math.round(ms), ...(tip ? { tip } : {}) };
    answers.current.push(a);
    setScore((s) => s + a.points);
    setStreak((s) => nextStreak(verdict, s));
    // A miss comes back a few cards later, once, so you get to say it right.
    if (verdict !== 'right' && !requeued.current.has(p.id)) {
      requeued.current.add(p.id);
      queue.current.splice(idx + 4, 0, p);
    }
    setFeedback({ ...a, p });
    if (verdict !== 'right' && canHear()) hear(p.fa, 0.9);
  };

  const next = () => {
    if (left.current <= 0) return end();
    setFeedback(undefined);
    setCaption('');
    setIdx((i) => i + 1);
  };

  // Right answers move on by themselves; misses wait a little longer so you can read all three forms.
  useEffect(() => {
    if (!feedback) return;
    const id = setTimeout(next, feedback.verdict === 'right' ? 1300 : 3500);
    return () => clearTimeout(id);
  }, [feedback]);

  async function startListening() {
    const e = how.current;
    setErr('');
    setCaption('');
    const t0 = performance.now();
    if (e.kind === 'browser') {
      let lastChange = 0;
      let cancelled = false;
      let l: Listening;
      try { l = listen((t) => { setCaption(t); lastChange = performance.now(); }); } catch { how.current = { kind: 'none' }; return; }
      setMic('listening');
      const tick = setInterval(() => {
        const now = performance.now();
        if (!lastChange && now - t0 > HINT_AFTER_MS) setHint(true);
        if ((lastChange && now - lastChange > END_SILENCE_MS) || now - t0 > MAX_ANSWER_MS + HINT_AFTER_MS) { clearInterval(tick); l.stop(); }
      }, 100);
      cancelListen.current = () => { cancelled = true; clearInterval(tick); l.cancel(); setMic('idle'); };
      finishListen.current = () => { clearInterval(tick); l.stop(); };
      try {
        const text = await l.done;
        clearInterval(tick);
        if (cancelled || ended.current) return;
        if (text) await answer(text); else setMic('idle');
      } catch (x) {
        clearInterval(tick);
        setMic('idle');
        how.current = { kind: 'none' };
        setErr(`${x instanceof Error ? x.message : String(x)} Type your answers for now.`);
      }
      return;
    }
    if (e.kind !== 'service') return;
    let rec: Recording;
    try {
      rec = await startRecording();
    } catch {
      how.current = { kind: 'none' };
      setErr('Microphone access was blocked. Allow it in the browser, or type your answers.');
      return;
    }
    setMic('listening');
    let spoke = 0;
    let quietSince = performance.now();
    const how2 = await new Promise<'done' | 'cancel'>((resolve) => {
      const tick = setInterval(() => {
        const now = performance.now();
        if (rec.level() > 0.08) { spoke ||= now; quietSince = now; }
        if (!spoke && now - t0 > HINT_AFTER_MS) setHint(true);
        if ((spoke && now - quietSince > END_SILENCE_MS) || (spoke && now - spoke > MAX_ANSWER_MS)) { clearInterval(tick); resolve('done'); }
      }, 80);
      cancelListen.current = () => { clearInterval(tick); resolve('cancel'); };
      finishListen.current = () => { clearInterval(tick); resolve('done'); };
    });
    if (how2 === 'cancel' || ended.current) { rec.cancel(); setMic('idle'); return; }
    const blob = await rec.stop();
    setMic('checking');
    try {
      // No hint to Whisper on purpose: priming it with the answer would hear the answer whatever you said.
      const r = await e.t.transcribe(blob);
      if (ended.current) return;
      if (!r.text.trim()) { setMic('idle'); setErr("Didn't catch that. Say it again."); void startListening(); return; }
      await answer(r.text);
    } catch (x) {
      setMic('idle');
      setErr(`Couldn't write that down: ${x instanceof Error ? x.message : String(x)} Type it instead.`);
    }
  }

  const secs = Math.ceil(clock / 1000);
  return (
    <div class="stack sayit-round">
      <div class="row sayit-top">
        <span class="pill sayit-score" aria-label="Score">{score}</span>
        {streak >= 2 && <span class="pill sayit-streak">{streak} in a row ×{multiplier(streak)}</span>}
        <span class="grow" />
        <span class={`sayit-clock${secs <= 10 ? ' low' : ''}`} aria-label={`${secs} seconds left`}>{secs}s</span>
      </div>
      <div class="sayit-bar" aria-hidden="true"><i style={{ inlineSize: `${(clock / ROUND_MS) * 100}%` }} /></div>

      {!feedback ? (
        <section class="card stack sayit-card">
          <p class="overline" style={{ margin: 0 }}>Say it in Persian</p>
          <p class="sayit-en">{p.en}</p>
          {hint && <p class="small muted" style={{ margin: 0 }}>Starts with <FaText>{hintFor(p)}</FaText></p>}
          {mic !== 'idle' && (
            <p class="small muted sayit-live" aria-live="polite">
              {caption ? <FaText>{caption}</FaText> : mic === 'checking' ? 'Checking…' : 'Listening…'}
            </p>
          )}
        </section>
      ) : (
        <Feedback f={feedback} onNext={next} />
      )}

      {err && <p class="error-box small" style={{ margin: 0 }}>{err}</p>}

      {!feedback && (
        <div class="stack">
          <div class="row sayit-actions">
            <button class="btn ghost sm" onClick={() => setHint(true)} disabled={hint}>Hint (−3)</button>
            {how.current.kind !== 'none' && (
              <button class={`sara-mic sayit-mic${mic === 'listening' ? ' on' : ''}`} disabled={mic === 'checking'}
                aria-label={mic === 'listening' ? 'Done' : 'Talk'}
                onClick={() => (mic === 'listening' ? finishListen.current?.() : startListening())}>
                <Icon name={mic === 'listening' ? 'stop' : 'speak'} size={28} />
              </button>
            )}
            <button class="btn ghost sm" disabled={mic === 'checking'} onClick={() => { cancelListen.current?.(); void answer('', true); }}>Skip</button>
          </div>
          <form class="sara-type sayit-type" onSubmit={(e) => { e.preventDefault(); if (typed.trim()) { cancelListen.current?.(); void answer(typed); } }}>
            <input type="text" dir="auto" lang="fa" value={typed} placeholder="یا تایپ کن…" aria-label="Type your answer"
              onInput={(e) => setTyped(e.currentTarget.value)} />
            <button class="icon-btn" type="submit" aria-label="Send" disabled={!typed.trim() || mic === 'checking'}><Icon name="send" size={20} /></button>
          </form>
          <button class="link-btn small" onClick={end}>End round</button>
        </div>
      )}
    </div>
  );
}

const VERDICT: Record<Verdict, { label: string; cls: string }> = {
  right: { label: 'Right!', cls: 'ok' },
  formal: { label: 'Right, but formal. Friends say:', cls: 'warn' },
  close: { label: 'Close. Spoken Tehrani:', cls: 'warn' },
  miss: { label: 'Not quite. Spoken Tehrani:', cls: 'bad' },
  skip: { label: 'Skipped. Spoken Tehrani:', cls: 'bad' },
};

function Forms({ p }: { p: Prompt }) {
  return (
    <div class="stack sayit-forms">
      <FaText as="p" class="big-fa" style={{ margin: 0 }}>{p.fa}</FaText>
      <p class="finglish" style={{ margin: 0 }}>{p.tr}</p>
      {p.formal !== p.fa && <p class="small muted" style={{ margin: 0 }}>Formal: <FaText>{p.formal}</FaText></p>}
    </div>
  );
}

function Feedback({ f, onNext }: { f: Answer & { p: Prompt }; onNext: () => void }) {
  const v = VERDICT[f.verdict];
  return (
    <section class={`card stack sayit-card sayit-${v.cls}`} aria-live="assertive">
      <div class="row"><b class="grow">{v.label}</b>{f.points > 0 && <span class="pill">+{f.points}</span>}</div>
      {f.said && f.verdict !== 'right' && <p class="small muted" style={{ margin: 0 }}>You said: <FaText>{f.said}</FaText></p>}
      <Forms p={f.p} />
      {f.tip && <p class="small" style={{ margin: 0 }}>{f.tip}</p>}
      {f.verdict !== 'right' && <p class="small muted" style={{ margin: 0 }}>Say it out loud now. It comes back in a few cards.</p>}
      <button class="btn ghost sm" onClick={onNext}>Next</button>
    </section>
  );
}

function Done({ r, onAgain, onHome }: { r: { summary: RoundSummary; newCards: number; newBest: boolean; answers: Answer[] }; onAgain: () => void; onHome: () => void }) {
  const s = r.summary;
  const missed = missedPrompts(r.answers);
  const close = r.answers.filter((a) => a.verdict === 'close').length;
  return (
    <div class="stack">
      <section class="card stack sayit-hero">
        <p class="overline" style={{ margin: 0 }}>{r.newBest ? 'New best!' : 'Round over'}</p>
        <p class="sayit-final">{s.score}</p>
        <div class="row sayit-stats">
          <span class="pill">{s.right}/{s.tried} right</span>
          <span class="pill">Best streak {s.bestStreak}</span>
          {close > 0 && <span class="pill">{close} close</span>}
          {s.costUsd > 0 && <span class="pill">${s.costUsd.toFixed(4)}</span>}
        </div>
        <div class="row">
          <button class="btn" onClick={onAgain}>Play again</button>
          <button class="btn ghost" onClick={onHome}>Done</button>
        </div>
        {r.newCards > 0 && <p class="small muted" style={{ margin: 0 }}>{r.newCards === 1 ? '1 missed line is now a card in your reviews, and it opens' : `${r.newCards} missed lines are now cards in your reviews, and they open`} your next round.</p>}
      </section>
      {missed.length > 0 && (
        <section class="card stack">
          <h3 style={{ margin: 0 }}>Say these out loud once more</h3>
          {missed.map((p) => (
            <div key={p.id} class="stack sayit-miss">
              <div class="row"><span class="grow small">{p.en}</span>
                {canHear() && <button class="icon-btn" aria-label="Play" onClick={() => hear(p.fa, 0.9)}><Icon name="play" size={18} /></button>}
              </div>
              <Forms p={p} />
            </div>
          ))}
        </section>
      )}
    </div>
  );
}

