import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useRef, useState } from 'preact/hooks';
import { dueCards, gradeCard } from '../core/srs/review';
import { clipBlob } from '../core/speech/audio-store';
import { FaText } from './FaText';
import { Icon } from './Icon';
import { useSegmentPlayer } from './player';
import { settings } from './state';
const GRADES = [
    { g: 1, label: 'Again' }, { g: 2, label: 'Hard' }, { g: 3, label: 'Good' }, { g: 4, label: 'Easy' },
];
/**
 * Review of listening cards: hear the segment first (exactly its time range of the stored
 * audio, Clip Miner acceptance 5), say what it was, then see it and grade.
 */
export function ListenReview({ tool, back }) {
    const [queue, setQueue] = useState(null);
    const [shown, setShown] = useState(false);
    const [done, setDone] = useState(0);
    const [blob, setBlob] = useState();
    const [busy, setBusy] = useState(false);
    const t0 = useRef(Date.now());
    const player = useSegmentPlayer(blob);
    useEffect(() => { dueCards(tool).then(setQueue); }, [tool]);
    const c = queue?.[0];
    useEffect(() => {
        setShown(false);
        t0.current = Date.now();
        setBlob(undefined);
        if (c?.clip)
            clipBlob(c.clip).then(setBlob);
    }, [c?.id]);
    useEffect(() => { if (player.ready && c?.clip)
        player.play(c.clip.start ?? 0, c.clip.end); }, [player.ready]);
    if (!queue)
        return _jsx("p", { class: "muted", children: "Loading\u2026" });
    if (!c) {
        return (_jsxs("section", { class: "card stack", children: [_jsx("h2", { style: { margin: 0 }, children: done ? `${done} reviewed` : 'Nothing due' }), _jsx("a", { class: "btn", href: back, children: "Back" })] }));
    }
    const grade = async (g) => {
        setBusy(true);
        await gradeCard(c, g, Date.now() - t0.current, tool);
        setDone(done + 1);
        setQueue(queue.slice(1));
        setBusy(false);
    };
    const play = () => c.clip && player.play(c.clip.start ?? 0, c.clip.end);
    return (_jsxs(_Fragment, { children: [_jsxs("div", { class: "row small muted", style: { justifyContent: 'space-between' }, children: [_jsxs("span", { children: [queue.length, " to go"] }), _jsxs("span", { children: [done, " done"] })] }), _jsxs("section", { class: "card stack", children: [c.clip ? (_jsxs("button", { class: "btn ghost", onClick: play, disabled: !player.ready, children: [_jsx(Icon, { name: "play", size: 20 }), " ", blob ? 'Play again' : 'Audio missing on this device'] })) : _jsx("div", { class: "small muted", children: "No audio for this card." }), !shown ? (_jsxs(_Fragment, { children: [_jsx("p", { class: "muted", style: { margin: 0 }, children: "Say what you heard, out loud, then check." }), _jsx("button", { class: "btn", onClick: () => setShown(true), children: "Show" })] })) : (_jsxs(_Fragment, { children: [_jsx(FaText, { as: "p", class: "listen-fa", children: c.fa }), _jsx("div", { class: "muted", children: c.en }), c.note && _jsx("div", { class: "small", children: c.note }), settings.value.showFinglish && c.tr && _jsx("div", { class: "small muted", children: _jsx("i", { children: c.tr }) }), _jsx("div", { class: "row", style: { gap: 6 }, children: GRADES.map((x) => (_jsx("button", { class: `btn${x.g === 3 ? '' : ' ghost'} grow`, style: { paddingInline: 4 }, disabled: busy, onClick: () => grade(x.g), children: x.label }))) })] }))] }), c.source.url && _jsxs("a", { class: "small", href: c.source.url, target: "_blank", rel: "noopener", children: ["From: ", c.source.note ?? 'the original'] })] }));
}
