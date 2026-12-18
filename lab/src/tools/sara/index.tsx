import { useEffect, useRef, useState } from 'preact/hooks';
import { learnerFocus } from '../../core/plan/learner';
import { londonDate } from '../../core/db';
import { db, recordMetric, type SessionRow } from '../../core/db';
import { converse, ClaudeError } from '../../core/claude/client';
import { availableTranscribers, startRecording, type Recording, type Transcriber } from '../../core/speech';
import { canRecognise, listen, RecogniseError, type Listening } from '../../core/speech/browser-stt';
import { settings, updateSettings } from '../../ui/state';
import { go } from '../../ui/router';
import { FaText } from '../../ui/FaText';
import { Icon } from '../../ui/Icon';
import { KeyGate } from '../../ui/KeyGate';
import { CardReview } from '../../ui/CardReview';
import { Mixed } from '../../ui/Mixed';
import { todaysThree } from '../../core/srs/useit-today';
import { SARA_SYSTEM, STORY_PROMPT, openingTurn } from './prompts';
import {
  SCENARIOS, analyse, buildContext, buildMessages, bubbleText, capStatus, computeMetrics, createSara, deleteSara, display, englishWords,
  isStop, parseTargets, speakable, bestTarget, prepareMine, missedWords, saraSessions, saveState, saveStep, spokenText, stateOf, summarise,
  takeSentences, missionPlan, startMission, fixesToSay, type CapStatus, type MissionPlan, type Mode, type SaraState, type Turn,
} from './logic';
import { SpeechQueue, unlockAudio, voiceKind, type VoiceKind } from './voice';
import { goalsFor, RELATIONS, type Relation, type RunKind } from '../../core/plan/missions';
import { weekFor } from '../../core/plan/plan';
import './sara.css';

/** One <audio> element for the whole tool, unlocked on the first tap (iPhone autoplay rules). */
const AUDIO: HTMLAudioElement | undefined = typeof Audio !== 'undefined' ? new Audio() : undefined;
let unlocked = false;
function unlock() {
  if (AUDIO && !unlocked) { unlockAudio(AUDIO); unlocked = true; }
}

const MODE_LABEL: Record<Mode, { name: string; line: string }> = {
  chat: { name: 'Chat', line: 'Sara asks about your day and follows your lead.' },
  roleplay: { name: 'Role-play', line: 'Act out a real situation, with a goal to reach.' },
  story: { name: 'Story', line: STORY_PROMPT },
  blocked: { name: 'Persian only', line: 'Any English and Sara stops you with «فارسی بگو!» and two ways to say it.' },
  mission: { name: 'Mission', line: "This week's family mission." },
};
/** The modes you pick on Sara's home; missions start from their own card. */
const PICKABLE: Mode[] = ['chat', 'roleplay', 'story', 'blocked'];

/** Silence that ends a spoken turn, and the quiet that counts as "stuck" (spec: 1.2 s and 6 s). */
const END_SILENCE_MS = 1200;
const STUCK_MS = 6000;

export function Sara({ sub }: { sub?: string }) {
  // Fix ×3 needs no key: it reads the fixes already saved on this device.
  if (sub === 'fix') return <FixThree />;
  const run = sub?.startsWith('mission/') ? sub.slice(8) as RunKind : undefined;
  return (
    <KeyGate need={['anthropic']} why="Sara is Claude, chatting with you in Tehrani Persian.">
      {run && ['rehearse', 'hard', 'rerun'].includes(run) ? <MissionStart run={run} /> : sub === 'mission' ? <MissionCardView /> : sub ? <Chat id={sub} /> : <Home />}
    </KeyGate>
  );
}

/** Opens (or carries on) today's mission run and swaps itself for the chat, so Back skips it. */
function MissionStart({ run }: { run: RunKind }) {
  const [msg, setMsg] = useState<string>();
  useEffect(() => {
    unlock();
    startMission(run, settings.value).then((s) => {
      if (s) location.replace(`#/tool/sara/${s.id}`);
      else setMsg('The plan has finished, so there is no mission this week. Pick a role-play instead.');
    }, (e: unknown) => setMsg(e instanceof Error ? e.message : String(e)));
  }, [run]);
  if (!msg) return <p class="muted">Setting up the scene…</p>;
  return <section class="card stack"><p style={{ margin: 0 }}>{msg}</p><a class="btn" href="#/tool/sara">Open Sara</a></section>;
}

const RUN_LABEL: Record<RunKind, string> = { rehearse: 'Rehearsal', hard: 'Hard run', rerun: 'Rerun' };

/** This week's family mission: the goals, where it stands, and the three runs. */
function MissionCardView() {
  const [p, setP] = useState<MissionPlan | null>();
  useEffect(() => { missionPlan().then((x) => setP(x ?? null)); }, []);
  if (!p) return null;
  const { card, status } = p;
  const goals = goalsFor(card, status.part);
  const fam = settings.value.family ?? [];
  const who = (r: Relation) => (fam.some((f) => f.relation === r) ? RELATIONS[r].en.split(' (')[0] ?? null : null);
  return (
    <section class="card stack mission-card" aria-label="This week's mission">
      <div>
        <div class="overline">Mission · week {card.week}{status.banked ? ' · banked' : status.part ? ` · split, part ${status.part} of 2` : ''}</div>
        <div class="headline">{card.title}</div>
        <div class="small muted"><Mixed text={`Grammar: ${card.target}`} /></div>
      </div>
      <ol class="mission-goals small">{goals.map((g) => <li key={g}><Mixed text={g} /></li>)}</ol>
      <div class="small muted">
        Rehearse: <b>{card.rehearse.title}</b>{who(card.rehearse.relation) ? ` (your ${who(card.rehearse.relation)})` : ''}. Hard run: <b>{card.hard.title}</b>{who(card.hard.relation) ? ` (your ${who(card.hard.relation)})` : ''}, Persian only, with a surprise.
        {status.best && <> Best hard run: {status.best.met} of {status.best.of} goals.</>}
      </div>
      <div class="row" style={{ gap: 8 }}>
        <a class="btn sm" href="#/tool/sara/mission/rehearse">Rehearse</a>
        <a class="btn sm ghost" href="#/tool/sara/mission/hard">Hard run</a>
        {p.rerun && <a class="btn sm ghost" href="#/tool/sara/mission/rerun" title={p.rerun.why}>Rerun: {p.rerun.card.title}</a>}
      </div>
      {!fam.length && <p class="small faint" style={{ margin: 0 }}>Make the relatives yours: <a href="#/settings/family">add your Family Map</a> (relations only, no names).</p>}
    </section>
  );
}

/** Fix ×3: say each of your latest fixes out loud three times. No key, no network. */
function FixThree() {
  const [fixes, setFixes] = useState<{ wrong: string; right: string; why: string }[] | null>(null);
  const [said, setSaid] = useState<number[]>([]);
  useEffect(() => { fixesToSay(3).then((f) => { setFixes(f); setSaid(f.map(() => 0)); }); }, []);
  if (!fixes) return <p class="muted">Loading…</p>;
  const week = weekFor(londonDate())?.week;
  const list = fixes.length ? fixes : week ? [{ wrong: '', right: week.drill.spoken, why: `Nothing to fix yet, so say this week's pattern: ${week.drill.what}` }] : [];
  const all = list.length > 0 && list.every((_, i) => (said[i] ?? 0) >= 3);
  const tap = (i: number) => setSaid((x) => { const n = [...x]; n[i] = Math.min(3, (n[i] ?? 0) + 1); return n; });
  return (
    <section class="card stack">
      <h2>Fix ×3</h2>
      <p class="small muted" style={{ margin: 0 }}>Say each right version out loud three times, tapping once each time. Saying it is what moves it from knowing to speaking.</p>
      {list.map((f, i) => (
        <div key={i} class="fix-row stack" style={{ gap: 6 }}>
          {f.wrong && <FaText as="div" class="small"><del class="sara-wrong">{f.wrong}</del></FaText>}
          <FaText as="div" class="sara-say-fa">{f.right}</FaText>
          {f.why && <div class="small muted"><Mixed text={f.why} /></div>}
          <button class="btn sm ghost" onClick={() => tap(i)} disabled={(said[i] ?? 0) >= 3} aria-label={`Said it: ${said[i] ?? 0} of 3`}>
            {(said[i] ?? 0) >= 3 ? <><Icon name="check" size={16} /> Said 3 times</> : `I said it (${said[i] ?? 0}/3)`}
          </button>
        </div>
      ))}
      {!list.length && <p style={{ margin: 0 }}>No fixes yet. Do a rehearsal with Sara first, then come back.</p>}
      {all && <p class="banner" style={{ margin: 0 }}>Done. On to the hard run.</p>}
      <a class={`btn${all ? '' : ' ghost'}`} href="#/tool/sara/mission/hard">Hard run next</a>
    </section>
  );
}

function money(n: number) {
  return n < 0.995 && n > 0 ? `$${n.toFixed(2)}` : `$${n.toFixed(n >= 10 ? 0 : 2)}`;
}

function useCap(): CapStatus | undefined {
  const [cap, setCap] = useState<CapStatus>();
  useEffect(() => { capStatus(settings.value).then(setCap); }, [settings.value.saraCapUsd]);
  return cap;
}

/**
 * Set when the browser's recogniser can't work here (no Persian, mic blocked, no service), so Sara
 * stops trying it every turn and you type instead, for the rest of this visit.
 */
let browserCantHear = false;

/** How Sara hears you: your speech service if one is set up, else the browser, else typing. */
function hearing(): { kind: 'service'; t: Transcriber } | { kind: 'browser' } | { kind: 'none' } {
  const s = settings.value;
  const list = availableTranscribers(s);
  const t = list.find((x) => x.id === s.transcriber) ?? list[0];
  if (t) return { kind: 'service', t };
  if (canRecognise() && !browserCantHear) return { kind: 'browser' };
  return { kind: 'none' };
}

function CapLine({ cap }: { cap: CapStatus | undefined }) {
  if (!cap) return null;
  return (
    <p class={`small ${cap.level === 'stop' ? 'error-box' : cap.level === 'warn' ? 'banner' : 'muted'}`} style={{ margin: 0 }}>
      {money(cap.spent)} of your {money(cap.cap)} Sara cap used this month.
      {cap.level === 'stop' ? ' Sara is paused until the 26th. ' : cap.level === 'warn' ? ' Nearly there. ' : ' '}
      {cap.level !== 'ok' && <a href="#/settings/sara">Change the cap</a>}
    </p>
  );
}

function Home() {
  const [mode, setMode] = useState<Mode>('chat');
  const [scenario, setScenario] = useState(SCENARIOS[0]!.id);
  const [past, setPast] = useState<SessionRow[]>([]);
  const [busy, setBusy] = useState(false);
  const cap = useCap();
  useEffect(() => { saraSessions().then(setPast); }, []);
  const voice = voiceKind(settings.value);
  const ear = hearing();
  const start = async () => {
    unlock();
    setBusy(true);
    const s = await createSara(mode, mode === 'roleplay' ? scenario : undefined);
    go(`/tool/sara/${s.id}`);
  };
  const open = past.find((p) => p.status !== 'done' && Date.now() - p.updatedAt < 3 * 3600_000 && stateOf(p).turns.length > 1);

  return (
    <>
      <section class="card stack sara-intro">
        <FaText as="div" class="sara-hello">سلام! چطوری؟ بیا یه کم گپ بزنیم.</FaText>
        <p class="small muted" style={{ margin: 0 }}>Sara is a friend from Tehran. Talk back and forth; when you don't know how to say something, she gives you the Persian and has you say it.</p>
        <div class="seg" role="tablist" aria-label="Mode">
          {PICKABLE.map((m) => (
            <button key={m} role="tab" aria-selected={mode === m} onClick={() => setMode(m)}>{MODE_LABEL[m].name}</button>
          ))}
        </div>
        <p class="small muted" style={{ margin: 0 }}>{MODE_LABEL[mode].line}</p>
        {mode === 'roleplay' && (
          <div class="sara-scenes" role="radiogroup" aria-label="Scenario">
            {SCENARIOS.map((sc) => (
              <button key={sc.id} role="radio" aria-checked={scenario === sc.id} class="sara-scene" onClick={() => setScenario(sc.id)}>
                <FaText class="sara-scene-fa">{sc.fa}</FaText>
                <span class="small">{sc.title}</span>
              </button>
            ))}
          </div>
        )}
        {mode === 'roleplay' && <p class="small" style={{ margin: 0 }}><b>Your goal:</b> {SCENARIOS.find((s) => s.id === scenario)!.goal}</p>}
        <button class="btn" disabled={busy || cap?.level === 'stop'} onClick={start}>
          <Icon name="speak" size={20} /> {mode === 'roleplay' ? 'Start the role-play' : 'Start talking'}
        </button>
        {open && <a class="btn ghost" href={`#/tool/sara/${open.id}`}>Carry on your last chat</a>}
        <CapLine cap={cap} />
      </section>

      <section class="card stack">
        <h2>How Sara sounds and hears you</h2>
        <div class="small sara-how">
          <div><b>Her voice:</b> {voice === 'azure' ? "Dilara, Azure's Persian voice." : voice === 'bridge' ? 'Dilara, free through the bridge on your Mac.' : voice === 'device' ? "your device's Persian voice." : 'text only on this device.'}
            {voice === 'none' || voice === 'device' ? <> To hear her, run the bridge on your Mac (Settings, Speech) and open Bolbol on the Mac.</> : null}</div>
          <div><b>Hearing you:</b> {ear.kind === 'service' ? `${ear.t.label}.` : ear.kind === 'browser' ? "your browser's speech recognition (free)." : "this browser can't listen, so you'll type."}
            {ear.kind !== 'service' && <> Typing always works too.</>}</div>
          <div><b>Cost:</b> a 15-minute chat is roughly $0.15–0.30 of your API credit, including the review at the end. Typing costs the same as talking; the voice and hearing through the bridge are free.</div>
        </div>
      </section>

      {past.length > 0 && (
        <section class="card list">
          {past.slice(0, 8).map((p) => {
            const st = stateOf(p);
            const n = st.turns.filter((t) => t.who === 'me').length;
            return (
              <a key={p.id} class="tool" href={`#/tool/sara/${p.id}`} style={{ padding: '10px 0' }}>
                <div class="grow">
                  <div>{MODE_LABEL[st.mode].name}{st.scenarioId ? `: ${SCENARIOS.find((s) => s.id === st.scenarioId)?.title ?? ''}` : ''}</div>
                  <div class="small muted">
                    {new Date(p.startedAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' })} · {n} turn{n === 1 ? '' : 's'} · {Math.max(1, Math.round((p.durationSec ?? 0) / 60))} min · {money(st.costUsd)}
                    {p.status !== 'done' && ' · not finished'}
                  </div>
                </div>
                <Icon name="chevron" size={18} class="chev" />
              </a>
            );
          })}
        </section>
      )}
    </>
  );
}

type Listen = 'idle' | 'listening' | 'transcribing';

function Chat({ id }: { id: string }) {
  const [st, setSt] = useState<SaraState>();
  const ref = useRef<SaraState | undefined>(undefined);
  const [streaming, setStreaming] = useState<string | undefined>();
  const [err, setErr] = useState<{ msg: string; retry?: () => void }>();
  const [draft, setDraft] = useState('');
  const [mic, setMic] = useState<Listen>('idle');
  const [caption, setCaption] = useState('');
  const [handsFree, setHandsFree] = useState(true);
  const [speaking, setSpeaking] = useState(false);
  const [saving, setSaving] = useState(false);
  const [phrases, setPhrases] = useState<string[]>([]);
  const [ticks, setTicks] = useState<boolean[]>([]);
  const queue = useRef<SpeechQueue | undefined>(undefined);
  const stopMic = useRef<(() => void) | undefined>(undefined);
  const busy = useRef(false);
  const endRef = useRef<HTMLDivElement>(null);
  const handsFreeRef = useRef(handsFree);
  handsFreeRef.current = handsFree;
  const voice: VoiceKind = voiceKind(settings.value);
  const ear = hearing();

  const commit = async (next: SaraState) => {
    ref.current = next;
    setSt(next);
    await saveState(id, next);
  };

  useEffect(() => {
    let alive = true;
    (async () => {
      const row = await db.sessions.get(id);
      if (!row || !alive) return;
      const s = stateOf(row);
      ref.current = s;
      setSt(s);
      const t = await todaysThree().catch(() => undefined);
      const ph = t?.phrases.map((p) => p.fa) ?? [];
      setPhrases(ph);
      if (s.turns.length === 0) {
        const sc = SCENARIOS.find((x) => x.id === s.scenarioId);
        await commit({ ...s, turns: [{ who: 'app', text: openingTurn(s.mode, sc), at: Date.now() }] });
        void reply(performance.now(), ph);
      }
    })();
    const online = () => { if (ref.current?.turns.some((t) => t.pending)) void flushPending(); };
    addEventListener('online', online);
    return () => {
      alive = false;
      removeEventListener('online', online);
      queue.current?.stop();
      stopMic.current?.();
    };
  }, [id]);

  useEffect(() => { if (st && st.phase !== 'chat') { stopMic.current?.(); setMic('idle'); } }, [st?.phase]);
  // Claude's goal ticks start the checklist; the learner has the last word.
  useEffect(() => { if (st?.result?.goals) setTicks(st.result.goals.map((g) => g.met)); }, [st?.result]);
  useEffect(() => { endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [st?.turns.length, streaming, caption]);

  /** Ask Sara for her next turn, stream it into a bubble, and speak it sentence by sentence. */
  const reply = async (t0: number, ph = phrases) => {
    const s = ref.current;
    if (!s || busy.current) return;
    busy.current = true;
    setErr(undefined);
    const recap = s.phase === 'recap';
    const q = voice !== 'none' && !recap && AUDIO ? new SpeechQueue(AUDIO, settings.value, voice) : undefined;
    queue.current?.stop();
    queue.current = q;
    if (q) q.onError = (m) => setErr({ msg: `Sara's voice failed: ${m} Her text still shows.` });
    let consumed = 0;
    let firstText: number | undefined;
    const feed = (soFar: string, final: boolean) => {
      if (!q) return;
      const t = speakable(soFar, final);
      const { sentences, rest } = takeSentences(t.slice(consumed), final);
      consumed = t.length - rest.length;
      sentences.forEach((x) => q.add(x));
    };
    setStreaming('');
    try {
      const r = await converse({
        tool: 'sara', settings: settings.value, system: SARA_SYSTEM,
        context: buildContext(s, ph, await learnerFocus(settings.value, londonDate())), messages: buildMessages(s),
        onText: (_d, soFar) => {
          firstText ??= performance.now() - t0;
          setStreaming(display(soFar, s.redactions));
          feed(soFar, false);
        },
      });
      feed(r.text, true);
      const turn: Turn = { who: 'sara', text: display(r.text, s.redactions), at: Date.now(), ...(recap ? { recap: true } : { targets: parseTargets(display(r.text, s.redactions)) }) };
      if (firstText !== undefined) turn.firstTextMs = Math.round(firstText);
      const next: SaraState = { ...ref.current!, turns: [...ref.current!.turns, turn], costUsd: ref.current!.costUsd + r.costUsd, model: r.model };
      setStreaming(undefined);
      await commit(next);
      busy.current = false;
      if (recap) { void runAnalysis(); return; }
      if (q) {
        setSpeaking(true);
        await q.done();
        setSpeaking(false);
        if (q.firstAudioAt !== undefined) {
          const ms = Math.round(q.firstAudioAt - t0);
          const cur = ref.current!;
          await commit({ ...cur, turns: cur.turns.map((x) => (x === turn ? { ...x, firstAudioMs: ms } : x)) });
          void recordMetric('sara.firstAudioMs', ms, { tool: 'sara', sessionId: id, tags: { voice } });
        }
      }
      // Fold old turns into a note in the background, so long chats stay cheap.
      const before = ref.current!;
      summarise(before, settings.value).then((x) => {
        if (x === before) return;
        const cur = ref.current!;
        void commit({ ...cur, summary: x.summary, summarisedUpTo: x.summarisedUpTo, costUsd: cur.costUsd + (x.costUsd - before.costUsd) });
      }).catch(() => undefined);
      if (handsFreeRef.current && ear.kind !== 'none' && queue.current === q) void startListening(true);
    } catch (e) {
      busy.current = false;
      setStreaming(undefined);
      q?.stop();
      const msg = e instanceof ClaudeError || e instanceof Error ? e.message : String(e);
      setErr({ msg, retry: () => void reply(performance.now()) });
    }
  };

  const flushPending = async () => {
    const s = ref.current;
    if (!s || !navigator.onLine) return;
    await commit({ ...s, turns: s.turns.map((t) => (t.pending ? { ...t, pending: false } : t)) });
    void reply(performance.now());
  };

  /** Send a learner turn (typed or spoken). */
  const send = async (raw: string, via: 'voice' | 'typed', t0 = performance.now()) => {
    const text = raw.trim();
    const s = ref.current;
    if (!text || !s || busy.current) return;
    unlock();
    const cap = await capStatus(settings.value);
    if (cap.level === 'stop') {
      setDraft(text);
      setErr({ msg: `You've reached your ${money(cap.cap)} Sara cap for this month. Raise it in Settings, or keep going on the 26th.` });
      return;
    }
    setDraft('');
    const lastSara = [...s.turns].reverse().find((t) => t.who === 'sara');
    const { sent, redactions } = prepareMine(text, settings.value, s.redactions);
    const turn: Turn = { who: 'me', text, sent, at: Date.now(), via };
    const best = bestTarget(lastSara?.targets, text);
    if (best) turn.repeat = best;
    const stop = isStop(text);
    const offline = typeof navigator !== 'undefined' && !navigator.onLine;
    if (offline && via === 'typed' && !stop) turn.pending = true;
    await commit({ ...s, turns: [...s.turns, turn], redactions, phase: stop ? 'recap' : s.phase });
    if (turn.pending) { setErr({ msg: "You're offline. Your message is saved and goes to Sara when you're back online." }); return; }
    await reply(t0);
  };

  const help = async () => {
    const s = ref.current;
    if (!s || busy.current || s.phase !== 'chat') return;
    unlock();
    if (draft.trim()) return send(draft, 'typed');
    stopMic.current?.();
    await commit({ ...s, turns: [...s.turns, { who: 'app', at: Date.now(), note: 'You asked for help',
      text: "(app: I'm stuck: I don't know how to say what I want. Guess what I'm trying to say from the chat and help me say it with a بگو: line.)" }] });
    await reply(performance.now());
  };

  const stuck = async () => {
    const s = ref.current;
    if (!s || busy.current || s.phase !== 'chat') return;
    await commit({ ...s, turns: [...s.turns, { who: 'app', at: Date.now(), note: 'You went quiet, so Sara is helping',
      text: "(app: I've gone quiet for a while: I'm stuck. Offer me two short things I could say next, each on a بگو: line.)" }] });
    await reply(performance.now());
  };

  const finish = async () => {
    setHandsFree(false);
    handsFreeRef.current = false;
    stopMic.current?.();
    queue.current?.stop();
    await send('تموم', 'typed');
  };

  const runAnalysis = async () => {
    const s = ref.current;
    if (!s) return;
    try {
      await commit(await analyse(s, settings.value));
      await db.sessions.update(id, { status: 'analysed' });
    } catch (e) {
      setErr({ msg: `The review of your chat failed: ${e instanceof Error ? e.message : String(e)}`, retry: () => void runAnalysis() });
    }
  };

  /** Listen for one turn. With `auto` (hands-free), quiet for 6 s counts as stuck and Sara helps. */
  const startListening = async (auto = false) => {
    if ((mic !== 'idle' && !auto) || ref.current?.phase !== 'chat') return;
    stopMic.current?.();
    unlock();
    queue.current?.stop();
    setSpeaking(false);
    setErr(undefined);
    const h = hearing();
    if (h.kind === 'none') return;
    setMic('listening');
    setCaption('');
    if (h.kind === 'browser') {
      let heard = '';
      let lastChange = performance.now();
      let l: Listening;
      try {
        l = listen((t) => { heard = t; lastChange = performance.now(); setCaption(t); });
      } catch (e) {
        setMic('idle');
        setErr({ msg: e instanceof Error ? e.message : String(e) });
        return;
      }
      const started = performance.now();
      let t0 = 0;
      const why: { reason: 'done' | 'stuck' | 'cancel' } = { reason: 'done' };
      const tick = setInterval(() => {
        const now = performance.now();
        if (heard && now - lastChange > END_SILENCE_MS) { t0 = now; l.stop(); clearInterval(tick); }
        else if (!heard && auto && now - started > STUCK_MS) { why.reason = 'stuck'; l.cancel(); clearInterval(tick); }
      }, 100);
      stopMic.current = () => { why.reason = 'cancel'; clearInterval(tick); l.cancel(); setMic('idle'); setCaption(''); };
      const manual = () => { t0 = performance.now(); l.stop(); };
      stopNow.current = manual;
      try {
        const text = await l.done;
        clearInterval(tick);
        setMic('idle');
        setCaption('');
        stopMic.current = undefined;
        if (why.reason === 'stuck') return void stuck();
        if (why.reason === 'cancel' || !text) return;
        if (settings.value.saraAutoSend) await send(text, 'voice', t0 || performance.now());
        else setDraft(text);
      } catch (e) {
        clearInterval(tick);
        setMic('idle');
        setCaption('');
        if (e instanceof RecogniseError && e.kind !== 'other') {
          // It won't work on this device right now: stop asking every turn, and just type.
          browserCantHear = true;
          setErr({ msg: `${e.kind === 'denied' ? 'The microphone is blocked' : e.kind === 'network' ? "Your browser's listening isn't reachable" : "This browser can't hear Persian"}, so type your replies for now. Sara works just the same.` });
        } else {
          setErr({ msg: e instanceof Error ? e.message : String(e) });
        }
      }
      return;
    }
    // A speech service: record, stop after a pause, transcribe.
    let rec: Recording;
    try {
      rec = await startRecording();
    } catch {
      setMic('idle');
      setErr({ msg: 'Microphone access was blocked. Allow it in the browser, or type instead.' });
      return;
    }
    const started = performance.now();
    let spoke = false;
    let quietSince = performance.now();
    let t0 = 0;
    const done = new Promise<'done' | 'stuck' | 'cancel'>((resolve) => {
      const tick = setInterval(() => {
        const now = performance.now();
        if (rec.level() > 0.08) { spoke = true; quietSince = now; }
        if (spoke && now - quietSince > END_SILENCE_MS) { clearInterval(tick); t0 = now; resolve('done'); }
        else if (!spoke && auto && now - started > STUCK_MS) { clearInterval(tick); resolve('stuck'); }
        else if (now - started > 90_000) { clearInterval(tick); t0 = now; resolve('done'); }
      }, 100);
      stopMic.current = () => { clearInterval(tick); resolve('cancel'); };
      stopNow.current = () => { clearInterval(tick); t0 = performance.now(); resolve('done'); };
    });
    const how = await done;
    stopMic.current = undefined;
    if (how !== 'done') {
      rec.cancel();
      setMic('idle');
      if (how === 'stuck') void stuck();
      return;
    }
    const blob = await rec.stop();
    setMic('transcribing');
    try {
      const r = await h.t.transcribe(blob, { hint: lastSaraText(ref.current) });
      setMic('idle');
      if (!r.text.trim()) { setErr({ msg: "Didn't catch that. Try again, or type." }); return; }
      if (settings.value.saraAutoSend) await send(r.text, 'voice', t0);
      else setDraft(r.text);
    } catch (e) {
      setMic('idle');
      setErr({ msg: `Couldn't transcribe that: ${e instanceof Error ? e.message : String(e)} You can type it instead.` });
    }
  };
  const stopNow = useRef<(() => void) | undefined>(undefined);

  const editLast = async () => {
    const s = ref.current;
    if (!s || busy.current) return;
    const i = s.turns.map((t) => t.who).lastIndexOf('me');
    if (i < 0) return;
    queue.current?.stop();
    setDraft(s.turns[i]!.text);
    await commit({ ...s, turns: s.turns.slice(0, i) });
  };

  const replay = (text: string, rate: number) => {
    if (!AUDIO || voice === 'none') return;
    unlock();
    queue.current?.stop();
    const q = new SpeechQueue(AUDIO, settings.value, voice, rate);
    queue.current = q;
    q.onError = (m) => setErr({ msg: m });
    takeSentences(spokenText(text), true).sentences.forEach((x) => q.add(x));
  };

  if (!st) return <p class="muted">Loading…</p>;
  const sc = SCENARIOS.find((x) => x.id === st.scenarioId);
  const turns = st.turns;
  const lastMe = turns.map((t) => t.who).lastIndexOf('me');
  const lastSara = turns.map((t) => t.who).lastIndexOf('sara');
  const chatting = st.phase === 'chat';

  return (
    <div class="sara-chat">
      <div class="row sara-bar">
        <span class="pill" style={{ background: 'var(--accent-soft)', color: 'var(--accent)' }}>{st.mission ? `${RUN_LABEL[st.mission.run]}: ${st.mission.title}` : `${MODE_LABEL[st.mode].name}${sc ? `: ${sc.title}` : ''}`}</span>
        <span class="small faint grow">{money(st.costUsd)} so far</span>
        {ear.kind !== 'none' && chatting && (
          <button class="btn ghost sm" aria-pressed={handsFree} title="Listen again after Sara speaks" onClick={() => setHandsFree(!handsFree)}>
            {handsFree ? 'Hands-free on' : 'Hands-free off'}
          </button>
        )}
        <button class="btn ghost sm" aria-pressed={settings.value.showFinglish} onClick={() => updateSettings({ showFinglish: !settings.value.showFinglish })}>Finglish</button>
      </div>
      {sc && <p class="small muted sara-goal"><b>Your goal:</b> {sc.goal}</p>}
      {st.mission && chatting && (
        <details class="small muted sara-goal">
          <summary><b>{st.mission.goal}</b> {st.mission.twist ? 'Persian only; expect a surprise.' : 'Help allowed.'} Your goals</summary>
          <ol class="mission-goals">{st.mission.goals.map((g) => <li key={g}><Mixed text={g} /></li>)}</ol>
        </details>
      )}

      <div class="sara-thread" aria-live="polite">
        {turns.map((t, i) => {
          if (t.who === 'app') return t.note ? <div key={i} class="sara-note small faint">{t.note}</div> : null;
          if (t.who === 'me') return <MeBubble key={i} t={t} canEdit={i === lastMe && chatting && i < lastSara + 1 && !streaming && mic === 'idle'} onEdit={editLast} />;
          return <SaraBubble key={i} t={t} recap={!!t.recap} canPlay={voice !== 'none'} onPlay={replay} />;
        })}
        {streaming !== undefined && (
          <div class="sara-b sara-them">{streaming ? <FaText as="div">{bubbleText(streaming) || '…'}</FaText> : <span class="sara-dots" aria-label="Sara is typing"><i /><i /><i /></span>}</div>
        )}
        {mic !== 'idle' && (
          <div class="sara-b sara-me sara-live">
            {caption ? <FaText as="div">{caption}</FaText> : <span class="small muted">{mic === 'transcribing' ? 'Writing down what you said…' : 'Listening…'}</span>}
          </div>
        )}
        <div ref={endRef} />
      </div>

      {err && (
        <div class="error-box row" style={{ flexWrap: 'nowrap' }}>
          <span class="grow">{err.msg}</span>
          {err.retry && <button class="btn ghost sm" onClick={err.retry}>Retry</button>}
        </div>
      )}

      {chatting && (
        <div class="sara-compose">
          {ear.kind !== 'none' && (
            <div class="sara-mic-row">
              <button class="btn ghost sm" onClick={help} disabled={!!streaming} title="Sara gives you the Persian and has you say it">
                <Icon name="help" size={18} /> Help
              </button>
              <button
                class={`sara-mic${mic === 'listening' ? ' on' : ''}${speaking ? ' wait' : ''}`}
                aria-label={mic === 'listening' ? 'Done talking' : 'Talk'}
                disabled={streaming !== undefined || mic === 'transcribing'}
                onClick={() => (mic === 'listening' ? stopNow.current?.() : startListening())}
              >
                <Icon name={mic === 'listening' ? 'stop' : 'speak'} size={28} />
              </button>
              <button class="btn ghost sm" onClick={finish} disabled={!!streaming || turns.filter((t) => t.who === 'me').length === 0}>Finish</button>
            </div>
          )}
          <p class="small faint sara-hint">
            {mic === 'listening' ? 'Talk, then pause. Sara answers when you stop.' : speaking ? 'Sara is talking. Tap the mic to cut in.' : ear.kind !== 'none' ? 'Tap to talk. Stuck? Tap Help or say it in English.' : 'Stuck? Type it in English and Sara helps you say it.'}
          </p>
          <form class="sara-type" onSubmit={(e) => { e.preventDefault(); void send(draft, 'typed'); }}>
            <input type="text" dir="auto" lang="fa" value={draft} placeholder="یا اینجا بنویس…" aria-label="Type to Sara"
              onInput={(e) => setDraft(e.currentTarget.value)} onFocus={() => mic === 'listening' && stopMic.current?.()} />
            <button class="icon-btn" type="submit" aria-label="Send" disabled={!draft.trim() || streaming !== undefined}><Icon name="send" size={20} /></button>
          </form>
          {ear.kind === 'none' && (
            <div class="row">
              <button class="btn ghost sm" onClick={help} disabled={!!streaming}><Icon name="help" size={18} /> Help</button>
              <span class="grow" />
              <button class="btn ghost sm" onClick={finish} disabled={!!streaming || turns.filter((t) => t.who === 'me').length === 0}>Finish</button>
            </div>
          )}
          {englishWords(draft).length > 0 && st.mode === 'blocked' && <p class="small banner" style={{ margin: 0 }}>Persian only: Sara will stop you at the English.</p>}
        </div>
      )}

      {st.phase === 'recap' && !err && <p class="small muted" style={{ textAlign: 'center' }}>Reviewing your chat for fixes and cards…</p>}
      {st.phase === 'review' && st.result && (
        <section class="card stack">
          <h2>From this chat</h2>
          <p style={{ margin: 0 }}>{st.result.praise}</p>
          {st.result.errors.length > 0 && (
            <div class="stack" style={{ gap: 8 }}>
              {st.result.errors.slice(0, 6).map((e, i) => (
                <div key={i} class="small">
                  <FaText><del class="sara-wrong">{e.wrong}</del></FaText> → <FaText><b>{e.right}</b></FaText>
                  {e.selfCorrected && <span class="pill sara-fixed">you fixed it</span>}
                  <div class="muted">{e.explanation}</div>
                </div>
              ))}
            </div>
          )}
          {st.mission && <MissionTicks st={st} ticks={ticks} setTicks={setTicks} />}
          <h3 style={{ margin: '8px 0 0' }}>Cards to add</h3>
          <CardReview drafts={st.result.cards} saving={saving} onSave={async (acc) => {
            setSaving(true);
            await commit(await saveStep(id, ref.current!, acc, settings.value, st.mission ? ticks : undefined));
            setSaving(false);
          }} />
        </section>
      )}
      {st.phase === 'done' && <Done st={st} />}
    </div>
  );
}

/** Mission review: tick the goals you reached (Claude's guess is filled in), the structure count and the surprise. */
function MissionTicks({ st, ticks, setTicks }: { st: SaraState; ticks: boolean[]; setTicks: (t: boolean[]) => void }) {
  const m = st.mission!;
  const str = st.result?.structure;
  const met = ticks.filter(Boolean).length;
  return (
    <div class="stack mission-review" style={{ gap: 8 }}>
      <h3 style={{ margin: '8px 0 0' }}>Your goals: {met} of {m.goals.length}</h3>
      <p class="small muted" style={{ margin: 0 }}>Claude ticked what it heard. Change any you disagree with: you were there.</p>
      {m.goals.map((g, i) => (
        <label key={g} class="row small" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
          <input type="checkbox" checked={!!ticks[i]} onChange={(e) => { const n = [...ticks]; n[i] = e.currentTarget.checked; setTicks(n); }} />
          <span><Mixed text={g} />{st.result?.goals?.[i]?.evidence && <span class="faint"> · <Mixed text={st.result.goals[i]!.evidence} /></span>}</span>
        </label>
      ))}
      {str && <p class="small" style={{ margin: 0 }}><b>{m.target}:</b> {str.right} right, {str.wrong} wrong or avoided.</p>}
      {m.twist && <p class="small muted" style={{ margin: 0 }}><b>The surprise was:</b> {m.twist}</p>}
    </div>
  );
}

function lastSaraText(s: SaraState | undefined): string | undefined {
  return s ? [...s.turns].reverse().find((t) => t.who === 'sara')?.text.slice(0, 200) : undefined;
}

function MeBubble({ t, canEdit, onEdit }: { t: Turn; canEdit: boolean; onEdit: () => void }) {
  const r = t.repeat;
  return (
    <div class="sara-b sara-me">
      <FaText as="div">{t.text}</FaText>
      {r && (
        <div class={`small sara-rep ${r.score >= 0.85 ? 'ok' : 'try'}`}>
          {r.score >= 0.85 ? <><Icon name="check" size={16} /> Said it</> : <>Close. Missing: <FaText>{missedWords(r.target, t.text).join(' ')}</FaText></>}
        </div>
      )}
      {t.pending && <div class="small faint">Waiting for the network…</div>}
      {canEdit && <button class="sara-link small" onClick={onEdit}>{t.via === 'voice' ? 'Heard wrong? Fix it' : 'Edit'}</button>}
    </div>
  );
}

function SaraBubble({ t, recap, canPlay, onPlay }: { t: Turn; recap: boolean; canPlay: boolean; onPlay: (text: string, rate: number) => void }) {
  const body = bubbleText(t.text);
  return (
    <>
      {body && (
        <div class={`sara-b sara-them${recap ? ' sara-recap' : ''}`}>
          {recap ? (
            <ul class="sara-recap-list" dir="ltr">
              {body.split('\n').map((l) => l.replace(/^\s*[-–•]\s*/, '').trim()).filter(Boolean).map((l, i) => <li key={i}><Mixed text={l} /></li>)}
            </ul>
          ) : <FaText as="div">{body}</FaText>}
          {canPlay && !recap && (
            <div class="sara-tools">
              <button class="sara-link small" onClick={() => onPlay(t.text, 1)} aria-label="Play again"><Icon name="replay" size={16} /> Again</button>
              <button class="sara-link small" onClick={() => onPlay(t.text, 0.8)} aria-label="Play slowly">Slower</button>
            </div>
          )}
        </div>
      )}
      {t.targets?.map((x, i) => (
        <div key={i} class="sara-say">
          <div class="overline">Say this</div>
          <FaText as="div" class="sara-say-fa">{x.fa}</FaText>
          {settings.value.showFinglish && x.tr && <div class="small faint">{x.tr}</div>}
          {x.en && <div class="small muted">{x.en}</div>}
          {canPlay && <button class="sara-link small" onClick={() => onPlay(x.fa, 0.8)}><Icon name="replay" size={16} /> Hear it slowly</button>}
        </div>
      ))}
    </>
  );
}

function MissionVerdict({ st }: { st: SaraState }) {
  const r = st.missionResult!;
  const c = r.check;
  const met = r.goalsMet.filter(Boolean).length;
  if (r.run === 'rehearse') return <p class="banner" style={{ margin: 0 }}>Rehearsal done: {met} of {r.goalsMet.length} goals. Next, say your fixes three times, then the hard run.</p>;
  if (c?.banks) return <p class="banner" style={{ margin: 0 }}><b>Banked.</b> {met} of {r.goalsMet.length} goals, the grammar right, little English. It comes back in 1, 3 and 8 weeks with a new surprise.</p>;
  const miss = [!c?.goals && 'more goals', !c?.structure && `the grammar right on 3+ uses (${r.right} of ${r.right + r.wrong})`, !c?.english && 'less English'].filter(Boolean);
  return <p class="banner" style={{ margin: 0 }}>{met} of {r.goalsMet.length} goals. Not banked yet: it needs {miss.join(', ')}. Go again tomorrow; after two misses it splits into two smaller missions.</p>;
}

function Done({ st }: { st: SaraState }) {
  const m = computeMetrics(st);
  const remove = async () => {
    const id = location.hash.split('/').pop()!;
    await deleteSara(id);
    go('/tool/sara');
  };
  return (
    <section class="card stack">
      <h2>Nice chat</h2>
      <div class="stats">
        <div class="stat"><span class="small muted">Minutes talking</span><b class="sara-num">{Math.max(1, Math.round(m.minutes))}</b></div>
        <div class="stat"><span class="small muted">Your turns</span><b class="sara-num">{m.turns}</b></div>
        <div class="stat"><span class="small muted">Self-corrected</span><b class="sara-num">{m.selfCorrectRate === undefined ? '–' : `${Math.round(m.selfCorrectRate * 100)}%`}</b>
          {m.selfCorrectRate === undefined && <span class="small faint">Shows when Sara prompts a fix</span>}</div>
        <div class="stat"><span class="small muted">Reply time</span><b class="sara-num">{m.latencyP50 ? `${(m.latencyP50 / 1000).toFixed(1)}s` : m.textP50 ? `${(m.textP50 / 1000).toFixed(1)}s` : '–'}</b>
          <span class="small faint">{m.latencyP50 ? 'to her voice, median' : 'to her first words, median'}</span></div>
      </div>
      {st.missionResult && <MissionVerdict st={st} />}
      <p class="small muted" style={{ margin: 0 }}>This chat cost {money(st.costUsd)}.</p>
      <div class="row">
        <a class="btn" href="#/tool/sara">Talk again</a>
        <button class="btn ghost sm" onClick={remove}>Delete this chat</button>
      </div>
    </section>
  );
}
