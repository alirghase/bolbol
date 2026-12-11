import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useRef, useState } from 'preact/hooks';
import { focusFor } from '../../core/plan/focus';
import { londonDate } from '../../core/db';
import { db, recordMetric } from '../../core/db';
import { converse, ClaudeError } from '../../core/claude/client';
import { availableTranscribers, startRecording } from '../../core/speech';
import { canRecognise, listen } from '../../core/speech/browser-stt';
import { settings, updateSettings } from '../../ui/state';
import { go } from '../../ui/router';
import { FaText } from '../../ui/FaText';
import { Icon } from '../../ui/Icon';
import { KeyGate } from '../../ui/KeyGate';
import { CardReview } from '../../ui/CardReview';
import { Mixed } from '../../ui/Mixed';
import { todaysThree } from '../../core/srs/useit-today';
import { SARA_SYSTEM, STORY_PROMPT, openingTurn } from './prompts';
import { SCENARIOS, analyse, buildContext, buildMessages, bubbleText, capStatus, computeMetrics, createSara, deleteSara, display, englishWords, isStop, parseTargets, speakable, bestTarget, prepareMine, missedWords, saraSessions, saveState, saveStep, spokenText, stateOf, summarise, takeSentences, } from './logic';
import { SpeechQueue, unlockAudio, voiceKind } from './voice';
import './sara.css';
/** One <audio> element for the whole tool, unlocked on the first tap (iPhone autoplay rules). */
const AUDIO = typeof Audio !== 'undefined' ? new Audio() : undefined;
let unlocked = false;
function unlock() {
    if (AUDIO && !unlocked) {
        unlockAudio(AUDIO);
        unlocked = true;
    }
}
const MODE_LABEL = {
    chat: { name: 'Chat', line: 'Sara asks about your day and follows your lead.' },
    roleplay: { name: 'Role-play', line: 'Act out a real situation, with a goal to reach.' },
    story: { name: 'Story', line: STORY_PROMPT },
    blocked: { name: 'Persian only', line: 'Any English and Sara stops you with «فارسی بگو!» and two ways to say it.' },
};
/** Silence that ends a spoken turn, and the quiet that counts as "stuck" (spec: 1.2 s and 6 s). */
const END_SILENCE_MS = 1200;
const STUCK_MS = 6000;
export function Sara({ sub }) {
    return (_jsx(KeyGate, { need: ['anthropic'], why: "Sara is Claude, chatting with you in Tehrani Persian.", children: sub ? _jsx(Chat, { id: sub }) : _jsx(Home, {}) }));
}
function money(n) {
    return n < 0.995 && n > 0 ? `$${n.toFixed(2)}` : `$${n.toFixed(n >= 10 ? 0 : 2)}`;
}
function useCap() {
    const [cap, setCap] = useState();
    useEffect(() => { capStatus(settings.value).then(setCap); }, [settings.value.saraCapUsd]);
    return cap;
}
/** How Sara hears you: your speech service if one is set up, else the browser, else typing. */
function hearing() {
    const s = settings.value;
    const list = availableTranscribers(s);
    const t = list.find((x) => x.id === s.transcriber) ?? list[0];
    if (t)
        return { kind: 'service', t };
    if (canRecognise())
        return { kind: 'browser' };
    return { kind: 'none' };
}
function CapLine({ cap }) {
    if (!cap)
        return null;
    return (_jsxs("p", { class: `small ${cap.level === 'stop' ? 'error-box' : cap.level === 'warn' ? 'banner' : 'muted'}`, style: { margin: 0 }, children: [money(cap.spent), " of your ", money(cap.cap), " Sara cap used this month.", cap.level === 'stop' ? ' Sara is paused until the 26th. ' : cap.level === 'warn' ? ' Nearly there. ' : ' ', cap.level !== 'ok' && _jsx("a", { href: "#/settings/sara", children: "Change the cap" })] }));
}
function Home() {
    const [mode, setMode] = useState('chat');
    const [scenario, setScenario] = useState(SCENARIOS[0].id);
    const [past, setPast] = useState([]);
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
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack sara-intro", children: [_jsx(FaText, { as: "div", class: "sara-hello", children: "\u0633\u0644\u0627\u0645! \u0686\u0637\u0648\u0631\u06CC\u061F \u0628\u06CC\u0627 \u06CC\u0647 \u06A9\u0645 \u06AF\u067E \u0628\u0632\u0646\u06CC\u0645." }), _jsx("p", { class: "small muted", style: { margin: 0 }, children: "Sara is a friend from Tehran. Talk back and forth; when you don't know how to say something, she gives you the Persian and has you say it." }), _jsx("div", { class: "seg", role: "tablist", "aria-label": "Mode", children: Object.keys(MODE_LABEL).map((m) => (_jsx("button", { role: "tab", "aria-selected": mode === m, onClick: () => setMode(m), children: MODE_LABEL[m].name }, m))) }), _jsx("p", { class: "small muted", style: { margin: 0 }, children: MODE_LABEL[mode].line }), mode === 'roleplay' && (_jsx("div", { class: "sara-scenes", role: "radiogroup", "aria-label": "Scenario", children: SCENARIOS.map((sc) => (_jsxs("button", { role: "radio", "aria-checked": scenario === sc.id, class: "sara-scene", onClick: () => setScenario(sc.id), children: [_jsx(FaText, { class: "sara-scene-fa", children: sc.fa }), _jsx("span", { class: "small", children: sc.title })] }, sc.id))) })), mode === 'roleplay' && _jsxs("p", { class: "small", style: { margin: 0 }, children: [_jsx("b", { children: "Your goal:" }), " ", SCENARIOS.find((s) => s.id === scenario).goal] }), _jsxs("button", { class: "btn", disabled: busy || cap?.level === 'stop', onClick: start, children: [_jsx(Icon, { name: "speak", size: 20 }), " ", mode === 'roleplay' ? 'Start the role-play' : 'Start talking'] }), open && _jsx("a", { class: "btn ghost", href: `#/tool/sara/${open.id}`, children: "Carry on your last chat" }), _jsx(CapLine, { cap: cap })] }), _jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "How Sara sounds and hears you" }), _jsxs("div", { class: "small sara-how", children: [_jsxs("div", { children: [_jsx("b", { children: "Her voice:" }), " ", voice === 'azure' ? "Dilara, Azure's Persian voice." : voice === 'device' ? "your device's Persian voice." : 'text only on this device.', voice !== 'azure' && _jsxs(_Fragment, { children: [" For a natural Tehrani voice, ", _jsx("a", { href: "#/settings/azureSpeech", children: "add Azure Speech" }), " (free for about 5 hours a month)."] })] }), _jsxs("div", { children: [_jsx("b", { children: "Hearing you:" }), " ", ear.kind === 'service' ? `${ear.t.label}.` : ear.kind === 'browser' ? "your browser's speech recognition (free)." : "this browser can't listen, so you'll type.", ear.kind !== 'service' && _jsx(_Fragment, { children: " Typing always works too." })] }), _jsxs("div", { children: [_jsx("b", { children: "Cost:" }), " a 15-minute chat is roughly $0.15\u20130.30 of your API credit, including the review at the end. Typing costs the same as talking; only the voice is extra, and that's on Azure's free tier."] })] })] }), past.length > 0 && (_jsx("section", { class: "card list", children: past.slice(0, 8).map((p) => {
                    const st = stateOf(p);
                    const n = st.turns.filter((t) => t.who === 'me').length;
                    return (_jsxs("a", { class: "tool", href: `#/tool/sara/${p.id}`, style: { padding: '10px 0' }, children: [_jsxs("div", { class: "grow", children: [_jsxs("div", { children: [MODE_LABEL[st.mode].name, st.scenarioId ? `: ${SCENARIOS.find((s) => s.id === st.scenarioId)?.title ?? ''}` : ''] }), _jsxs("div", { class: "small muted", children: [new Date(p.startedAt).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' }), " \u00B7 ", n, " turn", n === 1 ? '' : 's', " \u00B7 ", Math.max(1, Math.round((p.durationSec ?? 0) / 60)), " min \u00B7 ", money(st.costUsd), p.status !== 'done' && ' · not finished'] })] }), _jsx(Icon, { name: "chevron", size: 18, class: "chev" })] }, p.id));
                }) }))] }));
}
function Chat({ id }) {
    const [st, setSt] = useState();
    const ref = useRef(undefined);
    const [streaming, setStreaming] = useState();
    const [err, setErr] = useState();
    const [draft, setDraft] = useState('');
    const [mic, setMic] = useState('idle');
    const [caption, setCaption] = useState('');
    const [handsFree, setHandsFree] = useState(true);
    const [speaking, setSpeaking] = useState(false);
    const [saving, setSaving] = useState(false);
    const [phrases, setPhrases] = useState([]);
    const queue = useRef(undefined);
    const stopMic = useRef(undefined);
    const busy = useRef(false);
    const endRef = useRef(null);
    const handsFreeRef = useRef(handsFree);
    handsFreeRef.current = handsFree;
    const voice = voiceKind(settings.value);
    const ear = hearing();
    const commit = async (next) => {
        ref.current = next;
        setSt(next);
        await saveState(id, next);
    };
    useEffect(() => {
        let alive = true;
        (async () => {
            const row = await db.sessions.get(id);
            if (!row || !alive)
                return;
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
        const online = () => { if (ref.current?.turns.some((t) => t.pending))
            void flushPending(); };
        addEventListener('online', online);
        return () => {
            alive = false;
            removeEventListener('online', online);
            queue.current?.stop();
            stopMic.current?.();
        };
    }, [id]);
    useEffect(() => { if (st && st.phase !== 'chat') {
        stopMic.current?.();
        setMic('idle');
    } }, [st?.phase]);
    useEffect(() => { endRef.current?.scrollIntoView({ block: 'end', behavior: 'smooth' }); }, [st?.turns.length, streaming, caption]);
    /** Ask Sara for her next turn, stream it into a bubble, and speak it sentence by sentence. */
    const reply = async (t0, ph = phrases) => {
        const s = ref.current;
        if (!s || busy.current)
            return;
        busy.current = true;
        setErr(undefined);
        const recap = s.phase === 'recap';
        const q = voice !== 'none' && !recap && AUDIO ? new SpeechQueue(AUDIO, settings.value, voice) : undefined;
        queue.current?.stop();
        queue.current = q;
        if (q)
            q.onError = (m) => setErr({ msg: `Sara's voice failed: ${m} Her text still shows.` });
        let consumed = 0;
        let firstText;
        const feed = (soFar, final) => {
            if (!q)
                return;
            const t = speakable(soFar, final);
            const { sentences, rest } = takeSentences(t.slice(consumed), final);
            consumed = t.length - rest.length;
            sentences.forEach((x) => q.add(x));
        };
        setStreaming('');
        try {
            const r = await converse({
                tool: 'sara', settings: settings.value, system: SARA_SYSTEM,
                context: buildContext(s, ph, focusFor(londonDate(), settings.value.weeklyFocus)), messages: buildMessages(s),
                onText: (_d, soFar) => {
                    firstText ??= performance.now() - t0;
                    setStreaming(display(soFar, s.redactions));
                    feed(soFar, false);
                },
            });
            feed(r.text, true);
            const turn = { who: 'sara', text: display(r.text, s.redactions), at: Date.now(), ...(recap ? { recap: true } : { targets: parseTargets(display(r.text, s.redactions)) }) };
            if (firstText !== undefined)
                turn.firstTextMs = Math.round(firstText);
            const next = { ...ref.current, turns: [...ref.current.turns, turn], costUsd: ref.current.costUsd + r.costUsd, model: r.model };
            setStreaming(undefined);
            await commit(next);
            busy.current = false;
            if (recap) {
                void runAnalysis();
                return;
            }
            if (q) {
                setSpeaking(true);
                await q.done();
                setSpeaking(false);
                if (q.firstAudioAt !== undefined) {
                    const ms = Math.round(q.firstAudioAt - t0);
                    const cur = ref.current;
                    await commit({ ...cur, turns: cur.turns.map((x) => (x === turn ? { ...x, firstAudioMs: ms } : x)) });
                    void recordMetric('sara.firstAudioMs', ms, { tool: 'sara', sessionId: id, tags: { voice } });
                }
            }
            // Fold old turns into a note in the background, so long chats stay cheap.
            const before = ref.current;
            summarise(before, settings.value).then((x) => {
                if (x === before)
                    return;
                const cur = ref.current;
                void commit({ ...cur, summary: x.summary, summarisedUpTo: x.summarisedUpTo, costUsd: cur.costUsd + (x.costUsd - before.costUsd) });
            }).catch(() => undefined);
            if (handsFreeRef.current && ear.kind !== 'none' && queue.current === q)
                void startListening(true);
        }
        catch (e) {
            busy.current = false;
            setStreaming(undefined);
            q?.stop();
            const msg = e instanceof ClaudeError || e instanceof Error ? e.message : String(e);
            setErr({ msg, retry: () => void reply(performance.now()) });
        }
    };
    const flushPending = async () => {
        const s = ref.current;
        if (!s || !navigator.onLine)
            return;
        await commit({ ...s, turns: s.turns.map((t) => (t.pending ? { ...t, pending: false } : t)) });
        void reply(performance.now());
    };
    /** Send a learner turn (typed or spoken). */
    const send = async (raw, via, t0 = performance.now()) => {
        const text = raw.trim();
        const s = ref.current;
        if (!text || !s || busy.current)
            return;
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
        const turn = { who: 'me', text, sent, at: Date.now(), via };
        const best = bestTarget(lastSara?.targets, text);
        if (best)
            turn.repeat = best;
        const stop = isStop(text);
        const offline = typeof navigator !== 'undefined' && !navigator.onLine;
        if (offline && via === 'typed' && !stop)
            turn.pending = true;
        await commit({ ...s, turns: [...s.turns, turn], redactions, phase: stop ? 'recap' : s.phase });
        if (turn.pending) {
            setErr({ msg: "You're offline. Your message is saved and goes to Sara when you're back online." });
            return;
        }
        await reply(t0);
    };
    const help = async () => {
        const s = ref.current;
        if (!s || busy.current || s.phase !== 'chat')
            return;
        unlock();
        if (draft.trim())
            return send(draft, 'typed');
        stopMic.current?.();
        await commit({ ...s, turns: [...s.turns, { who: 'app', at: Date.now(), note: 'You asked for help',
                    text: "(app: I'm stuck: I don't know how to say what I want. Guess what I'm trying to say from the chat and help me say it with a بگو: line.)" }] });
        await reply(performance.now());
    };
    const stuck = async () => {
        const s = ref.current;
        if (!s || busy.current || s.phase !== 'chat')
            return;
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
        if (!s)
            return;
        try {
            await commit(await analyse(s, settings.value));
            await db.sessions.update(id, { status: 'analysed' });
        }
        catch (e) {
            setErr({ msg: `The review of your chat failed: ${e instanceof Error ? e.message : String(e)}`, retry: () => void runAnalysis() });
        }
    };
    /** Listen for one turn. With `auto` (hands-free), quiet for 6 s counts as stuck and Sara helps. */
    const startListening = async (auto = false) => {
        if ((mic !== 'idle' && !auto) || ref.current?.phase !== 'chat')
            return;
        stopMic.current?.();
        unlock();
        queue.current?.stop();
        setSpeaking(false);
        setErr(undefined);
        const h = hearing();
        if (h.kind === 'none')
            return;
        setMic('listening');
        setCaption('');
        if (h.kind === 'browser') {
            let heard = '';
            let lastChange = performance.now();
            let l;
            try {
                l = listen((t) => { heard = t; lastChange = performance.now(); setCaption(t); });
            }
            catch (e) {
                setMic('idle');
                setErr({ msg: e instanceof Error ? e.message : String(e) });
                return;
            }
            const started = performance.now();
            let t0 = 0;
            const why = { reason: 'done' };
            const tick = setInterval(() => {
                const now = performance.now();
                if (heard && now - lastChange > END_SILENCE_MS) {
                    t0 = now;
                    l.stop();
                    clearInterval(tick);
                }
                else if (!heard && auto && now - started > STUCK_MS) {
                    why.reason = 'stuck';
                    l.cancel();
                    clearInterval(tick);
                }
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
                if (why.reason === 'stuck')
                    return void stuck();
                if (why.reason === 'cancel' || !text)
                    return;
                if (settings.value.saraAutoSend)
                    await send(text, 'voice', t0 || performance.now());
                else
                    setDraft(text);
            }
            catch (e) {
                clearInterval(tick);
                setMic('idle');
                setCaption('');
                setErr({ msg: e instanceof Error ? e.message : String(e) });
            }
            return;
        }
        // A speech service: record, stop after a pause, transcribe.
        let rec;
        try {
            rec = await startRecording();
        }
        catch {
            setMic('idle');
            setErr({ msg: 'Microphone access was blocked. Allow it in the browser, or type instead.' });
            return;
        }
        const started = performance.now();
        let spoke = false;
        let quietSince = performance.now();
        let t0 = 0;
        const done = new Promise((resolve) => {
            const tick = setInterval(() => {
                const now = performance.now();
                if (rec.level() > 0.08) {
                    spoke = true;
                    quietSince = now;
                }
                if (spoke && now - quietSince > END_SILENCE_MS) {
                    clearInterval(tick);
                    t0 = now;
                    resolve('done');
                }
                else if (!spoke && auto && now - started > STUCK_MS) {
                    clearInterval(tick);
                    resolve('stuck');
                }
                else if (now - started > 90_000) {
                    clearInterval(tick);
                    t0 = now;
                    resolve('done');
                }
            }, 100);
            stopMic.current = () => { clearInterval(tick); resolve('cancel'); };
            stopNow.current = () => { clearInterval(tick); t0 = performance.now(); resolve('done'); };
        });
        const how = await done;
        stopMic.current = undefined;
        if (how !== 'done') {
            rec.cancel();
            setMic('idle');
            if (how === 'stuck')
                void stuck();
            return;
        }
        const blob = await rec.stop();
        setMic('transcribing');
        try {
            const r = await h.t.transcribe(blob, { hint: lastSaraText(ref.current) });
            setMic('idle');
            if (!r.text.trim()) {
                setErr({ msg: "Didn't catch that. Try again, or type." });
                return;
            }
            if (settings.value.saraAutoSend)
                await send(r.text, 'voice', t0);
            else
                setDraft(r.text);
        }
        catch (e) {
            setMic('idle');
            setErr({ msg: `Couldn't transcribe that: ${e instanceof Error ? e.message : String(e)} You can type it instead.` });
        }
    };
    const stopNow = useRef(undefined);
    const editLast = async () => {
        const s = ref.current;
        if (!s || busy.current)
            return;
        const i = s.turns.map((t) => t.who).lastIndexOf('me');
        if (i < 0)
            return;
        queue.current?.stop();
        setDraft(s.turns[i].text);
        await commit({ ...s, turns: s.turns.slice(0, i) });
    };
    const replay = (text, rate) => {
        if (!AUDIO || voice === 'none')
            return;
        unlock();
        queue.current?.stop();
        const q = new SpeechQueue(AUDIO, settings.value, voice, rate);
        queue.current = q;
        q.onError = (m) => setErr({ msg: m });
        takeSentences(spokenText(text), true).sentences.forEach((x) => q.add(x));
    };
    if (!st)
        return _jsx("p", { class: "muted", children: "Loading\u2026" });
    const sc = SCENARIOS.find((x) => x.id === st.scenarioId);
    const turns = st.turns;
    const lastMe = turns.map((t) => t.who).lastIndexOf('me');
    const lastSara = turns.map((t) => t.who).lastIndexOf('sara');
    const chatting = st.phase === 'chat';
    return (_jsxs("div", { class: "sara-chat", children: [_jsxs("div", { class: "row sara-bar", children: [_jsxs("span", { class: "pill", style: { background: 'var(--accent-soft)', color: 'var(--accent)' }, children: [MODE_LABEL[st.mode].name, sc ? `: ${sc.title}` : ''] }), _jsxs("span", { class: "small faint grow", children: [money(st.costUsd), " so far"] }), ear.kind !== 'none' && chatting && (_jsx("button", { class: "btn ghost sm", "aria-pressed": handsFree, title: "Listen again after Sara speaks", onClick: () => setHandsFree(!handsFree), children: handsFree ? 'Hands-free on' : 'Hands-free off' })), _jsx("button", { class: "btn ghost sm", "aria-pressed": settings.value.showFinglish, onClick: () => updateSettings({ showFinglish: !settings.value.showFinglish }), children: "Finglish" })] }), sc && _jsxs("p", { class: "small muted sara-goal", children: [_jsx("b", { children: "Your goal:" }), " ", sc.goal] }), _jsxs("div", { class: "sara-thread", "aria-live": "polite", children: [turns.map((t, i) => {
                        if (t.who === 'app')
                            return t.note ? _jsx("div", { class: "sara-note small faint", children: t.note }, i) : null;
                        if (t.who === 'me')
                            return _jsx(MeBubble, { t: t, canEdit: i === lastMe && chatting && i < lastSara + 1 && !streaming && mic === 'idle', onEdit: editLast }, i);
                        return _jsx(SaraBubble, { t: t, recap: !!t.recap, canPlay: voice !== 'none', onPlay: replay }, i);
                    }), streaming !== undefined && (_jsx("div", { class: "sara-b sara-them", children: streaming ? _jsx(FaText, { as: "div", children: bubbleText(streaming) || '…' }) : _jsxs("span", { class: "sara-dots", "aria-label": "Sara is typing", children: [_jsx("i", {}), _jsx("i", {}), _jsx("i", {})] }) })), mic !== 'idle' && (_jsx("div", { class: "sara-b sara-me sara-live", children: caption ? _jsx(FaText, { as: "div", children: caption }) : _jsx("span", { class: "small muted", children: mic === 'transcribing' ? 'Writing down what you said…' : 'Listening…' }) })), _jsx("div", { ref: endRef })] }), err && (_jsxs("div", { class: "error-box row", style: { flexWrap: 'nowrap' }, children: [_jsx("span", { class: "grow", children: err.msg }), err.retry && _jsx("button", { class: "btn ghost sm", onClick: err.retry, children: "Retry" })] })), chatting && (_jsxs("div", { class: "sara-compose", children: [ear.kind !== 'none' && (_jsxs("div", { class: "sara-mic-row", children: [_jsxs("button", { class: "btn ghost sm", onClick: help, disabled: !!streaming, title: "Sara gives you the Persian and has you say it", children: [_jsx(Icon, { name: "help", size: 18 }), " Help"] }), _jsx("button", { class: `sara-mic${mic === 'listening' ? ' on' : ''}${speaking ? ' wait' : ''}`, "aria-label": mic === 'listening' ? 'Done talking' : 'Talk', disabled: streaming !== undefined || mic === 'transcribing', onClick: () => (mic === 'listening' ? stopNow.current?.() : startListening()), children: _jsx(Icon, { name: mic === 'listening' ? 'stop' : 'speak', size: 28 }) }), _jsx("button", { class: "btn ghost sm", onClick: finish, disabled: !!streaming || turns.filter((t) => t.who === 'me').length === 0, children: "Finish" })] })), _jsx("p", { class: "small faint sara-hint", children: mic === 'listening' ? 'Talk, then pause. Sara answers when you stop.' : speaking ? 'Sara is talking. Tap the mic to cut in.' : ear.kind !== 'none' ? 'Tap to talk. Stuck? Tap Help or say it in English.' : 'Stuck? Type it in English and Sara helps you say it.' }), _jsxs("form", { class: "sara-type", onSubmit: (e) => { e.preventDefault(); void send(draft, 'typed'); }, children: [_jsx("input", { type: "text", dir: "auto", lang: "fa", value: draft, placeholder: "\u06CC\u0627 \u0627\u06CC\u0646\u062C\u0627 \u0628\u0646\u0648\u06CC\u0633\u2026", "aria-label": "Type to Sara", onInput: (e) => setDraft(e.currentTarget.value), onFocus: () => mic === 'listening' && stopMic.current?.() }), _jsx("button", { class: "icon-btn", type: "submit", "aria-label": "Send", disabled: !draft.trim() || streaming !== undefined, children: _jsx(Icon, { name: "send", size: 20 }) })] }), ear.kind === 'none' && (_jsxs("div", { class: "row", children: [_jsxs("button", { class: "btn ghost sm", onClick: help, disabled: !!streaming, children: [_jsx(Icon, { name: "help", size: 18 }), " Help"] }), _jsx("span", { class: "grow" }), _jsx("button", { class: "btn ghost sm", onClick: finish, disabled: !!streaming || turns.filter((t) => t.who === 'me').length === 0, children: "Finish" })] })), englishWords(draft).length > 0 && st.mode === 'blocked' && _jsx("p", { class: "small banner", style: { margin: 0 }, children: "Persian only: Sara will stop you at the English." })] })), st.phase === 'recap' && !err && _jsx("p", { class: "small muted", style: { textAlign: 'center' }, children: "Reviewing your chat for fixes and cards\u2026" }), st.phase === 'review' && st.result && (_jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "From this chat" }), _jsx("p", { style: { margin: 0 }, children: st.result.praise }), st.result.errors.length > 0 && (_jsx("div", { class: "stack", style: { gap: 8 }, children: st.result.errors.slice(0, 6).map((e, i) => (_jsxs("div", { class: "small", children: [_jsx(FaText, { children: _jsx("del", { class: "sara-wrong", children: e.wrong }) }), " \u2192 ", _jsx(FaText, { children: _jsx("b", { children: e.right }) }), e.selfCorrected && _jsx("span", { class: "pill sara-fixed", children: "you fixed it" }), _jsx("div", { class: "muted", children: e.explanation })] }, i))) })), _jsx("h3", { style: { margin: '8px 0 0' }, children: "Cards to add" }), _jsx(CardReview, { drafts: st.result.cards, saving: saving, onSave: async (acc) => {
                            setSaving(true);
                            await commit(await saveStep(id, ref.current, acc, settings.value));
                            setSaving(false);
                        } })] })), st.phase === 'done' && _jsx(Done, { st: st })] }));
}
function lastSaraText(s) {
    return s ? [...s.turns].reverse().find((t) => t.who === 'sara')?.text.slice(0, 200) : undefined;
}
function MeBubble({ t, canEdit, onEdit }) {
    const r = t.repeat;
    return (_jsxs("div", { class: "sara-b sara-me", children: [_jsx(FaText, { as: "div", children: t.text }), r && (_jsx("div", { class: `small sara-rep ${r.score >= 0.85 ? 'ok' : 'try'}`, children: r.score >= 0.85 ? _jsxs(_Fragment, { children: [_jsx(Icon, { name: "check", size: 16 }), " Said it"] }) : _jsxs(_Fragment, { children: ["Close. Missing: ", _jsx(FaText, { children: missedWords(r.target, t.text).join(' ') })] }) })), t.pending && _jsx("div", { class: "small faint", children: "Waiting for the network\u2026" }), canEdit && _jsx("button", { class: "sara-link small", onClick: onEdit, children: t.via === 'voice' ? 'Heard wrong? Fix it' : 'Edit' })] }));
}
function SaraBubble({ t, recap, canPlay, onPlay }) {
    const body = bubbleText(t.text);
    return (_jsxs(_Fragment, { children: [body && (_jsxs("div", { class: `sara-b sara-them${recap ? ' sara-recap' : ''}`, children: [recap ? (_jsx("ul", { class: "sara-recap-list", dir: "ltr", children: body.split('\n').map((l) => l.replace(/^\s*[-–•]\s*/, '').trim()).filter(Boolean).map((l, i) => _jsx("li", { children: _jsx(Mixed, { text: l }) }, i)) })) : _jsx(FaText, { as: "div", children: body }), canPlay && !recap && (_jsxs("div", { class: "sara-tools", children: [_jsxs("button", { class: "sara-link small", onClick: () => onPlay(t.text, 1), "aria-label": "Play again", children: [_jsx(Icon, { name: "replay", size: 16 }), " Again"] }), _jsx("button", { class: "sara-link small", onClick: () => onPlay(t.text, 0.8), "aria-label": "Play slowly", children: "Slower" })] }))] })), t.targets?.map((x, i) => (_jsxs("div", { class: "sara-say", children: [_jsx("div", { class: "overline", children: "Say this" }), _jsx(FaText, { as: "div", class: "sara-say-fa", children: x.fa }), settings.value.showFinglish && x.tr && _jsx("div", { class: "small faint", children: x.tr }), x.en && _jsx("div", { class: "small muted", children: x.en }), canPlay && _jsxs("button", { class: "sara-link small", onClick: () => onPlay(x.fa, 0.8), children: [_jsx(Icon, { name: "replay", size: 16 }), " Hear it slowly"] })] }, i)))] }));
}
function Done({ st }) {
    const m = computeMetrics(st);
    const remove = async () => {
        const id = location.hash.split('/').pop();
        await deleteSara(id);
        go('/tool/sara');
    };
    return (_jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "Nice chat" }), _jsxs("div", { class: "stats", children: [_jsxs("div", { class: "stat", children: [_jsx("span", { class: "small muted", children: "Minutes talking" }), _jsx("b", { class: "sara-num", children: Math.max(1, Math.round(m.minutes)) })] }), _jsxs("div", { class: "stat", children: [_jsx("span", { class: "small muted", children: "Your turns" }), _jsx("b", { class: "sara-num", children: m.turns })] }), _jsxs("div", { class: "stat", children: [_jsx("span", { class: "small muted", children: "Self-corrected" }), _jsx("b", { class: "sara-num", children: m.selfCorrectRate === undefined ? '–' : `${Math.round(m.selfCorrectRate * 100)}%` }), m.selfCorrectRate === undefined && _jsx("span", { class: "small faint", children: "Shows when Sara prompts a fix" })] }), _jsxs("div", { class: "stat", children: [_jsx("span", { class: "small muted", children: "Reply time" }), _jsx("b", { class: "sara-num", children: m.latencyP50 ? `${(m.latencyP50 / 1000).toFixed(1)}s` : m.textP50 ? `${(m.textP50 / 1000).toFixed(1)}s` : '–' }), _jsx("span", { class: "small faint", children: m.latencyP50 ? 'to her voice, median' : 'to her first words, median' })] })] }), _jsxs("p", { class: "small muted", style: { margin: 0 }, children: ["This chat cost ", money(st.costUsd), ". Habit 5 is ticked for today."] }), _jsxs("div", { class: "row", children: [_jsx("a", { class: "btn", href: "#/tool/sara", children: "Talk again" }), _jsx("button", { class: "btn ghost sm", onClick: remove, children: "Delete this chat" })] })] }));
}
