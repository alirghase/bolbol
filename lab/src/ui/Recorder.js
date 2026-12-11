import { jsxs as _jsxs, Fragment as _Fragment, jsx as _jsx } from "preact/jsx-runtime";
import { useEffect, useRef, useState } from 'preact/hooks';
import { startRecording } from '../core/speech';
const ACCEPT = 'audio/*,.m4a,.mp3,.wav,.webm,.ogg,.opus,.aac';
function mmss(sec) {
    return `${Math.floor(sec / 60)}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}
/** Record in the app or upload a file. On iPhone, long calls are best recorded elsewhere and uploaded. */
export function Recorder({ onAudio, uploadLabel = 'Upload a recording', markable = false }) {
    const marks = useRef([]);
    const rec = useRef(null);
    const [elapsed, setElapsed] = useState(0);
    const [level, setLevel] = useState(0);
    const [recording, setRecording] = useState(false);
    const [err, setErr] = useState('');
    useEffect(() => {
        if (!recording)
            return;
        const t0 = Date.now();
        const id = setInterval(() => {
            setElapsed((Date.now() - t0) / 1000);
            setLevel(rec.current?.level() ?? 0);
        }, 100);
        return () => clearInterval(id);
    }, [recording]);
    useEffect(() => () => rec.current?.cancel(), []);
    const start = async () => {
        setErr('');
        try {
            rec.current = await startRecording();
            marks.current = [];
            setElapsed(0);
            setRecording(true);
        }
        catch {
            setErr('The microphone is not available. Allow it in your browser, or upload a file instead.');
        }
    };
    const stop = async () => {
        const r = rec.current;
        rec.current = null;
        setRecording(false);
        if (r)
            onAudio(await r.stop(), marks.current);
    };
    return (_jsxs("div", { class: "stack", children: [_jsxs("div", { class: "row", children: [recording ? (_jsxs(_Fragment, { children: [_jsxs("button", { class: "btn danger", onClick: stop, children: ["\u25A0 Stop \u00B7 ", mmss(elapsed)] }), markable && (_jsxs("button", { class: "btn ghost", onClick: () => { marks.current.push(elapsed); navigator.vibrate?.(30); }, title: "Mark a moment you couldn't say something", children: ["Mark", marks.current.length ? ` (${marks.current.length})` : ''] }))] })) : (_jsx("button", { class: "btn danger", onClick: start, children: "\u25CF Record" })), _jsxs("label", { class: "btn ghost", children: [uploadLabel, _jsx("input", { type: "file", accept: ACCEPT, hidden: true, onChange: (e) => {
                                    const f = e.currentTarget.files?.[0];
                                    if (f)
                                        onAudio(f, []);
                                    e.currentTarget.value = '';
                                } })] })] }), recording && (_jsx("div", { "aria-hidden": "true", style: { blockSize: 8, borderRadius: 8, background: 'var(--soft)', overflow: 'hidden' }, children: _jsx("div", { style: { blockSize: '100%', inlineSize: `${Math.min(100, level * 180)}%`, background: 'var(--pomegranate)', transition: 'inline-size 80ms' } }) })), err && _jsx("div", { class: "error-box", children: err })] }));
}
