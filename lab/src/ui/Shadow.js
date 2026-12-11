import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useRef, useState } from 'preact/hooks';
import { recordMetric } from '../core/db';
import { startRecording } from '../core/speech';
import { Icon } from './Icon';
/**
 * Shadowing for one segment (docs/tools/12-shadow-coach.md, the offline core of it): play the line,
 * say it straight after with the same rhythm, then hear the original and yourself back to back.
 * Nothing leaves the device and nothing is stored; it only counts a rep (`listen.shadowReps`).
 */
export function Shadow({ play, tool }) {
    const rec = useRef(null);
    const [recording, setRecording] = useState(false);
    const [mine, setMine] = useState();
    const [reps, setReps] = useState(0);
    const [err, setErr] = useState('');
    useEffect(() => () => { rec.current?.cancel(); if (mine)
        URL.revokeObjectURL(mine); }, [mine]);
    const start = async () => {
        setErr('');
        try {
            rec.current = await startRecording();
            setRecording(true);
            play(); // say it over / straight after the original
        }
        catch {
            setErr('The microphone is not available. Allow it in your browser to shadow.');
        }
    };
    const stop = async () => {
        const r = rec.current;
        rec.current = null;
        setRecording(false);
        if (!r)
            return;
        const blob = await r.stop();
        setMine(URL.createObjectURL(blob));
        setReps(reps + 1);
        void recordMetric('listen.shadowReps', 1, { tool });
    };
    const hearMine = () => { if (mine)
        void new Audio(mine).play(); };
    return (_jsxs("div", { class: "stack", style: { gap: 8 }, children: [_jsx("div", { class: "small muted", children: "Shadow it: press record, say it with the voice, same rhythm. Then compare. Three reps is a good line." }), _jsxs("div", { class: "row", style: { gap: 8 }, children: [recording
                        ? _jsx("button", { class: "btn danger sm grow", onClick: stop, children: "\u25A0 Stop" })
                        : _jsxs("button", { class: "btn ghost sm grow", onClick: start, children: [_jsx(Icon, { name: "speak", size: 18 }), " ", reps ? `Again (${reps})` : 'Shadow it'] }), mine && !recording && _jsxs(_Fragment, { children: [_jsx("button", { class: "btn ghost sm", onClick: play, children: "Original" }), _jsx("button", { class: "btn ghost sm", onClick: hearMine, children: "Yours" })] })] }), err && _jsx("div", { class: "small", style: { color: 'var(--danger)' }, children: err })] }));
}
