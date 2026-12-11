import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useState } from 'preact/hooks';
import { settings, updateSettings } from '../../ui/state';
import { Recorder } from '../../ui/Recorder';
import { WordAlign } from '../../ui/WordAlign';
import { availableTranscribers, audioDuration } from '../../core/speech';
import { wer } from '../../core/metrics/wer';
import { CLIP_KINDS, pastTests, runTest, saveTest, summarise, summaryMarkdown } from './logic';
const pct = (x) => (x === undefined ? '–' : `${Math.round(x * 100)}%`);
export function TranscribeTest() {
    const providers = availableTranscribers(settings.value);
    const [audio, setAudio] = useState(null);
    const [audioUrl, setAudioUrl] = useState('');
    const [duration, setDuration] = useState();
    const [kind, setKind] = useState('monologue');
    const [name, setName] = useState('');
    const [reference, setReference] = useState('');
    const [hint, setHint] = useState('');
    const [busy, setBusy] = useState(false);
    const [results, setResults] = useState(null);
    const [history, setHistory] = useState([]);
    const [copied, setCopied] = useState(false);
    useEffect(() => { pastTests().then(setHistory); }, []);
    useEffect(() => () => { if (audioUrl)
        URL.revokeObjectURL(audioUrl); }, [audioUrl]);
    const onAudio = async (b) => {
        setAudio(b);
        setResults(null);
        setAudioUrl(URL.createObjectURL(b));
        setDuration(await audioDuration(b));
        if (b instanceof File && !name)
            setName(b.name.replace(/\.[^.]+$/, ''));
    };
    const run = async () => {
        if (!audio)
            return;
        setBusy(true);
        const r = await runTest(audio, providers, reference, hint);
        setResults(r);
        const analysis = { kind, name: name || CLIP_KINDS[kind], durationSec: duration, results: r };
        await saveTest(analysis, reference);
        setHistory(await pastTests());
        setBusy(false);
    };
    const summary = summarise(history);
    const copy = async () => {
        await navigator.clipboard.writeText(summaryMarkdown(summary));
        setCopied(true);
        setTimeout(() => setCopied(false), 2000);
    };
    return (_jsxs(_Fragment, { children: [_jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "Which service hears you best?" }), _jsx("p", { class: "small", style: { margin: 0 }, children: "Fast, colloquial Persian is hard for speech-to-text, and every tool that listens to you depends on it. Run the same clip through each service you have a key for, and compare." }), _jsxs("ol", { class: "small muted", style: { margin: 0, paddingInlineStart: 20 }, children: [_jsx("li", { children: "Record or upload a clip. Aim for 5: two of you talking alone, one chat with your friend, a Majid excerpt and a fast podcast." }), _jsx("li", { children: "Paste what was really said (your friend can write or correct it). Without it you can still compare by eye." }), _jsx("li", { children: "Run, then check the scores. Lower word error rate is better." })] }), providers.length === 0 && (_jsxs("div", { class: "banner", children: ["Add an OpenAI or Azure Speech key, or set up the local bridge, in ", _jsx("a", { href: "#/settings", children: "Settings" }), " first. Two or more make it a real comparison."] })), providers.length > 0 && _jsxs("p", { class: "small muted", style: { margin: 0 }, children: ["Will test: ", providers.map((p) => p.label).join(' · ')] })] }), _jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "1 \u00B7 The clip" }), _jsx(Recorder, { onAudio: onAudio }), audioUrl && _jsx("audio", { controls: true, src: audioUrl, style: { inlineSize: '100%' } }), audio && _jsxs("p", { class: "small muted", style: { margin: 0 }, children: [(audio.size / 1024 / 1024).toFixed(1), " MB", duration ? ` · ${Math.round(duration)} s` : '', ". It is sent only to the services above, and not kept by Bolbol."] }), _jsxs("label", { class: "field", children: ["What is it?", _jsx("select", { value: kind, onChange: (e) => setKind(e.currentTarget.value), children: Object.entries(CLIP_KINDS).map(([k, v]) => _jsx("option", { value: k, children: v })) })] }), _jsxs("label", { class: "field", children: ["Name (optional)", _jsx("input", { type: "text", value: name, onInput: (e) => setName(e.currentTarget.value), placeholder: "e.g. Sunday chat" })] })] }), _jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "2 \u00B7 What was really said" }), _jsx("textarea", { dir: "rtl", lang: "fa", class: "fa", value: reference, onInput: (e) => setReference(e.currentTarget.value), placeholder: "\u0633\u0644\u0627\u0645\u060C \u062E\u0648\u0628\u06CC\u061F \u062F\u06CC\u0631\u0648\u0632 \u0631\u0641\u062A\u0645 \u062E\u0648\u0646\u0647\u200C\u06CC \u0645\u0627\u0645\u0627\u0646\u0645\u2026" }), _jsxs("label", { class: "field", children: ["Names or topic words (optional)", _jsx("input", { type: "text", dir: "auto", value: hint, onInput: (e) => setHint(e.currentTarget.value), placeholder: "Helps OpenAI spell names right" })] }), _jsx("button", { class: "btn", disabled: !audio || busy || providers.length === 0, onClick: run, children: busy ? 'Transcribing…' : `Run ${providers.length || ''} service${providers.length === 1 ? '' : 's'}` })] }), results && (_jsxs("section", { class: "card stack", children: [_jsx("h2", { children: "3 \u00B7 Results" }), results.map((r) => (_jsxs("div", { class: "stack", style: { borderBlockStart: '2px solid var(--line)', paddingBlockStart: 10 }, children: [_jsxs("div", { class: "row", children: [_jsx("b", { class: "grow", children: r.label }), r.wer && _jsxs("span", { class: `pill ${r.wer.wer < 0.2 ? 'ready' : r.wer.wer < 0.4 ? 'next' : 'planned'}`, children: ["WER ", pct(r.wer.wer)] }), _jsxs("span", { class: "small muted", children: [(r.ms / 1000).toFixed(1), " s"] })] }), r.error ? _jsx("div", { class: "error-box", children: r.error }) : (_jsxs(_Fragment, { children: [r.wer ? _jsx(WordAlign, { ops: wer(reference, r.text ?? '').align }) : _jsx("p", { class: "fa", dir: "rtl", lang: "fa", style: { margin: 0 }, children: r.text }), _jsxs("p", { class: "small muted", style: { margin: 0 }, children: [r.wer && `${r.wer.s} wrong, ${r.wer.d} missed, ${r.wer.i} extra of ${r.wer.n} words. `, "Word timings: ", r.words ? 'yes' : 'no', ". Speakers told apart: ", r.speakers > 1 ? `yes (${r.speakers})` : 'no', "."] })] }))] }))), results.some((r) => r.wer) && (_jsxs("p", { class: "small muted", style: { margin: 0 }, children: [_jsx("del", { style: { color: 'var(--pomegranate)' }, children: "struck" }), " = missed, ", _jsx("mark", { style: { background: 'var(--pomegranate-soft)', color: 'var(--pomegranate)' }, children: "marked" }), " = heard wrong, ", _jsx("ins", { style: { color: 'var(--saffron-ink)' }, children: "underlined" }), " = extra. Check whether your own mistakes survived: a service that \"fixes\" your grammar hides exactly what Debrief needs to find."] }))] })), summary.length > 0 && (_jsxs("section", { class: "card stack", children: [_jsxs("h2", { children: ["All your tests (", history.length, " ", history.length === 1 ? "clip" : "clips", ")"] }), _jsxs("table", { class: "small", style: { inlineSize: '100%', borderCollapse: 'collapse' }, children: [_jsx("thead", { children: _jsxs("tr", { style: { textAlign: 'start' }, children: [_jsx("th", { style: { textAlign: 'start' }, children: "Service" }), _jsx("th", { children: "Mean WER" }), _jsx("th", { children: "Word times" }), _jsx("th", { children: "Failed" }), _jsx("th", {})] }) }), _jsx("tbody", { children: summary.map((s) => (_jsxs("tr", { style: { borderBlockStart: '1px solid var(--line)' }, children: [_jsx("td", { children: s.label }), _jsxs("td", { style: { textAlign: 'center' }, children: [pct(s.meanWer), s.scored ? ` (${s.scored})` : ''] }), _jsx("td", { style: { textAlign: 'center' }, children: s.words ? '✓' : '–' }), _jsx("td", { style: { textAlign: 'center' }, children: s.failures }), _jsx("td", { style: { textAlign: 'end' }, children: settings.value.transcriber === s.provider ? _jsx("span", { class: "pill ready", children: "Default" }) : (_jsx("button", { class: "btn ghost small", style: { padding: '4px 10px' }, onClick: () => updateSettings({ transcriber: s.provider }), children: "Use" })) })] }))) })] }), _jsx("button", { class: "btn ghost", onClick: copy, children: copied ? 'Copied' : 'Copy results as a table' }), _jsx("p", { class: "small muted", style: { margin: 0 }, children: "Paste the table into a message to me and I'll record it in the project's decisions (D-05)." })] }))] }));
}
