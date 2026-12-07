import { useEffect, useRef, useState } from 'preact/hooks';
import { db, metricSeries, type SessionRow, type TranscriptRow } from '../../core/db';
import { audioDuration } from '../../core/speech';
import { restore } from '../../core/privacy/redact';
import { errorFamily } from '../../core/fa';
import { settings, updateSettings } from '../../ui/state';
import { go } from '../../ui/router';
import { KeyGate } from '../../ui/KeyGate';
import { Recorder } from '../../ui/Recorder';
import { CardReview } from '../../ui/CardReview';
import { MetricTile } from '../../ui/Spark';
import {
  analyseStep, average, cleanupStep, createSession, debriefSessions, deleteSession, pickSpeaker, saveStep, setTurns, transcribeStep,
  type DebriefState, type Turn,
} from './logic';

const mmss = (sec?: number) => (sec === undefined ? '' : `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`);

export function Debrief({ sub }: { sub?: string }) {
  return (
    <KeyGate need={['anthropic']}>
      {sub ? <SessionView id={sub} /> : <Home />}
    </KeyGate>
  );
}

// ---------------- home ----------------

function Consent({ onDone }: { onDone: () => void }) {
  const who = settings.value.friendName || 'my friend';
  return (
    <section class="card stack">
      <h2>First, ask your friend</h2>
      <p style={{ margin: 0 }}>Read this to {who}, or send it:</p>
      <blockquote class="small" style={{ margin: 0, padding: '10px 14px', background: 'var(--soft)', borderRadius: 12 }}>
        I'd like to record some of our chats to practise my Persian. The audio stays on my phone. A transcript, with your name removed, is sent to a speech-to-text service and to Claude (an AI) to find my mistakes. You can ask me to delete any recording at any time.
      </blockquote>
      <button class="btn" onClick={async () => { await updateSettings({ consents: [...settings.value.consents, { who, at: Date.now() }] }); onDone(); }}>
        {who === 'my friend' ? 'My friend agreed' : `${who} agreed`}
      </button>
      <p class="small muted" style={{ margin: 0 }}>Add your friend's name in <a href="#/settings">Settings</a> so it's removed before anything is sent.</p>
    </section>
  );
}

function Home() {
  const [sessions, setSessions] = useState<SessionRow[]>([]);
  const [series, setSeries] = useState<{ e: number[]; en: number[] }>({ e: [], en: [] });
  const [consentGiven, setConsentGiven] = useState(settings.value.consents.length > 0);
  const [partnerOk, setPartnerOk] = useState(true);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    debriefSessions().then(setSessions);
    Promise.all([metricSeries('speech.errorsPer100'), metricSeries('speech.englishPerMin')]).then(([e, en]) =>
      setSeries({ e: e.map((m) => m.value), en: en.map((m) => m.value) }));
  }, []);

  const start = async (audio: Blob, marks: number[]) => {
    setBusy(true);
    const s = await createSession(audio, { consent: partnerOk, marks, durationSec: await audioDuration(audio) });
    go(`/tool/debrief/${s.id}`);
  };
  const last = sessions.find((s) => s.status === 'done');
  const lastM = last ? (last.analysis as DebriefState).metrics : undefined;

  return (
    <>
      {!consentGiven ? <Consent onDone={() => setConsentGiven(true)} /> : (
        <section class="card stack">
          <h2>New debrief</h2>
          <p class="small" style={{ margin: 0 }}>
            Record your session here, or record the call with another app (WhatsApp, a call recorder, Voice Memos) and upload it. On iPhone, recording here stops if the screen locks.
          </p>
          <Recorder onAudio={start} markable uploadLabel="Upload the call" />
          <label class="row small">
            <input type="checkbox" checked={partnerOk} onChange={(e) => setPartnerOk(e.currentTarget.checked)} />
            My friend agreed to this session being analysed
          </label>
          {!partnerOk && <p class="small muted" style={{ margin: 0 }}>Only your own lines will be sent. This needs a service that separates voices (Azure Speech).</p>}
          {busy && <div class="banner">Saving…</div>}
        </section>
      )}

      {(series.e.length > 0 || lastM) && (
        <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
          <MetricTile label="Errors per 100 words" value={lastM?.errorsPer100} series={series.e} />
          <MetricTile label="English words a minute" value={lastM?.englishPerMin} series={series.en} />
        </div>
      )}

      {sessions.length > 0 && (
        <section class="card stack">
          <h2>Past sessions</h2>
          {sessions.map((s) => {
            const st = s.analysis as DebriefState;
            return (
              <a href={`#/tool/debrief/${s.id}`} class="row" style={{ textDecoration: 'none', color: 'inherit', borderBlockStart: '1px solid var(--line)', paddingBlockStart: 8 }}>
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
  const show = (t: string) => (tr ? restore(t, tr.redactions) : t);
  const stepIndex = STEPS.findIndex(([stages]) => stages.includes(st.stage));

  return (
    <>
      <a href="#/tool/debrief" class="small">← All sessions</a>
      {audioUrl && <audio ref={audioEl} controls src={audioUrl} style={{ inlineSize: '100%' }} />}

      {stepIndex >= 0 && (
        <section class="card stack">
          <h2>Working on it</h2>
          {STEPS.map(([, label], i) => (
            <div class="row"><span>{i < stepIndex ? '✓' : i === stepIndex ? (running ? '⏳' : '•') : '○'}</span><span class={i > stepIndex ? 'muted' : ''}>{label}</span></div>
          ))}
          <p class="small muted" style={{ margin: 0 }}>You can leave this screen; it carries on from the last finished step next time.</p>
          {st.error && (
            <>
              <div class="error-box">{st.error}</div>
              <button class="btn" disabled={running} onClick={() => advance(s)}>Try again</button>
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
  const [saving, setSaving] = useState(false);
  const counted = r.errors.filter((e) => !e.selfCorrected);
  const self = r.errors.filter((e) => e.selfCorrected);
  const groups = new Map<string, typeof counted>();
  for (const e of counted) groups.set(e.type, [...(groups.get(e.type) ?? []), e]);

  return (
    <>
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <MetricTile label="Errors per 100 words" value={m.errorsPer100} before={average(all, 'errorsPer100', s.id)} />
        <MetricTile label="English words a minute" value={m.englishPerMin} before={average(all, 'englishPerMin', s.id)} />
        <MetricTile label="Your share of talk" value={m.talkShare * 100} unit="%" before={(() => { const a = average(all, 'talkShare', s.id); return a === undefined ? undefined : a * 100; })()} lowerIsBetter={false} />
        <MetricTile label="Minutes you spoke" value={m.minutesSpoken} lowerIsBetter={false} />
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
                  <div class="small">{e.explanation}{e.partnerCorrected ? ' · your friend corrected this' : ''}{e.at !== undefined ? ` · ▶ ${mmss(e.at)}` : ''}</div>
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
          <CardReview drafts={r.cards} saving={saving} onSave={async (acc) => { setSaving(true); onSaved(await saveStep(s, acc)); setSaving(false); }} />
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
