import { useEffect, useRef, useState } from 'preact/hooks';
import { db, metricSeries, type SessionRow, type TranscriptRow } from '../../core/db';
import { audioDuration, availableTranscribers } from '../../core/speech';
import { canRecognise, captionAll, type Captioning } from '../../core/speech/browser-stt';
import { restore } from '../../core/privacy/redact';
import { errorFamily } from '../../core/fa';
import { settings, updateSettings } from '../../ui/state';
import { go } from '../../ui/router';
import { KeyGate } from '../../ui/KeyGate';
import { Recorder } from '../../ui/Recorder';
import { CardReview } from '../../ui/CardReview';
import { MetricTile } from '../../ui/Spark';
import { Icon } from '../../ui/Icon';
import {
  analyseStep, average, chatSpeakers, cleanupStep, createSession, createTextSession, debriefSessions, deleteSession, parseChat, pickSpeaker, saveStep, setTurns, transcribeStep,
  type DebriefState, type Turn,
} from './logic';

const mmss = (sec?: number) => (sec === undefined ? '' : `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`);

export function Debrief({ sub }: { sub?: string }) {
  return (
    <KeyGate need={['anthropic']} why="Claude finds your mistakes, gives you the Persian for the bits you said in English, and makes cards.">
      {sub ? <SessionView id={sub} /> : <Home />}
    </KeyGate>
  );
}

// ---------------- home ----------------

function Consent({ onDone }: { onDone: () => void }) {
  const who = settings.value.friendName || 'my friend';
  return (
    <div class="stack" style={{ background: 'var(--soft)', borderRadius: 12, padding: 12 }}>
      <p class="small" style={{ margin: 0 }}>To include {who}'s messages, ask once. Read this to them, or send it:</p>
      <blockquote class="small" style={{ margin: 0 }}>
        I'd like to paste some of our chats into my study app to find my mistakes. Your name is removed, and the text goes to Claude (an AI) only to check my Persian. Nothing is kept anywhere else, and I'll delete any chat you ask me to.
      </blockquote>
      <button class="btn ghost" onClick={async () => { await updateSettings({ consents: [...settings.value.consents, { who, at: Date.now() }] }); onDone(); }}>
        {who === 'my friend' ? 'My friend agreed' : `${who} agreed`}
      </button>
    </div>
  );
}

type Input = 'chat' | 'retell';

function Home() {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [series, setSeries] = useState<{ chat: number[]; speech: number[] }>({ chat: [], speech: [] });
  const [mode, setMode] = useState<Input>('chat');
  useEffect(() => {
    debriefSessions().then(setSessions);
    Promise.all([metricSeries('chat.errorsPer100'), metricSeries('speech.errorsPer100')]).then(([c, sp]) =>
      setSeries({ chat: c.map((m) => m.value), speech: sp.map((m) => m.value) }));
  }, []);

  return (
    <>
      <section class="card stack">
        <div class="seg" role="tablist">
          <button role="tab" aria-selected={mode === 'chat'} onClick={() => setMode('chat')}>A text chat</button>
          <button role="tab" aria-selected={mode === 'retell'} onClick={() => setMode('retell')}>After a call</button>
        </div>
        {mode === 'chat' ? <ChatInput /> : <RetellInput />}
      </section>

      {(series.chat.length > 0 || series.speech.length > 0) && (
        <div class="stats">
          <MetricTile label="Chat errors per 100 words" value={series.chat.at(-1)} before={series.chat.at(-2)} series={series.chat} />
          <MetricTile label="Spoken errors per 100 words" value={series.speech.at(-1)} before={series.speech.at(-2)} series={series.speech} />
        </div>
      )}

      {sessions.length > 0 && (
        <section class="card stack">
          <h3 style={{ margin: 0 }}>Past debriefs</h3>
          {sessions.map((s) => {
            const st = s.analysis as DebriefState;
            const icon = st.kind === 'chat' ? 'debrief' : 'speak';
            return (
              <a key={s.id} href={`#/tool/debrief/${s.id}`} class="row" style={{ textDecoration: 'none', color: 'inherit', borderBlockStart: '1px solid var(--hairline)', paddingBlockStart: 12, flexWrap: 'nowrap' }}>
                <span class="faint" style={{ display: 'grid' }}><Icon name={icon} size={20} /></span>
                <span class="grow">{new Date(s.startedAt).toLocaleString('en-GB', { weekday: 'short', day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' })}</span>
                {st.metrics ? <span class="small">{st.metrics.errorsPer100.toFixed(1)} errors/100</span> : <span class="pill next">{st.error ? 'Needs a retry' : 'In progress'}</span>}
              </a>
            );
          })}
        </section>
      )}
    </>
  );
}

function ChatInput() {
  const [text, setText] = useState('');
  const [me, setMe] = useState('');
  const [withFriend, setWithFriend] = useState(settings.value.consents.length > 0);
  const [asked, setAsked] = useState(settings.value.consents.length > 0);
  const [busy, setBusy] = useState(false);
  const lines = parseChat(text);
  const people = chatSpeakers(lines);
  const meName = me || (people.length === 1 ? people[0]! : '');
  const mine = lines.filter((l) => l.who === meName).length;

  const start = async () => {
    setBusy(true);
    const s = await createTextSession(settings.value, { kind: 'chat', lines, me: meName, consent: withFriend && asked });
    go(`/tool/debrief/${s.id}`);
  };

  return (
    <>
      <p class="small" style={{ margin: 0 }}>
        Paste a stretch of your chat with your friend. In WhatsApp: hold a message, tap <i>Copy</i>, or <i>Export chat</i> without media. Lines like <code>Ali: سلام</code> work too.
      </p>
      <textarea dir="auto" placeholder="Ali: سلام، خوبی؟&#10;Me: مرسی، خوبم. دیروز رفتم..." value={text} onInput={(e) => setText(e.currentTarget.value)} />
      {people.length > 1 && (
        <label class="row" style={{ flexWrap: 'nowrap' }}>
          <span class="grow small">Which one is you?</span>
          <select style={{ inlineSize: 'auto' }} value={meName} onChange={(e) => setMe(e.currentTarget.value)}>
            <option value="">Pick…</option>
            {people.map((p) => <option key={p} value={p}>{p}</option>)}
          </select>
        </label>
      )}
      <label class="row small" style={{ flexWrap: 'nowrap' }}>
        <input type="checkbox" checked={withFriend} onChange={(e) => setWithFriend(e.currentTarget.checked)} />
        <span>Include my friend's messages (for context and their best phrases)</span>
      </label>
      {withFriend && !asked && <Consent onDone={() => setAsked(true)} />}
      {!withFriend && <p class="small muted" style={{ margin: 0 }}>Only your own messages will be sent.</p>}
      <button class="btn" disabled={busy || !mine} onClick={start}>
        {busy ? 'Saving…' : mine ? `Debrief ${mine} message${mine === 1 ? '' : 's'} of mine` : lines.length ? 'Pick which one is you' : 'Paste a chat first'}
      </button>
    </>
  );
}

function RetellInput() {
  const [text, setText] = useState('');
  const [busy, setBusy] = useState(false);
  // No transcription key: never record something that can't be heard. Type it, or let the browser listen into the box.
  const canTranscribe = availableTranscribers(settings.value).length > 0;
  const cap = useRef<Captioning | null>(null);
  const [dictating, setDictating] = useState(false);
  const before = useRef('');
  useEffect(() => () => cap.current?.cancel(), []);
  const dictate = async () => {
    if (cap.current) {
      const c = cap.current;
      cap.current = null;
      setDictating(false);
      const heard = await c.stop();
      if (heard) setText(`${before.current} ${heard}`.trim());
      return;
    }
    before.current = text;
    cap.current = captionAll((t) => setText(`${before.current} ${t}`.trim()));
    setDictating(true);
  };
  const fromAudio = async (audio: Blob) => {
    setBusy(true);
    const s = await createSession(audio, { consent: false, marks: [], durationSec: await audioDuration(audio), kind: 'retell' });
    go(`/tool/debrief/${s.id}`);
  };
  const fromText = async () => {
    setBusy(true);
    const s = await createTextSession(settings.value, { kind: 'retell', text });
    go(`/tool/debrief/${s.id}`);
  };
  const typing = (
    <div class="stack" style={{ marginBlockStart: 8 }}>
      <textarea dir="auto" placeholder="امروز با … حرف زدیم درباره‌ی … I wanted to say …" value={text} onInput={(e) => setText(e.currentTarget.value)} />
      {!canTranscribe && canRecognise() && (
        <button class={`btn ${dictating ? 'danger' : 'ghost'}`} onClick={dictate}>{dictating ? 'Stop listening' : 'Speak it (your browser listens)'}</button>
      )}
      <button class="btn" disabled={busy || dictating || text.trim().length < 10} onClick={fromText}>Debrief this</button>
    </div>
  );
  return (
    <>
      <p class="small" style={{ margin: 0 }}>
        Right after the call, tell it back in Persian in a minute or two: what you talked about, and what you wanted to say but couldn't. Use English for the gaps, e.g. <i>I wanted to say "I've been meaning to call you"</i>. You get the Persian for each gap, and fixes, as cards. Only your own voice is recorded, and it stays on this phone.
      </p>
      {canTranscribe ? (
        <>
          <Recorder onAudio={fromAudio} uploadLabel="Upload a voice note" />
          <details>
            <summary class="small">Or type it</summary>
            {typing}
          </details>
        </>
      ) : (
        <>
          <div class="banner">
            {canRecognise() ? 'Speak it and your browser writes it down, or type it.' : 'Type it, mistakes and all.'}{' '}
            To record a voice note instead, <a href="#/settings/openai">add an OpenAI key</a>.
          </div>
          {typing}
        </>
      )}
      {busy && <div class="banner">Saving…</div>}
    </>
  );
}

// ---------------- one session ----------------

const STEPS: [DebriefState['stage'][], string][] = [
  [['captured'], 'Transcribing'],
  [['transcribed', 'pick-speaker'], 'Checking speakers'],
  [['cleaned'], 'Analysing'],
];

function SessionView({ id }: { id: string }) {
  const [s, setS] = useState<SessionRow | null | undefined>(undefined);
  const [tr, setTr] = useState<TranscriptRow | undefined>();
  const [running, setRunning] = useState(false);
  const [tab, setTab] = useState<'debrief' | 'transcript'>('debrief');
  const [all, setAll] = useState<SessionRow[]>([]);
  const audioEl = useRef<HTMLAudioElement>(null);
  const [audioUrl, setAudioUrl] = useState('');

  useEffect(() => {
    db.sessions.get(id).then((x) => setS(x ?? null));
    db.audio.get(id).then((a) => a && setAudioUrl(URL.createObjectURL(a.blob)));
    debriefSessions().then(setAll);
  }, [id]);
  useEffect(() => { if (s?.transcriptId) db.transcripts.get(s.transcriptId).then(setTr); }, [s?.transcriptId]);
  useEffect(() => () => { if (audioUrl) URL.revokeObjectURL(audioUrl); }, [audioUrl]);

  const st = s?.analysis as DebriefState | undefined;

  /** Run the next steps until one needs the learner or fails. Each step is saved, so this resumes. */
  const advance = async (from: SessionRow) => {
    setRunning(true);
    let cur = from;
    for (let guard = 0; guard < 4; guard++) {
      const stage = (cur.analysis as DebriefState).stage;
      let next = cur;
      if (stage === 'captured') next = await transcribeStep(cur, settings.value);
      else if (stage === 'transcribed') next = await cleanupStep(cur, settings.value);
      else if (stage === 'cleaned' && !(cur.analysis as DebriefState).inferredSpeakers) next = await analyseStep(cur, settings.value);
      else break;
      setS(next);
      if ((next.analysis as DebriefState).error || (next.analysis as DebriefState).stage === stage) break;
      cur = next;
    }
    setRunning(false);
  };
  useEffect(() => {
    if (s && st && !running && !st.error && (['captured', 'transcribed'].includes(st.stage) || (st.stage === 'cleaned' && !st.inferredSpeakers))) void advance(s);
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [s?.id]);

  if (s === undefined) return <p class="muted">Loading…</p>;
  if (s === null || !st) return <div class="card">This session isn't on this device. <a href="#/tool/debrief">Back</a></div>;

  const play = (at?: number) => {
    if (at === undefined || !audioEl.current) return;
    audioEl.current.currentTime = Math.max(0, at - 2);
    void audioEl.current.play();
  };
  const show = (t: string) => restore(t, tr?.redactions ?? st.redactions ?? []);
  // Text debriefs skip transcription and the speaker check.
  const steps = st.kind === 'chat' || (st.kind === 'retell' && !s.transcriptId && st.stage !== 'captured') ? STEPS.slice(2) : STEPS;
  const stepIndex = steps.findIndex(([stages]) => stages.includes(st.stage));

  return (
    <>
      <a href="#/tool/debrief" class="small">← All sessions</a>
      {audioUrl && <audio ref={audioEl} controls src={audioUrl} style={{ inlineSize: '100%' }} />}

      {stepIndex >= 0 && (
        <section class="card stack">
          <h2>Working on it</h2>
          {steps.map(([, label], i) => (
            <div class="row"><span>{i < stepIndex ? '✓' : i === stepIndex ? (running ? '…' : '•') : '○'}</span><span class={i > stepIndex ? 'muted' : ''}>{label}</span></div>
          ))}
          <p class="small muted" style={{ margin: 0 }}>You can leave this screen; it carries on from the last finished step next time.</p>
          {st.error && (
            <>
              <div class="error-box">{st.error}</div>
              <button class="btn" disabled={running} onClick={() => advance(s)}>Try again</button>
              {st.stage === 'captured' && <a class="btn ghost" href="#/tool/debrief">Type it instead</a>}
            </>
          )}
        </section>
      )}

      {st.stage === 'pick-speaker' && tr && <PickSpeaker tr={tr} show={show} onPick={async (label) => { const n = await pickSpeaker(s, label); setS(n); void advance(n); }} />}
      {st.stage === 'cleaned' && st.inferredSpeakers && st.turns && (
        <SpeakerCheck turns={st.turns} show={show} onDone={async (turns) => {
          let n = await setTurns(s, turns);
          n = { ...n, analysis: { ...(n.analysis as DebriefState), inferredSpeakers: false } };
          await db.sessions.put(n);
          setS(n);
          void advance(n);
        }} />
      )}

      {(st.stage === 'analysed' || st.stage === 'done') && st.result && st.metrics && (
        <>
          <div class="row">
            <button class={`btn ${tab === 'debrief' ? '' : 'ghost'}`} onClick={() => setTab('debrief')}>Debrief</button>
            <button class={`btn ${tab === 'transcript' ? '' : 'ghost'}`} onClick={() => setTab('transcript')}>Transcript</button>
          </div>
          {tab === 'transcript' ? <TranscriptView turns={st.turns ?? []} result={st.result} show={show} play={play} /> : (
            <Results s={s} st={st} all={all} show={show} play={play} onSaved={setS} />
          )}
        </>
      )}

      <button class="btn ghost small" onClick={async () => { if (confirm('Delete this recording, its transcript and its numbers from this device?')) { await deleteSession(s.id); go('/tool/debrief'); } }}>
        Delete this session
      </button>
    </>
  );
}

function PickSpeaker({ tr, show, onPick }: { tr: TranscriptRow; show: (t: string) => string; onPick: (label: string) => void }) {
  const labels = [...new Set(tr.segments.map((x) => x.speaker))].filter((l) => l !== '?');
  return (
    <section class="card stack">
      <h2>Which voice is you?</h2>
      <p class="small muted" style={{ margin: 0 }}>Only your lines will be sent for analysis.</p>
      {labels.map((l) => (
        <div class="stack" style={{ borderBlockStart: '1px solid var(--line)', paddingBlockStart: 8 }}>
          {tr.segments.filter((x) => x.speaker === l).slice(0, 3).map((x) => <div class="fa small" dir="rtl" lang="fa">{show(x.text)}</div>)}
          <button class="btn ghost" onClick={() => onPick(l)}>This is me</button>
        </div>
      ))}
    </section>
  );
}

function SpeakerCheck({ turns, show, onDone }: { turns: Turn[]; show: (t: string) => string; onDone: (t: Turn[]) => void }) {
  const [ts, setTs] = useState(turns);
  const flip = (i: number) => setTs(ts.map((t, j) => (j === i ? { ...t, speaker: t.speaker === 'learner' ? 'partner' : 'learner' } : t)));
  return (
    <section class="card stack">
      <h2>Check who said what</h2>
      <p class="small muted" style={{ margin: 0 }}>The speech service couldn't tell the voices apart, so Claude guessed. Tap a line to switch it.</p>
      <button class="btn ghost" onClick={() => setTs(ts.map((t) => ({ ...t, speaker: t.speaker === 'learner' ? 'partner' : 'learner' })))}>Swap everyone</button>
      {ts.map((t, i) => (
        <button onClick={() => flip(i)} style={{ textAlign: 'start', border: 0, borderRadius: 12, padding: 8, background: t.speaker === 'learner' ? 'var(--lapis-soft)' : 'var(--soft)' }}>
          <span class="small" style={{ fontWeight: 800 }}>{t.speaker === 'learner' ? 'Me' : 'Friend'}</span>
          <div class="fa" dir="rtl" lang="fa">{show(t.clean)}</div>
        </button>
      ))}
      <button class="btn" onClick={() => onDone(ts)}>Looks right, analyse</button>
    </section>
  );
}

function Results({ s, st, all, show, play, onSaved }: {
  s: SessionRow; st: DebriefState; all: SessionRow[]; show: (t: string) => string; play: (at?: number) => void; onSaved: (s: SessionRow) => void;
}) {
  const r = st.result!;
  const m = st.metrics!;
  // Compare like with like: chats with chats, spoken with spoken.
  const written = !s.transcriptId;
  const same = all.filter((x) => !x.transcriptId === written && ((x.analysis as DebriefState).kind ?? 'audio') === (st.kind ?? 'audio'));
  const [saving, setSaving] = useState(false);
  const counted = r.errors.filter((e) => !e.selfCorrected);
  const self = r.errors.filter((e) => e.selfCorrected);
  const groups = new Map<string, typeof counted>();
  for (const e of counted) groups.set(e.type, [...(groups.get(e.type) ?? []), e]);

  return (
    <>
      <div class="stats">
        {written ? (
          <>
            <MetricTile label="Errors per 100 words" value={m.errorsPer100} before={average(same, 'errorsPer100', s.id)} />
            <MetricTile label="English per 100 words" value={m.learnerWords ? (m.english / m.learnerWords) * 100 : 0} />
          </>
        ) : (
          <>
            <MetricTile label="Errors per 100 words" value={m.errorsPer100} before={average(same, 'errorsPer100', s.id)} />
            <MetricTile label="English words a minute" value={m.englishPerMin} before={average(same, 'englishPerMin', s.id)} />
            {st.kind !== 'retell' && <MetricTile label="Your share of talk" value={m.talkShare * 100} unit="%" before={(() => { const a = average(same, 'talkShare', s.id); return a === undefined ? undefined : a * 100; })()} lowerIsBetter={false} />}
            <MetricTile label="Minutes you spoke" value={m.minutesSpoken} lowerIsBetter={false} />
          </>
        )}
      </div>

      <section class="card stack" style={{ borderColor: 'var(--pistachio)' }}>
        <h2>Well done</h2>
        <p style={{ margin: 0 }}>{show(r.praise)}</p>
      </section>

      <section class="card stack">
        <h2>Top fixes for this week</h2>
        {r.topFixes.map((f, i) => (
          <div>
            <b>{i + 1}. {f.pattern}</b>
            {f.examples.map((x) => <div class="fa small" dir="auto">{show(x)}</div>)}
          </div>
        ))}
      </section>

      {counted.length > 0 && (
        <section class="card stack">
          <h2>Errors ({counted.length})</h2>
          {[...groups].map(([type, es]) => (
            <div class="stack" style={{ gap: 6 }}>
              <span class="pill planned">{errorFamily(es[0]!.type)} · {type}</span>
              {es.map((e) => (
                <button onClick={() => play(e.at)} style={{ textAlign: 'start', border: 0, background: 'var(--soft)', borderRadius: 12, padding: 10 }}>
                  <div class="fa" dir="rtl" lang="fa"><del style={{ color: 'var(--pomegranate)' }}>{show(e.wrong)}</del> ← <b style={{ color: 'var(--pistachio-ink)' }}>{show(e.right)}</b></div>
                  <div class="small">{e.explanation}{e.partnerCorrected ? ' · your friend corrected this' : ''}{e.at ? ` · ▶ ${mmss(e.at)}` : ''}</div>
                </button>
              ))}
            </div>
          ))}
        </section>
      )}

      {self.length > 0 && (
        <section class="card stack" style={{ background: 'var(--pistachio-soft)' }}>
          <h2>You caught these yourself</h2>
          {self.map((e) => <div class="fa small" dir="rtl" lang="fa">{show(e.wrong)} ← {show(e.right)}</div>)}
          <p class="small muted" style={{ margin: 0 }}>Not counted as errors: noticing is the skill.</p>
        </section>
      )}

      {r.englishFallbacks.length > 0 && (
        <section class="card stack">
          <h2>Where you used English</h2>
          {r.englishFallbacks.map((f) => (
            <div class="row"><i class="grow">{f.en}</i><span class="fa" dir="rtl" lang="fa">{show(f.fa)}</span></div>
          ))}
        </section>
      )}

      {r.partnerPhrases.length > 0 && (
        <section class="card stack">
          <h2>Phrases worth stealing from your friend</h2>
          {r.partnerPhrases.map((p) => <div class="row"><span class="fa grow" dir="rtl" lang="fa">{show(p.fa)}</span><span class="small muted">{p.en}</span></div>)}
        </section>
      )}

      {r.markedMoments.length > 0 && (
        <section class="card stack">
          <h2>Your marked moments</h2>
          {r.markedMoments.map((p) => <div><span class="small muted">{mmss(p.at)} </span><span class="fa" dir="rtl" lang="fa">{show(p.suggestion)}</span> <span class="small">({p.en})</span></div>)}
        </section>
      )}

      <section class="card stack">
        <h2>New cards</h2>
        {st.stage === 'done' ? <p class="small" style={{ margin: 0 }}>Done. Your accepted cards are saved for review, the errors are in your log, and today's Converse habit is ticked.</p> : (
          <CardReview drafts={r.cards} saving={saving} onSave={async (acc) => { setSaving(true); onSaved(await saveStep(s, acc, settings.value)); setSaving(false); }} />
        )}
        <p class="small muted" style={{ margin: 0 }}>This debrief cost about ${st.costUsd.toFixed(2)} of your API credit.</p>
      </section>
    </>
  );
}

function TranscriptView({ turns, result, show, play }: { turns: Turn[]; result: DebriefState['result']; show: (t: string) => string; play: (at?: number) => void }) {
  const wrongs = (result?.errors ?? []).map((e) => e.wrong).filter(Boolean);
  const mark = (text: string) => {
    let parts: (string | preact.JSX.Element)[] = [text];
    for (const w of wrongs) {
      parts = parts.flatMap((p) => typeof p !== 'string' ? [p] : p.split(w).flatMap((x, i) => (i ? [<u style={{ textDecorationColor: 'var(--pomegranate)', textDecorationThickness: 2 }}>{w}</u>, x] : [x])));
    }
    return parts;
  };
  return (
    <section class="card stack">
      {turns.map((t) => (
        <button onClick={() => play(t.start)} style={{ textAlign: 'start', border: 0, borderRadius: 12, padding: 8, background: t.speaker === 'learner' ? 'var(--lapis-soft)' : 'var(--soft)' }}>
          <span class="small" style={{ fontWeight: 800 }}>{t.speaker === 'learner' ? 'Me' : 'Friend'} {mmss(t.start)}</span>
          <div class="fa" dir="rtl" lang="fa">{t.speaker === 'learner' ? mark(show(t.clean)) : show(t.clean)}</div>
        </button>
      ))}
    </section>
  );
}
