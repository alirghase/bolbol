import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { db } from '../../core/db';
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
import { SegmentDrill } from '../../ui/SegmentDrill';
import { useSegmentPlayer } from '../../ui/player';
import { BUDGETS, COVERAGE_MIN, LENGTHS, SPEEDS, THEMES, answer, buildPack, createDialogue, dialogueAudio, dialogueSessions, finishDrill, markFollowable, renderDialogue, saveResult, startDrill, } from './logic';
export function Listening({ sub }) {
    if (sub === 'review')
        return _jsx(ListenReview, { tool: "listening", back: "#/tool/listening" });
    if (sub === 'pack')
        return _jsx(Pack, {});
    const [id, more] = (sub ?? '').split('/');
    if (id)
        return _jsx(DialogueView, { id: id, relisten: more === 'relisten' });
    return _jsx(Home, {});
}
const mins = (s) => (s >= 60 ? `${Math.round(s / 60)} min` : `${s} s`);
function AzureUsage() {
    const [chars, setChars] = useState();
    useEffect(() => { azureCharsThisMonth().then(setChars); }, []);
    if (chars === undefined || !settings.value.keys.azureSpeech?.key)
        return null;
    const level = freeTierLevel(chars);
    const share = Math.min(1, chars / FREE_TIER_CHARS);
    return (_jsxs("div", { class: "stack", style: { gap: 6 }, children: [_jsxs("div", { class: "row small", style: { justifyContent: 'space-between' }, children: [_jsx("span", { children: "Azure voices this month" }), _jsxs("span", { class: "muted", children: [chars.toLocaleString('en-GB'), " of ", (FREE_TIER_CHARS / 1000).toFixed(0), "k free characters"] })] }), _jsx("div", { style: { blockSize: 6, borderRadius: 3, background: 'var(--hairline)' }, children: _jsx("div", { style: { blockSize: 6, borderRadius: 3, inlineSize: `${share * 100}%`, background: level === 'ok' ? 'var(--accent)' : 'var(--warning)' } }) }), level !== 'ok' && _jsx("div", { class: "banner", children: level === 'over' ? "This month's free voice characters are used up: new dialogues may be charged by Azure." : "You've used 80% of this month's free voice characters. Replays are free (they're cached)." })] }));
}
function Home() {
    const [theme, setTheme] = useState(THEMES[0].id);
    const [custom, setCustom] = useState('');
    const [seconds, setSeconds] = useState(120);
    const [budget, setBudget] = useState(5);
    const [rate, setRate] = useState(1);
    const [busy, setBusy] = useState(false);
    const [problem, setProblem] = useState();
    const [past, setPast] = useState([]);
    const [due, setDue] = useState(0);
    useEffect(() => {
        dialogueSessions().then(setPast);
        dueCards('listening').then((c) => setDue(c.length));
    }, []);
    const hasClaude = !!settings.value.keys.anthropic;
    const hasAzure = !!settings.value.keys.azureSpeech?.key;
    const rendered = past.filter((s) => s.analysis.audioPath).length;
    const make = async () => {
        setBusy(true);
        setProblem(undefined);
        try {
            const s = await createDialogue({ theme: custom.trim() || theme, seconds, budget, rate }, settings.value, await knownKeys());
            go(`/tool/listening/${s.id}`);
        }
        catch (e) {
            setProblem(e instanceof ClaudeError || e instanceof Error ? e.message : String(e));
            setBusy(false);
        }
    };
    return (_jsxs(_Fragment, { children: [due > 0 && (_jsxs("section", { class: "card row", children: [_jsx("div", { class: "grow", children: _jsxs("div", { style: { fontWeight: 700 }, children: [due, " listening card", due === 1 ? '' : 's', " to review"] }) }), _jsx("a", { class: "btn sm", href: "#/tool/listening/review", children: "Review" })] })), _jsxs("section", { class: "card stack", children: [_jsxs("div", { children: [_jsx("h2", { style: { margin: 0 }, children: "A new dialogue" }), _jsx("p", { class: "muted", style: { marginBlock: '4px 0' }, children: "Two Tehranis talk about something everyday, at your level, with the words you're learning. Listen first with no text, answer 3 questions, then drill it line by line." })] }), _jsxs("label", { class: "stack", style: { gap: 6 }, children: [_jsx("span", { class: "small muted", children: "What about" }), _jsx("select", { value: theme, onChange: (e) => setTheme(e.currentTarget.value), children: THEMES.map((t) => _jsx("option", { value: t.id, children: t.label })) })] }), _jsx("input", { type: "text", placeholder: "Or your own idea, e.g. arguing about who washes up", value: custom, onInput: (e) => setCustom(e.currentTarget.value) }), _jsxs("div", { class: "stack", style: { gap: 6 }, children: [_jsx("span", { class: "small muted", children: "Length" }), _jsx("div", { class: "seg", role: "tablist", "aria-label": "Length", children: LENGTHS.map((l) => _jsx("button", { role: "tab", "aria-selected": seconds === l, onClick: () => setSeconds(l), children: mins(l) })) })] }), _jsxs("div", { class: "stack", style: { gap: 6 }, children: [_jsx("span", { class: "small muted", children: "New words" }), _jsx("div", { class: "seg", role: "tablist", "aria-label": "New words", children: BUDGETS.map((b) => _jsx("button", { role: "tab", "aria-selected": budget === b, onClick: () => setBudget(b), children: b })) })] }), _jsxs("div", { class: "stack", style: { gap: 6 }, children: [_jsx("span", { class: "small muted", children: "Speed" }), _jsx("div", { class: "seg", role: "tablist", "aria-label": "Speed", children: SPEEDS.map((r) => _jsxs("button", { role: "tab", "aria-selected": rate === r, onClick: () => setRate(r), children: [r, "\u00D7"] })) })] }), problem && _jsx("div", { class: "error-box", children: problem }), !hasClaude ? (_jsxs("div", { class: "banner", children: ["Writing dialogues needs your Anthropic key. ", _jsx("a", { href: "#/settings", children: "Add it in Settings" })] })) : !hasAzure ? (_jsxs("div", { class: "banner", children: ["Without an Azure Speech key you can read and answer, but not hear the two voices. ", _jsx("a", { href: "#/settings", children: "Add it in Settings" })] })) : null, _jsx("button", { class: "btn", disabled: busy || !hasClaude, onClick: make, children: busy ? 'Writing your dialogue…' : `Write it (about $${(estimateUsd('generate', 4000, 600 + seconds * 6)).toFixed(2)})` }), _jsx(AzureUsage, {})] }), rendered > 0 && (_jsxs("a", { class: "card tool ready", href: "#/tool/listening/pack", children: [_jsx("div", { class: "icon", children: _jsx(Icon, { name: "listening" }) }), _jsxs("div", { class: "grow", children: [_jsx("div", { class: "name", children: "Make me 20 minutes" }), _jsx("div", { class: "small muted", children: "Your dialogues back to back, for the commute. Plays with the screen locked." })] }), _jsx("span", { class: "go", children: _jsx(Icon, { name: "chevron", size: 20 }) })] })), past.length > 0 && (_jsxs(_Fragment, { children: [_jsx("h3", { class: "section-title", children: "Your dialogues" }), _jsx("section", { class: "card list", children: past.slice(0, 30).map((s) => {
                            const st = s.analysis;
                            const status = st.stage === 'done' ? 'drilled' : st.comprehension !== undefined ? `${st.comprehension}% on questions` : 'not heard yet';
                            return (_jsxs("a", { class: "tool ready", href: `#/tool/listening/${s.id}`, children: [_jsx("div", { class: "icon", children: _jsx(Icon, { name: "listening" }) }), _jsxs("div", { class: "grow", children: [_jsx("div", { class: "name", children: st.title }), _jsxs("div", { class: "small muted", children: [st.theme, " \u00B7 ", mins(st.seconds), " \u00B7 ", Math.round(st.coverage * 100), "% known \u00B7 ", status] })] }), _jsx("span", { class: "go", children: _jsx(Icon, { name: "chevron", size: 20 }) })] }));
                        }) })] }))] }));
}
function DialogueView({ id, relisten }) {
    const [s, setS] = useState(undefined);
    const [blob, setBlob] = useState();
    useEffect(() => { db.sessions.get(id).then((r) => setS(r ?? null)); }, [id]);
    const st = s?.analysis;
    useEffect(() => { if (st?.audioPath)
        dialogueAudio(st).then(setBlob); }, [st?.audioPath]);
    const player = useSegmentPlayer(blob);
    useEffect(() => { if (st)
        player.setRate(st.rate); }, [player.ready]);
    if (s === undefined)
        return _jsx("p", { class: "muted", children: "Loading\u2026" });
    if (s === null || !st)
        return _jsxs("div", { class: "card", children: ["This dialogue is gone. ", _jsx("a", { href: "#/tool/listening", children: "Make a new one" })] });
    if (relisten)
        return _jsx(Relisten, { s: s, player: player });
    if (st.stage === 'drill')
        return _jsx(Drill, { s: s, player: player, onChange: setS });
    return _jsx(Listen, { s: s, player: player, hasAudio: !!blob, onChange: setS });
}
function Render({ s, onChange }) {
    const st = s.analysis;
    const [step, setStep] = useState();
    const started = useRef(false);
    const hasAzure = !!settings.value.keys.azureSpeech?.key;
    const run = async () => {
        setStep('Recording the voices…');
        const next = await renderDialogue(s, settings.value, (n, of) => setStep(`Recording the voices… line ${n + 1} of ${of}`));
        setStep(undefined);
        onChange(next);
    };
    useEffect(() => { if (hasAzure && !st.error && !started.current) {
        started.current = true;
        run();
    } }, []);
    const [reading, setReading] = useState(false);
    const readAloud = async () => {
        setReading(true);
        for (const t of st.turns)
            await speakDevice(t.fa, { rate: st.rate, voiceIndex: t.s });
        setReading(false);
    };
    if (step)
        return _jsx("div", { class: "banner", style: { background: 'var(--accent-soft)', color: 'var(--ink)' }, children: step });
    if (hasAzure) {
        return (_jsxs(_Fragment, { children: [st.error && _jsx("div", { class: "error-box", children: st.error }), _jsx("button", { class: "btn", onClick: run, children: "Try the voices again" })] }));
    }
    return (_jsxs(_Fragment, { children: [_jsxs("div", { class: "banner", children: ["Add an Azure Speech key in ", _jsx("a", { href: "#/settings", children: "Settings" }), " to hear this with two natural Persian voices."] }), deviceVoices().length > 0 && _jsx("button", { class: "btn ghost", disabled: reading, onClick: readAloud, children: reading ? 'Reading…' : "Listen with this device's voice" })] }));
}
function Listen({ s, player, hasAudio, onChange }) {
    const st = s.analysis;
    const [showEn, setShowEn] = useState(false);
    const answered = st.answers.every((a) => a >= 0);
    const [drillBusy, setDrillBusy] = useState(false);
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsxs("div", { children: [_jsx("h2", { style: { margin: 0 }, children: st.title }), _jsxs("div", { class: "small muted", children: [st.theme, " \u00B7 ", _jsx(FaText, { children: st.speakers[0] }), " and ", _jsx(FaText, { children: st.speakers[1] }), " \u00B7 ", Math.round(st.coverage * 100), "% words you know"] })] }), st.audioPath && hasAudio ? (_jsxs(_Fragment, { children: [_jsxs("button", { class: "btn ghost", disabled: !player.ready, onClick: () => (player.playing ? player.stop() : player.play(0)), children: [_jsx(Icon, { name: "play", size: 20 }), " ", player.playing ? 'Pause' : answered ? 'Play again' : 'Listen first, no text'] }), _jsx("div", { class: "seg", role: "tablist", "aria-label": "Speed", children: SPEEDS.map((r) => _jsxs("button", { role: "tab", "aria-selected": player.rate === r, onClick: () => player.setRate(r), children: [r, "\u00D7"] })) })] })) : _jsx(Render, { s: s, onChange: onChange }), st.coverage < COVERAGE_MIN && _jsxs("div", { class: "small muted", children: ["A bit harder than planned (", Math.round(st.coverage * 100), "% known): the new words are in the transcript."] })] }), _jsx("h3", { class: "section-title", children: "Did you get it?" }), _jsxs("section", { class: "card stack", children: [st.questions.map((q, qi) => {
                        const a = st.answers[qi];
                        return (_jsxs("div", { class: "stack", style: { gap: 8 }, children: [_jsx(FaText, { as: "div", style: { fontWeight: 600, fontSize: '1.125rem' }, children: q.q }), q.options.map((o, oi) => {
                                    const picked = a === oi;
                                    const cls = a >= 0 && (oi === q.answer ? ' right' : picked ? ' wrong' : '');
                                    return (_jsx("button", { class: `btn ghost choice${cls || ''}`, "aria-pressed": a >= 0 && (picked || oi === q.answer), disabled: a >= 0, onClick: async () => onChange(await answer(s, qi, oi)), dir: "rtl", lang: "fa", children: _jsx(FaText, { children: o }) }));
                                })] }));
                    }), answered && (_jsxs(_Fragment, { children: [_jsxs("div", { style: { fontWeight: 700 }, children: [st.comprehension, "% on the first listen"] }), st.followable === undefined ? (_jsxs("div", { class: "stack", style: { gap: 8 }, children: [_jsxs("div", { class: "small muted", children: ["Could you follow it at ", player.rate || st.rate, "\u00D7?"] }), _jsxs("div", { class: "row", style: { gap: 8 }, children: [_jsx("button", { class: "btn ghost sm grow", onClick: async () => onChange(await markFollowable({ ...s, analysis: { ...st, rate: player.rate || st.rate } }, true)), children: "Yes" }), _jsx("button", { class: "btn ghost sm grow", onClick: async () => onChange(await markFollowable(s, false)), children: "Not really" })] })] })) : _jsx("div", { class: "small muted", children: st.followable ? `Noted: ${st.rate}× is followable.` : 'Try it at 0.9× next time, then come back up.' })] }))] }), answered && (_jsxs(_Fragment, { children: [_jsx("h3", { class: "section-title", children: "The words" }), _jsxs("section", { class: "card stack", children: [_jsxs("label", { class: "row small", style: { gap: 8 }, children: [_jsx("input", { type: "checkbox", checked: showEn, onChange: (e) => setShowEn(e.currentTarget.checked), style: { inlineSize: 'auto' } }), " English under each line"] }), _jsx("div", { children: st.turns.map((t, i) => (_jsxs("div", { class: `turn${t.s ? ' b' : ''}`, children: [_jsxs("div", { class: "row", style: { justifyContent: 'space-between' }, children: [_jsx(FaText, { class: "who", children: st.speakers[t.s] }), player.ready && t.start !== undefined && (_jsx("button", { class: "icon-btn", "aria-label": `Play line ${i + 1}`, onClick: () => player.play(t.start, t.end), children: _jsx(Icon, { name: "play", size: 16 }) }))] }), _jsx(FaText, { as: "div", style: { fontSize: '1.125rem' }, children: t.fa }), showEn && _jsx("div", { class: "small muted", children: t.en })] }))) }), st.targets.length > 0 && (_jsxs("div", { class: "stack", style: { gap: 4 }, children: [_jsx("div", { class: "small muted", children: "New words" }), st.targets.map((g) => (_jsxs("div", { children: [_jsx(FaText, { style: { fontWeight: 700 }, children: g.word }), " ", _jsxs("span", { class: "muted", children: ["= ", g.gloss] }), settings.value.showFinglish && _jsxs("i", { class: "small muted", children: [" ", g.tr] })] })))] })), st.stage === 'done' ? (_jsx(DrillSummaryView, { st: st })) : (_jsx("button", { class: "btn", disabled: !st.audioPath || drillBusy, onClick: async () => { setDrillBusy(true); onChange(await startDrill(s)); }, children: "Drill it line by line" }))] })] }))] }));
}
function DrillSummaryView({ st }) {
    const sum = st.summary;
    if (!sum)
        return null;
    const tags = MISS_TAGS.filter((t) => sum.tags[t.id]);
    return (_jsxs("div", { class: "stack", style: { gap: 6 }, children: [_jsx("div", { style: { fontWeight: 700 }, children: sum.wer !== undefined ? `Drilled: ${Math.round(sum.wer * 100)}% of words missed` : 'Drilled' }), tags.length > 0 && _jsx("div", { class: "row", style: { gap: 6 }, children: tags.map((t) => _jsxs("span", { class: "pill planned", children: [t.label, ": ", sum.tags[t.id]] })) }), st.cardIds.length > 0 && _jsxs("a", { class: "btn ghost", href: "#/tool/listening/review", children: ["Review ", st.cardIds.length, " new card", st.cardIds.length === 1 ? '' : 's'] })] }));
}
function Drill({ s, player, onChange }) {
    const st = s.analysis;
    const [known, setKnown] = useState(new Set());
    const [busy, setBusy] = useState(false);
    useEffect(() => { knownKeys().then(setKnown); }, []);
    const glosses = useMemo(() => new Map(st.targets.map((g) => [g.key, { gloss: g.gloss, tr: g.tr }])), [st.targets]);
    const segs = st.turns.filter((t) => t.start !== undefined).map((t) => ({ start: t.start, end: t.end, fa: t.fa, en: t.en, speaker: st.speakers[t.s] }));
    const ref = useRef(s);
    ref.current = s;
    const finish = async () => { setBusy(true); onChange(await finishDrill(ref.current)); };
    if (busy)
        return _jsx("p", { class: "muted", children: "Saving\u2026" });
    return (_jsxs(_Fragment, { children: [_jsx(SegmentDrill, { tool: "listening", segments: segs, player: player, known: known, glosses: glosses, results: st.results, onResult: async (r) => { const n = await saveResult(ref.current, r); ref.current = n; onChange(n); }, onDone: finish }), _jsx("button", { class: "btn ghost", onClick: finish, children: "Stop here" })] }));
}
function Relisten({ s, player }) {
    const st = s.analysis;
    const [rated, setRated] = useState();
    return (_jsxs("section", { class: "card stack", children: [_jsxs("h2", { style: { margin: 0 }, children: ["Re-listen: ", st.title] }), _jsx("p", { class: "muted", style: { margin: 0 }, children: "Full speed, no text." }), _jsxs("button", { class: "btn ghost", disabled: !player.ready, onClick: () => { player.setRate(1); player.playing ? player.stop() : player.play(0); }, children: [_jsx(Icon, { name: "play", size: 20 }), " ", player.playing ? 'Pause' : 'Play'] }), rated === undefined ? (_jsxs(_Fragment, { children: [_jsx("div", { class: "small muted", children: "How clear was it? 1 = lost, 5 = every word" }), _jsx("div", { class: "seg", role: "radiogroup", "aria-label": "Clarity", children: [1, 2, 3, 4, 5].map((n) => (_jsx("button", { role: "radio", "aria-selected": false, onClick: async () => { await saveRelisten(s.id, n, 'listening'); setRated(n); player.stop(); }, children: n }))) })] })) : (_jsxs(_Fragment, { children: [_jsxs("div", { class: "banner", style: { background: 'var(--success-soft)', color: 'var(--success)' }, children: ["Saved: ", rated, " of 5."] }), _jsx("a", { class: "btn", href: "#/today", children: "Back to Today" })] }))] }));
}
/** The passive pack: one file, one <audio>, so it keeps playing with the screen locked, with lock-screen controls. */
function Pack() {
    const [pack, setPack] = useState();
    const audio = useRef(null);
    useEffect(() => {
        let url = '';
        dialogueSessions().then(buildPack).then((p) => {
            if (!p)
                return setPack(null);
            url = URL.createObjectURL(p.blob);
            setPack({ url, titles: p.titles, seconds: (p.blob.size - 44) / 32000 });
        }).catch(() => setPack(null));
        return () => url && URL.revokeObjectURL(url);
    }, []);
    useEffect(() => {
        const a = audio.current;
        if (!pack || !a || !('mediaSession' in navigator))
            return;
        const now = () => [...pack.titles].reverse().find((t) => t.start <= a.currentTime + 0.5) ?? pack.titles[0];
        const meta = () => { navigator.mediaSession.metadata = new MediaMetadata({ title: now().title, artist: 'Bolbol · Graded Listening', album: 'Listening pack' }); };
        const jump = (dir) => {
            const i = pack.titles.indexOf(now());
            const t = pack.titles[Math.max(0, Math.min(pack.titles.length - 1, i + dir))];
            a.currentTime = t.start;
            meta();
        };
        meta();
        a.addEventListener('timeupdate', meta);
        navigator.mediaSession.setActionHandler('play', () => void a.play());
        navigator.mediaSession.setActionHandler('pause', () => a.pause());
        navigator.mediaSession.setActionHandler('nexttrack', () => jump(1));
        navigator.mediaSession.setActionHandler('previoustrack', () => jump(-1));
        navigator.mediaSession.setActionHandler('seekto', (d) => { if (d.seekTime !== undefined)
            a.currentTime = d.seekTime; });
        return () => a.removeEventListener('timeupdate', meta);
    }, [pack]);
    if (pack === undefined)
        return _jsx("p", { class: "muted", children: "Putting your pack together\u2026" });
    if (pack === null)
        return _jsxs("div", { class: "card", children: ["Listen to a dialogue first: the pack is made from the ones you've heard. ", _jsx("a", { href: "#/tool/listening", children: "Back" })] });
    return (_jsxs("section", { class: "card stack", children: [_jsx("h2", { style: { margin: 0 }, children: "Your listening pack" }), _jsxs("div", { class: "small muted", children: [pack.titles.length, " dialogue", pack.titles.length === 1 ? '' : 's', ", ", pack.seconds < 60 ? 'under a minute' : `${Math.round(pack.seconds / 60)} minutes`, pack.seconds < 18 * 60 ? '. Make a few more for a full 20.' : '.'] }), _jsx("audio", { ref: audio, src: pack.url, controls: true, preload: "auto", style: { inlineSize: '100%' } }), _jsx("div", { class: "list", children: pack.titles.map((t) => (_jsxs("button", { class: "btn ghost sm", style: { inlineSize: '100%', justifyContent: 'flex-start', marginBlockEnd: 6 }, onClick: () => { if (audio.current) {
                        audio.current.currentTime = t.start;
                        void audio.current.play();
                    } }, children: [Math.floor(t.start / 60), ":", String(Math.floor(t.start % 60)).padStart(2, '0'), " \u00B7 ", t.title] }))) })] }));
}
