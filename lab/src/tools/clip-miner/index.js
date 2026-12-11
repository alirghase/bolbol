import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useMemo, useRef, useState } from 'preact/hooks';
import { db } from '../../core/db';
import { estimateUsd } from '../../core/claude/models';
import { dueCards } from '../../core/srs/review';
import { knownKeys } from '../../core/srs/vocab';
import { loadAudio } from '../../core/speech/audio-store';
import { MISS_TAGS } from '../../core/listen/drill';
import { saveRelisten } from '../../core/listen/relisten';
import { SOURCES, STEPS } from '../../core/listen/sources';
import { settings } from '../../ui/state';
import { go } from '../../ui/router';
import { FaText } from '../../ui/FaText';
import { Icon } from '../../ui/Icon';
import { ListenReview } from '../../ui/ListenReview';
import { SegmentDrill } from '../../ui/SegmentDrill';
import { useSegmentPlayer } from '../../ui/player';
import { DEFAULT_WINDOW, WINDOWS, clipSessions, createClip, deleteClip, fetchAudio, finishDrill, newWindow, pickTranscriber, processWindow, saveResult, seriesNames, } from './logic';
export function ClipMiner({ sub }) {
    if (sub === 'review')
        return _jsx(ListenReview, { tool: "clip-miner", back: "#/tool/clip-miner" });
    const [id, more] = (sub ?? '').split('/');
    if (id && more === 'relisten')
        return _jsx(Relisten, { id: id });
    return id ? _jsx(ClipView, { id: id }) : _jsx(Home, {});
}
const fmt = (s) => `${Math.floor(s / 60)}:${String(Math.floor(s % 60)).padStart(2, '0')}`;
function Home() {
    const [past, setPast] = useState([]);
    const [due, setDue] = useState(0);
    const [file, setFile] = useState();
    const [link, setLink] = useState('');
    const [title, setTitle] = useState('');
    const [series, setSeries] = useState('');
    const [busy, setBusy] = useState();
    const [problem, setProblem] = useState();
    useEffect(() => {
        clipSessions().then(setPast);
        dueCards('clip-miner').then((c) => setDue(c.length));
    }, []);
    const add = async () => {
        setProblem(undefined);
        try {
            let f = file;
            if (!f && link.trim()) {
                setBusy('Downloading to this device…');
                f = await fetchAudio(link.trim(), settings.value);
            }
            if (!f)
                return setProblem('Pick an audio file, or paste a link to one.');
            setBusy('Saving on this device…');
            const s = await createClip({ file: f, title, url: link, series });
            go(`/tool/clip-miner/${s.id}`);
        }
        catch (e) {
            setProblem(e instanceof Error ? e.message : String(e));
            setBusy(undefined);
        }
    };
    return (_jsxs(_Fragment, { children: [due > 0 && (_jsxs("section", { class: "card row", children: [_jsxs("div", { class: "grow", children: [_jsxs("div", { style: { fontWeight: 700 }, children: [due, " listening card", due === 1 ? '' : 's', " to review"] }), _jsx("div", { class: "small muted", children: "Hear it, say it, then check" })] }), _jsx("a", { class: "btn sm", href: "#/tool/clip-miner/review", children: "Review" })] })), _jsxs("section", { class: "card stack", children: [_jsxs("div", { children: [_jsx("h2", { style: { margin: 0 }, children: "Mine a clip" }), _jsx("p", { class: "muted", style: { marginBlock: '4px 0' }, children: "Add any Persian audio you have: a podcast episode, your friend's voice note, a scene you recorded. Pick 90 seconds, then play, type what you hear and see what you missed." })] }), _jsxs("label", { class: "btn ghost", style: { position: 'relative' }, children: [file ? _jsx("bdi", { dir: "auto", children: file.name }) : 'Choose an audio file', _jsx("input", { type: "file", accept: "audio/*,.opus,.m4a,.mp3,.ogg,.wav,.aac", style: { position: 'absolute', inset: 0, opacity: 0, cursor: 'pointer' }, onChange: (e) => { const f = e.currentTarget.files?.[0]; setFile(f); if (f && !title)
                                    setTitle(f.name.replace(/\.[^.]+$/, '')); } })] }), _jsx("input", { type: "text", inputMode: "url", placeholder: "Or paste a link to an audio file (mp3, m4a)", value: link, onInput: (e) => setLink(e.currentTarget.value) }), _jsx("input", { type: "text", placeholder: "Title, e.g. Channel B, episode 12", value: title, onInput: (e) => setTitle(e.currentTarget.value) }), _jsx("input", { type: "text", list: "clip-series", placeholder: "Series (optional): clips from the same show", value: series, onInput: (e) => setSeries(e.currentTarget.value) }), _jsx("datalist", { id: "clip-series", children: seriesNames(past).map((n) => _jsx("option", { value: n })) }), problem && _jsx("div", { class: "error-box", children: problem }), _jsx("button", { class: "btn", disabled: !!busy || (!file && !link.trim()), onClick: add, children: busy ?? 'Add clip' }), _jsx("div", { class: "small muted", children: "The audio stays on this device. Only the part you pick goes to your transcriber." })] }), past.length > 0 && (_jsxs(_Fragment, { children: [_jsx("h3", { class: "section-title", children: "Your clips" }), _jsx("section", { class: "card list", children: past.slice(0, 20).map((s) => {
                            const st = s.analysis;
                            const label = st.stage === 'done'
                                ? `${st.summary?.wer !== undefined ? `${Math.round(st.summary.wer * 100)}% missed · ` : ''}${st.cardIds.length} cards`
                                : st.stage === 'drill' ? `${st.results.length} of ${st.segments.length} drilled` : 'pick a part';
                            return (_jsxs("a", { class: "tool ready", href: `#/tool/clip-miner/${s.id}`, children: [_jsx("div", { class: "icon", children: _jsx(Icon, { name: "clip-miner" }) }), _jsxs("div", { class: "grow", children: [_jsx("div", { class: "name", children: _jsx("bdi", { dir: "auto", children: st.title }) }), _jsxs("div", { class: "small muted", children: [st.series ? _jsxs(_Fragment, { children: [_jsx("bdi", { dir: "auto", children: st.series }), " \u00B7 "] }) : '', label] })] }), _jsx("span", { class: "go", children: _jsx(Icon, { name: "chevron", size: 20 }) })] }));
                        }) })] })), _jsxs("h3", { class: "section-title", children: ["Where to find audio ", _jsx("span", { class: "faint", children: "links to the originals" })] }), STEPS.map((step) => (_jsxs("details", { class: "card", children: [_jsx("summary", { children: _jsxs("div", { class: "grow", children: [_jsx("div", { style: { fontWeight: 600 }, children: step.title }), _jsx("div", { class: "small muted", children: step.line })] }) }), _jsx("div", { class: "stack", style: { marginBlockStart: 12 }, children: SOURCES.filter((x) => x.step === step.id).map((x) => (_jsxs("a", { href: x.href, target: "_blank", rel: "noopener", style: { color: 'inherit', textDecoration: 'none' }, children: [_jsxs("div", { class: "row", style: { gap: 8 }, children: [_jsx("span", { style: { fontWeight: 600, color: 'var(--accent)' }, children: x.name }), x.fa && _jsx(FaText, { class: "muted", children: x.fa }), _jsx(Icon, { name: "external", size: 16 })] }), _jsx("div", { class: "small muted", children: x.why })] }))) })] })))] }));
}
function useSession(id) {
    const [s, setS] = useState(undefined);
    useEffect(() => { db.sessions.get(id).then((r) => setS(r ?? null)); }, [id]);
    return [s, setS];
}
function ClipView({ id }) {
    const [s, setS] = useSession(id);
    if (s === undefined)
        return _jsx("p", { class: "muted", children: "Loading\u2026" });
    if (s === null)
        return _jsxs("div", { class: "card", children: ["This clip is gone. ", _jsx("a", { href: "#/tool/clip-miner", children: "Add a new one" })] });
    const st = s.analysis;
    if (st.stage === 'window')
        return _jsx(WindowPicker, { s: s, onChange: setS });
    if (st.stage === 'drill')
        return _jsx(Drill, { s: s, onChange: setS });
    return _jsx(Done, { s: s, onChange: setS });
}
function WindowPicker({ s, onChange }) {
    const st = s.analysis;
    const [blob, setBlob] = useState();
    const [missing, setMissing] = useState(false);
    const player = useSegmentPlayer(blob);
    const [length, setLength] = useState(st.window?.length ?? DEFAULT_WINDOW);
    const [start, setStart] = useState(st.window ? Math.min(st.window.start + st.window.length, Math.max(0, (st.original.durationSec ?? 0) - 30)) : 0);
    const [step, setStep] = useState();
    const abort = useRef(undefined);
    useEffect(() => { loadAudio(st.original.path).then((b) => (b ? setBlob(b) : setMissing(true))); }, [s.id]);
    const duration = st.original.durationSec || player.duration || 0;
    const maxStart = Math.max(0, Math.floor(duration - Math.min(length, duration)));
    const len = duration ? Math.min(length, duration) : length;
    const transcriber = pickTranscriber(settings.value);
    const hasClaude = !!settings.value.keys.anthropic;
    const run = async () => {
        abort.current = new AbortController();
        setStep('Starting…');
        const known = await knownKeys();
        const next = await processWindow(s, Math.min(start, maxStart), len, settings.value, known, setStep, abort.current.signal);
        setStep(undefined);
        onChange(next);
    };
    if (missing) {
        return (_jsxs("section", { class: "card stack", children: [_jsxs("p", { style: { margin: 0 }, children: ["The audio for \u201C", _jsx("bdi", { dir: "auto", children: st.title }), "\u201D isn't on this device any more."] }), _jsx("button", { class: "btn ghost", onClick: async () => { await deleteClip(s); go('/tool/clip-miner'); }, children: "Remove this clip" })] }));
    }
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsxs("div", { children: [_jsx("h2", { style: { margin: 0 }, children: _jsx("bdi", { dir: "auto", children: st.title }) }), _jsxs("div", { class: "small muted", children: [duration ? `${fmt(duration)} long` : 'Reading the file…', st.series ? _jsxs(_Fragment, { children: [" \u00B7 ", _jsx("bdi", { dir: "auto", children: st.series })] }) : null] })] }), _jsx("div", { class: "small muted", children: "Pick the part to work on. 90 seconds is about 15 segments: one sitting." }), _jsx("div", { class: "seg", role: "tablist", "aria-label": "Length", children: WINDOWS.map((w) => _jsx("button", { role: "tab", "aria-selected": length === w, onClick: () => setLength(w), children: w / 60 >= 1 && w % 60 === 0 ? `${w / 60} min` : `${w} s` })) }), _jsxs("label", { class: "stack", style: { gap: 6 }, children: [_jsx("span", { class: "row small", style: { justifyContent: 'space-between' }, children: _jsxs("span", { children: ["From ", _jsx("b", { children: fmt(Math.min(start, maxStart)) }), " to ", _jsx("b", { children: fmt(Math.min(start, maxStart) + len) })] }) }), _jsx("input", { type: "range", min: 0, max: maxStart, step: 1, value: Math.min(start, maxStart), disabled: !maxStart, onInput: (e) => setStart(Number(e.currentTarget.value)), style: { inlineSize: '100%', padding: 0, background: 'none' }, "aria-label": "Start time" })] }), _jsxs("button", { class: "btn ghost", disabled: !player.ready, onClick: () => (player.playing ? player.stop() : player.play(Math.min(start, maxStart), Math.min(start, maxStart) + len)), children: [_jsx(Icon, { name: "play", size: 20 }), " ", player.playing ? 'Stop' : 'Preview this part'] }), step ? (_jsx("div", { class: "banner", style: { background: 'var(--accent-soft)', color: 'var(--ink)' }, children: step })) : (_jsxs(_Fragment, { children: [st.error && _jsx("div", { class: "error-box", children: st.error }), !transcriber || !hasClaude ? (_jsxs("div", { class: "banner", children: [!transcriber ? 'Transcribing needs an Azure or OpenAI key, or the local bridge. ' : '', !hasClaude ? 'Cleaning up and glossing needs your Anthropic key. ' : '', _jsx("a", { href: "#/settings", children: "Add them in Settings" })] })) : (_jsxs("div", { class: "small muted", children: [transcriber.label, transcriber.caps.words ? '' : ' (no word times: segments will be approximate; Azure or the bridge is better here)', ". Claude cleanup about $", estimateUsd('extract', 4000, 2000).toFixed(3), "."] })), _jsx("button", { class: "btn", disabled: !transcriber || !hasClaude || !player.ready, onClick: run, children: "Transcribe this part" })] }))] }), st.url && _jsx("a", { class: "small", href: st.url, target: "_blank", rel: "noopener", children: "Open the original" })] }));
}
function Drill({ s, onChange }) {
    const st = s.analysis;
    const [blob, setBlob] = useState();
    const [known, setKnown] = useState(new Set());
    const [busy, setBusy] = useState(false);
    const player = useSegmentPlayer(blob);
    useEffect(() => {
        if (st.window)
            loadAudio(st.window.path).then(setBlob);
        knownKeys().then(setKnown);
    }, [s.id]);
    const glosses = useMemo(() => new Map(st.glosses.map((g) => [g.key, { gloss: g.gloss, tr: g.tr }])), [st.glosses]);
    const ref = useRef(s);
    ref.current = s;
    if (busy)
        return _jsx("p", { class: "muted", children: "Saving\u2026" });
    if (!st.segments.length)
        return _jsxs("div", { class: "card", children: ["Nothing to drill in this part. ", _jsx("button", { class: "btn ghost", onClick: async () => onChange(await newWindow(s)), children: "Pick another part" })] });
    return (_jsxs(_Fragment, { children: [st.approxTimes && _jsx("div", { class: "banner", children: "Segment times are estimated (your transcriber gives no word times), so a segment may start a word early or late." }), _jsx(SegmentDrill, { tool: "clip-miner", segments: st.segments, player: player, known: known, glosses: glosses, results: st.results, onResult: async (r) => { const n = await saveResult(ref.current, r); ref.current = n; onChange(n); }, onDone: async () => { setBusy(true); onChange(await finishDrill(ref.current)); setBusy(false); } }), _jsx("button", { class: "btn ghost", onClick: async () => { setBusy(true); onChange(await finishDrill(ref.current)); setBusy(false); }, children: "Stop here and see the summary" })] }));
}
function Done({ s, onChange }) {
    const st = s.analysis;
    const sum = st.summary;
    const missed = sum ? MISS_TAGS.map((t) => ({ ...t, n: sum.tags[t.id] })).filter((t) => t.n) : [];
    const gl = new Map(st.glosses.map((g) => [g.key, g]));
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsx("h2", { style: { margin: 0 }, children: "Clip done" }), _jsxs("div", { class: "stats", style: { display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 8 }, children: [_jsxs("div", { class: "stat", style: { padding: 0 }, children: [_jsx("div", { class: "overline", children: "Words missed" }), _jsxs("div", { class: "num", children: [sum?.wer !== undefined ? Math.round(sum.wer * 100) : '–', _jsx("span", { class: "unit", children: "%" })] })] }), _jsxs("div", { class: "stat", style: { padding: 0 }, children: [_jsx("div", { class: "overline", children: "New cards" }), _jsx("div", { class: "num", children: st.cardIds.length })] })] }), _jsxs("div", { class: "small muted", children: [sum?.wer !== undefined ? 'Your goal: under 40% this month, under 10% by June. ' : 'Type at least one segment next time to measure how much you catch. ', sum && sum.quick.got + sum.quick.partly + sum.quick.lost > 0 && `Without typing: ${sum.quick.got} got, ${sum.quick.partly} partly, ${sum.quick.lost} lost.`] }), missed.length > 0 && (_jsx("div", { class: "row", style: { gap: 6 }, children: missed.map((t) => _jsxs("span", { class: "pill planned", children: [t.label, ": ", t.n] })) })), _jsx("div", { class: "small muted", children: "It comes back tomorrow on Today, to hear once more at full speed with no text." }), st.cardIds.length > 0 && _jsx("a", { class: "btn", href: "#/tool/clip-miner/review", children: "Review the new cards" }), _jsx("button", { class: "btn ghost", onClick: async () => onChange(await newWindow(s)), children: "Drill another part of this file" }), st.url && _jsx("a", { class: "small", href: st.url, target: "_blank", rel: "noopener", children: "Open the original" })] }), sum && sum.newWords.length > 0 && (_jsxs("section", { class: "card stack", style: { gap: 6 }, children: [_jsx("h3", { style: { margin: 0 }, children: "New words you met" }), sum.newWords.map((w) => (_jsxs("div", { children: [_jsx(FaText, { style: { fontWeight: 700 }, children: w.form }), " ", _jsx("span", { class: "muted", children: gl.get(w.key)?.gloss ?? '' })] })))] })), st.reduced.length > 0 && (_jsxs("section", { class: "card stack", style: { gap: 6 }, children: [_jsx("h3", { style: { margin: 0 }, children: "Said short" }), _jsx("div", { class: "small muted", children: "How these were said, and how they are written in full." }), st.reduced.map((r) => _jsxs("div", { children: [_jsx(FaText, { style: { fontWeight: 700 }, children: r.form }), " ", _jsx("span", { class: "muted", children: "\u2190" }), " ", _jsx(FaText, { children: r.full })] }))] })), _jsxs("details", { class: "card", children: [_jsx("summary", { style: { cursor: 'pointer', fontWeight: 600 }, children: "Full transcript" }), _jsx("div", { class: "stack", style: { marginBlockStart: 12 }, children: st.segments.map((g) => (_jsxs("div", { class: "turn", children: [_jsx(FaText, { as: "div", children: g.fa }), _jsx("div", { class: "small muted", children: g.en })] }))) })] })] }));
}
function Relisten({ id }) {
    const [c, setC] = useState();
    const [s] = useSession(id);
    const [blob, setBlob] = useState();
    const [rated, setRated] = useState();
    const player = useSegmentPlayer(blob);
    useEffect(() => { db.content.get(id).then((r) => setC(r ?? null)); }, [id]);
    useEffect(() => {
        const st = s?.analysis;
        if (st?.window)
            loadAudio(st.window.path).then(setBlob);
    }, [s]);
    if (c === undefined || s === undefined)
        return _jsx("p", { class: "muted", children: "Loading\u2026" });
    if (!c || !s)
        return _jsx("div", { class: "card", children: "This clip is gone." });
    const st = s.analysis;
    const rate = async (n) => { await saveRelisten(id, n, 'clip-miner'); setRated(n); player.stop(); };
    return (_jsxs("section", { class: "card stack", children: [_jsxs("h2", { style: { margin: 0 }, children: ["Re-listen: ", _jsx("bdi", { dir: "auto", children: c.title })] }), _jsx("p", { class: "muted", style: { margin: 0 }, children: "Full speed, no text. Just listen, then say how clear it was." }), _jsxs("button", { class: "btn ghost", disabled: !player.ready, onClick: () => (player.playing ? player.stop() : player.play(0)), children: [_jsx(Icon, { name: "play", size: 20 }), " ", player.playing ? 'Pause' : 'Play'] }), rated === undefined ? (_jsxs(_Fragment, { children: [_jsx("div", { class: "small muted", children: "How clear was it? 1 = lost, 5 = every word" }), _jsx("div", { class: "seg", role: "radiogroup", "aria-label": "Clarity", children: [1, 2, 3, 4, 5].map((n) => _jsx("button", { role: "radio", "aria-selected": false, onClick: () => rate(n), children: n })) })] })) : (_jsxs(_Fragment, { children: [_jsxs("div", { class: "banner", style: { background: 'var(--success-soft)', color: 'var(--success)' }, children: ["Saved: ", rated, " of 5."] }), _jsxs("details", { children: [_jsx("summary", { style: { cursor: 'pointer' }, children: "Show the transcript" }), _jsx("div", { class: "stack", style: { marginBlockStart: 8 }, children: st.segments.map((g) => _jsx(FaText, { as: "div", children: g.fa })) })] }), _jsx("a", { class: "btn", href: "#/today", children: "Back to Today" })] }))] }));
}
