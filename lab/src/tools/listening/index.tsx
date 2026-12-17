import { londonDate } from '../../core/db';
import { episodeOn, watchUrl } from '../../core/plan/majid';
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { db, type SessionRow } from '../../core/db';
import { estimateUsd } from '../../core/claude/models';
import { ClaudeError } from '../../core/claude/client';
import { dueCards } from '../../core/srs/review';
import { knownKeys } from '../../core/srs/vocab';
import { azureCharsThisMonth, deviceVoices, FREE_TIER_CHARS, freeTierLevel, speakDevice } from '../../core/speech/tts';
import { MISS_TAGS } from '../../core/listen/drill';
import { saveRelisten } from '../../core/listen/relisten';
import { settings } from '../../ui/state';
import { go } from '../../ui/router';
import { FaText } from '../../ui/FaText';
import { Icon } from '../../ui/Icon';
import { ListenReview } from '../../ui/ListenReview';
import { WatchList } from '../../ui/WatchList';
import { SegmentDrill, type Gloss } from '../../ui/SegmentDrill';
import { useSegmentPlayer } from '../../ui/player';
import {
  BUDGETS, COVERAGE_MIN, LENGTHS, SPEEDS, THEMES, answer, buildPack, createDialogue, dialogueAudio, dialogueSessions, finishDrill,
  markFollowable, renderDialogue, saveResult, startDrill, type DialogueState,
} from './logic';

export function Listening({ sub }: { sub?: string }) {
  if (sub === 'review') return <ListenReview tool="listening" back="#/tool/listening" />;
  if (sub === 'pack') return <Pack />;
  const [id, more] = (sub ?? '').split('/');
  if (id) return <DialogueView id={id} relisten={more === 'relisten'} />;
  return <Home />;
}

const mins = (s: number) => (s >= 60 ? `${Math.round(s / 60)} min` : `${s} s`);

function AzureUsage() {
  const [chars, setChars] = useState<number | undefined>();
  useEffect(() => { azureCharsThisMonth().then(setChars); }, []);
  if (chars === undefined || !settings.value.keys.azureSpeech?.key) return null;
  const level = freeTierLevel(chars);
  const share = Math.min(1, chars / FREE_TIER_CHARS);
  return (
    <div class="stack" style={{ gap: 6 }}>
      <div class="row small" style={{ justifyContent: 'space-between' }}>
        <span>Azure voices this month</span>
        <span class="muted">{chars.toLocaleString('en-GB')} of {(FREE_TIER_CHARS / 1000).toFixed(0)}k free characters</span>
      </div>
      <div style={{ blockSize: 6, borderRadius: 3, background: 'var(--hairline)' }}>
        <div style={{ blockSize: 6, borderRadius: 3, inlineSize: `${share * 100}%`, background: level === 'ok' ? 'var(--accent)' : 'var(--warning)' }} />
      </div>
      {level !== 'ok' && <div class="banner">{level === 'over' ? "This month's free voice characters are used up: new dialogues may be charged by Azure." : "You've used 80% of this month's free voice characters. Replays are free (they're cached)."}</div>}
    </div>
  );
}

function Home() {
  const [theme, setTheme] = useState(THEMES[0]!.id);
  const [custom, setCustom] = useState('');
  const [seconds, setSeconds] = useState(120);
  const [budget, setBudget] = useState(5);
  const [rate, setRate] = useState(1);
  const [busy, setBusy] = useState(false);
  const [problem, setProblem] = useState<string | undefined>();
  const [past, setPast] = useState<SessionRow[]>([]);
  const [due, setDue] = useState(0);
  useEffect(() => {
    dialogueSessions().then(setPast);
    dueCards('listening').then((c) => setDue(c.length));
  }, []);
  const hasClaude = !!settings.value.keys.anthropic;
  const hasAzure = !!settings.value.keys.azureSpeech?.key;
  const rendered = past.filter((s) => (s.analysis as DialogueState).audioPath).length;

  const make = async () => {
    setBusy(true);
    setProblem(undefined);
    try {
      const s = await createDialogue({ theme: custom.trim() || theme, seconds, budget, rate }, settings.value, await knownKeys());
      go(`/tool/listening/${s.id}`);
    } catch (e) {
      setProblem(e instanceof ClaudeError || e instanceof Error ? e.message : String(e));
      setBusy(false);
    }
  };

  return (
    <>
      {due > 0 && (
        <section class="card row">
          <div class="grow">
            <div style={{ fontWeight: 700 }}>{due} listening card{due === 1 ? '' : 's'} to review</div>
          </div>
          <a class="btn sm" href="#/tool/listening/review">Review</a>
        </section>
      )}

      <section class="card stack">
        <div>
          <h2 style={{ margin: 0 }}>A new dialogue</h2>
          <p class="muted" style={{ marginBlock: '4px 0' }}>
            Two Tehranis talk about something everyday, at your level, with the words you're learning. Listen first with no text, answer 3
            questions, then drill it line by line.
          </p>
        </div>
        <label class="stack" style={{ gap: 6 }}>
          <span class="small muted">What about</span>
          <select value={theme} onChange={(e) => setTheme(e.currentTarget.value)}>
            {THEMES.map((t) => <option value={t.id}>{t.label}</option>)}
          </select>
        </label>
        <input type="text" placeholder="Or your own idea, e.g. arguing about who washes up" value={custom} onInput={(e) => setCustom(e.currentTarget.value)} />
        <div class="stack" style={{ gap: 6 }}>
          <span class="small muted">Length</span>
          <div class="seg" role="tablist" aria-label="Length">
            {LENGTHS.map((l) => <button role="tab" aria-selected={seconds === l} onClick={() => setSeconds(l)}>{mins(l)}</button>)}
          </div>
        </div>
        <div class="stack" style={{ gap: 6 }}>
          <span class="small muted">New words</span>
          <div class="seg" role="tablist" aria-label="New words">
            {BUDGETS.map((b) => <button role="tab" aria-selected={budget === b} onClick={() => setBudget(b)}>{b}</button>)}
          </div>
        </div>
        <div class="stack" style={{ gap: 6 }}>
          <span class="small muted">Speed</span>
          <div class="seg" role="tablist" aria-label="Speed">
            {SPEEDS.map((r) => <button role="tab" aria-selected={rate === r} onClick={() => setRate(r)}>{r}×</button>)}
          </div>
        </div>
        {problem && <div class="error-box">{problem}</div>}
        {!hasClaude ? (
          <div class="banner">Writing dialogues needs your Anthropic key. <a href="#/settings">Add it in Settings</a></div>
        ) : !hasAzure ? (
          <div class="banner">No Azure Speech key: your phone's own Persian voice reads the dialogue (more robotic), or you read it. For two natural Tehrani voices, <a href="#/settings/azureSpeech">add Azure Speech</a> (free tier).</div>
        ) : null}
        <button class="btn" disabled={busy || !hasClaude} onClick={make}>
          {busy ? 'Writing your dialogue…' : `Write it (about $${(estimateUsd('generate', 4000, 600 + seconds * 6)).toFixed(2)})`}
        </button>
        <AzureUsage />
      </section>

      <WatchList />

      {rendered > 0 && (
        <a class="card tool ready" href="#/tool/listening/pack">
          <div class="icon"><Icon name="listening" /></div>
          <div class="grow">
            <div class="name">Make me 20 minutes</div>
            <div class="small muted">Your dialogues back to back, for the commute. Plays with the screen locked.</div>
          </div>
          <span class="go"><Icon name="chevron" size={20} /></span>
        </a>
      )}

      {past.length > 0 && (
        <>
          <h3 class="section-title">Your dialogues</h3>
          <section class="card list">
            {past.slice(0, 30).map((s) => {
              const st = s.analysis as DialogueState;
              const status = st.stage === 'done' ? 'drilled' : st.comprehension !== undefined ? `${st.comprehension}% on questions` : 'not heard yet';
              return (
                <a class="tool ready" href={`#/tool/listening/${s.id}`}>
                  <div class="icon"><Icon name="listening" /></div>
                  <div class="grow">
                    <div class="name">{st.title}</div>
                    <div class="small muted">{st.theme} · {mins(st.seconds)} · {Math.round(st.coverage * 100)}% known · {status}</div>
                  </div>
                  <span class="go"><Icon name="chevron" size={20} /></span>
                </a>
              );
            })}
          </section>
        </>
      )}
    </>
  );
}

function DialogueView({ id, relisten }: { id: string; relisten: boolean }) {
  const [s, setS] = useState<SessionRow | null | undefined>(undefined);
  const [blob, setBlob] = useState<Blob | undefined>();
  useEffect(() => { db.sessions.get(id).then((r) => setS(r ?? null)); }, [id]);
  const st = s?.analysis as DialogueState | undefined;
  useEffect(() => { if (st?.audioPath) dialogueAudio(st).then(setBlob); }, [st?.audioPath]);
  const player = useSegmentPlayer(blob);
  useEffect(() => { if (st) player.setRate(st.rate); }, [player.ready]);
  if (s === undefined) return <p class="muted">Loading…</p>;
  if (s === null || !st) return <div class="card">This dialogue is gone. <a href="#/tool/listening">Make a new one</a></div>;
  if (relisten) return <Relisten s={s} player={player} />;
  if (st.stage === 'drill') return <Drill s={s} player={player} onChange={setS} />;
  return <Listen s={s} player={player} hasAudio={!!blob} onChange={setS} />;
}

type Player = ReturnType<typeof useSegmentPlayer>;

function Render({ s, onChange }: { s: SessionRow; onChange: (s: SessionRow) => void }) {
  const st = s.analysis as DialogueState;
  const [step, setStep] = useState<string | undefined>();
  const started = useRef(false);
  const hasAzure = !!settings.value.keys.azureSpeech?.key;
  const run = async () => {
    setStep('Recording the voices…');
    const next = await renderDialogue(s, settings.value, (n, of) => setStep(`Recording the voices… line ${n + 1} of ${of}`));
    setStep(undefined);
    onChange(next);
  };
  useEffect(() => { if (hasAzure && !st.error && !started.current) { started.current = true; run(); } }, []);
  const [reading, setReading] = useState(false);
  // Voices load late on Safari and Chrome, so count them again when the list changes.
  const [voices, setVoices] = useState(() => deviceVoices().length);
  useEffect(() => {
    if (typeof speechSynthesis === 'undefined') return;
    const on = () => setVoices(deviceVoices().length);
    speechSynthesis.addEventListener('voiceschanged', on);
    on();
    return () => speechSynthesis.removeEventListener('voiceschanged', on);
  }, []);
  const readAloud = async () => {
    setReading(true);
    for (const t of st.turns) await speakDevice(t.fa, { rate: st.rate, voiceIndex: t.s });
    setReading(false);
  };
  if (step) return <div class="banner" style={{ background: 'var(--accent-soft)', color: 'var(--ink)' }}>{step}</div>;
  if (hasAzure) {
    return (
      <>
        {st.error && <div class="error-box">{st.error}</div>}
        <button class="btn" onClick={run}>Try the voices again</button>
      </>
    );
  }
  return (
    <>
      {voices > 0
        ? <button class="btn" disabled={reading} onClick={readAloud}>{reading ? 'Reading…' : "Listen with this phone's voice"}</button>
        : (
          <div class="card stack" style={{ background: 'var(--soft)', boxShadow: 'none' }}>
            <div style={{ fontWeight: 700 }}>No Persian voice on this phone</div>
            <div class="small">Read the dialogue aloud yourself, both parts, then answer the questions. For today's real listening, play 10 minutes of this week's Majid lesson, <a href={watchUrl(episodeOn(londonDate())?.id ?? '0x1Xuqg4ASI')} target="_blank" rel="noopener">{episodeOn(londonDate())?.title ?? "Majid's Persian Learning"}</a>, or <a href="https://podcasts.apple.com/gb/podcast/id409050115" target="_blank" rel="noopener">Chai and Conversation</a> first.</div>
          </div>
        )}
      <div class="small muted">For two natural Tehrani voices here, <a href="#/settings/azureSpeech">add Azure Speech</a> (free tier).</div>
    </>
  );
}

function Listen({ s, player, hasAudio, onChange }: { s: SessionRow; player: Player; hasAudio: boolean; onChange: (s: SessionRow) => void }) {
  const st = s.analysis as DialogueState;
  const [showEn, setShowEn] = useState(false);
  const answered = st.answers.every((a) => a >= 0);
  const [drillBusy, setDrillBusy] = useState(false);
  return (
    <>
      <section class="card stack">
        <div>
          <h2 style={{ margin: 0 }}>{st.title}</h2>
          <div class="small muted">{st.theme} · <FaText>{st.speakers[0]}</FaText> and <FaText>{st.speakers[1]}</FaText> · {Math.round(st.coverage * 100)}% words you know</div>
        </div>
        {st.audioPath && hasAudio ? (
          <>
            <button class="btn ghost" disabled={!player.ready} onClick={() => (player.playing ? player.stop() : player.play(0))}>
              <Icon name="play" size={20} /> {player.playing ? 'Pause' : answered ? 'Play again' : 'Listen first, no text'}
            </button>
            <div class="seg" role="tablist" aria-label="Speed">
              {SPEEDS.map((r) => <button role="tab" aria-selected={player.rate === r} onClick={() => player.setRate(r)}>{r}×</button>)}
            </div>
          </>
        ) : <Render s={s} onChange={onChange} />}
        {st.coverage < COVERAGE_MIN && <div class="small muted">A bit harder than planned ({Math.round(st.coverage * 100)}% known): the new words are in the transcript.</div>}
      </section>

      <h3 class="section-title">Did you get it?</h3>
      <section class="card stack">
        {st.questions.map((q, qi) => {
          const a = st.answers[qi]!;
          return (
            <div class="stack" style={{ gap: 8 }}>
              <FaText as="div" style={{ fontWeight: 600, fontSize: '1.125rem' }}>{q.q}</FaText>
              {q.options.map((o, oi) => {
                const picked = a === oi;
                const cls = a >= 0 && (oi === q.answer ? ' right' : picked ? ' wrong' : '');
                return (
                  <button class={`btn ghost choice${cls || ''}`} aria-pressed={a >= 0 && (picked || oi === q.answer)} disabled={a >= 0}
                    onClick={async () => onChange(await answer(s, qi, oi))} dir="rtl" lang="fa">
                    <FaText>{o}</FaText>
                  </button>
                );
              })}
            </div>
          );
        })}
        {answered && (
          <>
            <div style={{ fontWeight: 700 }}>{st.comprehension}% on the first listen</div>
            {st.followable === undefined ? (
              <div class="stack" style={{ gap: 8 }}>
                <div class="small muted">Could you follow it at {player.rate || st.rate}×?</div>
                <div class="row" style={{ gap: 8 }}>
                  <button class="btn ghost sm grow" onClick={async () => onChange(await markFollowable({ ...s, analysis: { ...st, rate: player.rate || st.rate } }, true))}>Yes</button>
                  <button class="btn ghost sm grow" onClick={async () => onChange(await markFollowable(s, false))}>Not really</button>
                </div>
              </div>
            ) : <div class="small muted">{st.followable ? `Noted: ${st.rate}× is followable.` : 'Try it at 0.9× next time, then come back up.'}</div>}
          </>
        )}
      </section>

      {answered && (
        <>
          <h3 class="section-title">The words</h3>
          <section class="card stack">
            <label class="row small" style={{ gap: 8 }}>
              <input type="checkbox" checked={showEn} onChange={(e) => setShowEn(e.currentTarget.checked)} style={{ inlineSize: 'auto' }} /> English under each line
            </label>
            <div>
              {st.turns.map((t, i) => (
                <div class={`turn${t.s ? ' b' : ''}`}>
                  <div class="row" style={{ justifyContent: 'space-between' }}>
                    <FaText class="who">{st.speakers[t.s]}</FaText>
                    {player.ready && t.start !== undefined && (
                      <button class="icon-btn" aria-label={`Play line ${i + 1}`} onClick={() => player.play(t.start, t.end)}><Icon name="play" size={16} /></button>
                    )}
                  </div>
                  <FaText as="div" style={{ fontSize: '1.125rem' }}>{t.fa}</FaText>
                  {showEn && <div class="small muted">{t.en}</div>}
                </div>
              ))}
            </div>
            {st.targets.length > 0 && (
              <div class="stack" style={{ gap: 4 }}>
                <div class="small muted">New words</div>
                {st.targets.map((g) => (
                  <div><FaText style={{ fontWeight: 700 }}>{g.word}</FaText> <span class="muted">= {g.gloss}</span>{settings.value.showFinglish && <i class="small muted"> {g.tr}</i>}</div>
                ))}
              </div>
            )}
            {st.stage === 'done' ? (
              <DrillSummaryView st={st} />
            ) : (
              <button class="btn" disabled={!st.audioPath || drillBusy} onClick={async () => { setDrillBusy(true); onChange(await startDrill(s)); }}>
                Drill it line by line
              </button>
            )}
          </section>
        </>
      )}
    </>
  );
}

function DrillSummaryView({ st }: { st: DialogueState }) {
  const sum = st.summary;
  if (!sum) return null;
  const tags = MISS_TAGS.filter((t) => sum.tags[t.id]);
  return (
    <div class="stack" style={{ gap: 6 }}>
      <div style={{ fontWeight: 700 }}>{sum.wer !== undefined ? `Drilled: ${Math.round(sum.wer * 100)}% of words missed` : 'Drilled'}</div>
      {tags.length > 0 && <div class="row" style={{ gap: 6 }}>{tags.map((t) => <span class="pill planned">{t.label}: {sum.tags[t.id]}</span>)}</div>}
      {st.cardIds.length > 0 && <a class="btn ghost" href="#/tool/listening/review">Review {st.cardIds.length} new card{st.cardIds.length === 1 ? '' : 's'}</a>}
    </div>
  );
}

function Drill({ s, player, onChange }: { s: SessionRow; player: Player; onChange: (s: SessionRow) => void }) {
  const st = s.analysis as DialogueState;
  const [known, setKnown] = useState<Set<string>>(new Set());
  const [busy, setBusy] = useState(false);
  useEffect(() => { knownKeys().then(setKnown); }, []);
  const glosses = useMemo(() => new Map<string, Gloss>(st.targets.map((g) => [g.key, { gloss: g.gloss, tr: g.tr }])), [st.targets]);
  const segs = st.turns.filter((t) => t.start !== undefined).map((t) => ({ start: t.start!, end: t.end!, fa: t.fa, en: t.en, speaker: st.speakers[t.s] }));
  const ref = useRef(s);
  ref.current = s;
  const finish = async () => { setBusy(true); onChange(await finishDrill(ref.current)); };
  if (busy) return <p class="muted">Saving…</p>;
  return (
    <>
      <SegmentDrill tool="listening" segments={segs} player={player} known={known} glosses={glosses} results={st.results}
        onResult={async (r) => { const n = await saveResult(ref.current, r); ref.current = n; onChange(n); }} onDone={finish} />
      <button class="btn ghost" onClick={finish}>Stop here</button>
    </>
  );
}

function Relisten({ s, player }: { s: SessionRow; player: Player }) {
  const st = s.analysis as DialogueState;
  const [rated, setRated] = useState<number | undefined>();
  return (
    <section class="card stack">
      <h2 style={{ margin: 0 }}>Re-listen: {st.title}</h2>
      <p class="muted" style={{ margin: 0 }}>Full speed, no text.</p>
      <button class="btn ghost" disabled={!player.ready} onClick={() => { player.setRate(1); player.playing ? player.stop() : player.play(0); }}>
        <Icon name="play" size={20} /> {player.playing ? 'Pause' : 'Play'}
      </button>
      {rated === undefined ? (
        <>
          <div class="small muted">How clear was it? 1 = lost, 5 = every word</div>
          <div class="seg" role="radiogroup" aria-label="Clarity">
            {([1, 2, 3, 4, 5] as const).map((n) => (
              <button role="radio" aria-selected={false} onClick={async () => { await saveRelisten(s.id, n, 'listening'); setRated(n); player.stop(); }}>{n}</button>
            ))}
          </div>
        </>
      ) : (
        <>
          <div class="banner" style={{ background: 'var(--success-soft)', color: 'var(--success)' }}>Saved: {rated} of 5.</div>
          <a class="btn" href="#/today">Back to Today</a>
        </>
      )}
    </section>
  );
}

/** The passive pack: one file, one <audio>, so it keeps playing with the screen locked, with lock-screen controls. */
function Pack() {
  const [pack, setPack] = useState<{ url: string; titles: { title: string; start: number }[]; seconds: number } | null | undefined>();
  const audio = useRef<HTMLAudioElement>(null);
  useEffect(() => {
    let url = '';
    dialogueSessions().then(buildPack).then((p) => {
      if (!p) return setPack(null);
      url = URL.createObjectURL(p.blob);
      setPack({ url, titles: p.titles, seconds: (p.blob.size - 44) / 32000 });
    }).catch(() => setPack(null));
    return () => url && URL.revokeObjectURL(url);
  }, []);
  useEffect(() => {
    const a = audio.current;
    if (!pack || !a || !('mediaSession' in navigator)) return;
    const now = () => [...pack.titles].reverse().find((t) => t.start <= a.currentTime + 0.5) ?? pack.titles[0]!;
    const meta = () => { navigator.mediaSession.metadata = new MediaMetadata({ title: now().title, artist: 'Bolbol · Graded Listening', album: 'Listening pack' }); };
    const jump = (dir: 1 | -1) => {
      const i = pack.titles.indexOf(now());
      const t = pack.titles[Math.max(0, Math.min(pack.titles.length - 1, i + dir))]!;
      a.currentTime = t.start;
      meta();
    };
    meta();
    a.addEventListener('timeupdate', meta);
    navigator.mediaSession.setActionHandler('play', () => void a.play());
    navigator.mediaSession.setActionHandler('pause', () => a.pause());
    navigator.mediaSession.setActionHandler('nexttrack', () => jump(1));
    navigator.mediaSession.setActionHandler('previoustrack', () => jump(-1));
    navigator.mediaSession.setActionHandler('seekto', (d) => { if (d.seekTime !== undefined) a.currentTime = d.seekTime; });
    return () => a.removeEventListener('timeupdate', meta);
  }, [pack]);
  if (pack === undefined) return <p class="muted">Putting your pack together…</p>;
  if (pack === null) return <div class="card">Listen to a dialogue first: the pack is made from the ones you've heard. <a href="#/tool/listening">Back</a></div>;
  return (
    <section class="card stack">
      <h2 style={{ margin: 0 }}>Your listening pack</h2>
      <div class="small muted">{pack.titles.length} dialogue{pack.titles.length === 1 ? '' : 's'}, {pack.seconds < 60 ? 'under a minute' : `${Math.round(pack.seconds / 60)} minutes`}{pack.seconds < 18 * 60 ? '. Make a few more for a full 20.' : '.'}</div>
      <audio ref={audio} src={pack.url} controls preload="auto" style={{ inlineSize: '100%' }} />
      <div class="list">
        {pack.titles.map((t) => (
          <button class="btn ghost sm" style={{ inlineSize: '100%', justifyContent: 'flex-start', marginBlockEnd: 6 }}
            onClick={() => { if (audio.current) { audio.current.currentTime = t.start; void audio.current.play(); } }}>
            {Math.floor(t.start / 60)}:{String(Math.floor(t.start % 60)).padStart(2, '0')} · {t.title}
          </button>
        ))}
      </div>
    </section>
  );
}
