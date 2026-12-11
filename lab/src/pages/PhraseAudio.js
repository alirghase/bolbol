import { jsx as _jsx, jsxs as _jsxs } from "preact/jsx-runtime";
import { useEffect, useState } from 'preact/hooks';
import { loadP1000 } from '../core/srs/p1000';
import { isCore } from '../core/srs/p1000-stats';
import { cachedPhraseIds, downloadPhraseAudio } from '../core/speech/phrase-audio';
import { settings } from '../ui/state';
/**
 * Me → Phrases: put a voice on every core phrase for review outdoors, with no signal. Needs the Azure
 * key (free tier); once downloaded, the Phrases screen plays from the device.
 */
export function PhraseAudio() {
    const [have, setHave] = useState(null);
    const [total, setTotal] = useState(0);
    const [job, setJob] = useState(null);
    const [busy, setBusy] = useState(false);
    const count = async () => {
        const [ids, ps] = await Promise.all([cachedPhraseIds(), loadP1000()]);
        const core = ps.filter((p) => isCore(p.id));
        setTotal(core.length);
        setHave(core.filter((p) => ids.has(p.id)).length);
        return core;
    };
    useEffect(() => { count().catch(() => setHave(0)); }, []);
    const go = async () => {
        setBusy(true);
        try {
            const core = await count();
            const r = await downloadPhraseAudio(core, settings.value.keys.azureSpeech, setJob);
            setJob(r);
            await count();
        }
        finally {
            setBusy(false);
        }
    };
    if (have === null)
        return null;
    const all = total > 0 && have >= total;
    return (_jsxs("div", { class: "stack", style: { gap: 6 }, children: [_jsxs("div", { class: "row", style: { justifyContent: 'space-between', alignItems: 'baseline' }, children: [_jsxs("span", { class: "small", children: [_jsx("b", { children: "Offline audio:" }), " ", have, " of ", total, " core phrases"] }), !all && _jsx("button", { class: "btn ghost sm", onClick: go, disabled: busy, children: busy ? 'Downloading…' : have ? 'Get the rest' : 'Download' })] }), busy && job && _jsxs("div", { class: "small muted", children: [job.done, " of ", job.total, "\u2026"] }), job?.error && _jsxs("div", { class: "small", style: { color: 'var(--danger)' }, children: [job.error, " ", _jsx("a", { href: "#/settings/azureSpeech", children: "Settings" })] }), !all && !busy && !job?.error && _jsx("div", { class: "small faint", children: "So the Phrases screen speaks every core phrase with no signal (about 15 MB, uses your free Azure voice)." })] }));
}
