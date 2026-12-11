import { jsxs as _jsxs, jsx as _jsx, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useMemo, useState } from 'preact/hooks';
import { key } from '../core/fa';
import { MISS_TAGS, check } from '../core/listen/drill';
import { FaText } from './FaText';
import { Icon } from './Icon';
import { WordAlign } from './WordAlign';
import { Shadow } from './Shadow';
import { settings } from './state';
/**
 * The listening drill shared by Clip Miner and Graded Listening (docs/tools/07-clip-miner.md,
 * User flow 3): play a segment, type what you hear (or just say how it went), reveal the word
 * diff, tag each miss in one tap, tap words for glosses, star a segment to make a card.
 */
export function SegmentDrill(props) {
    const { segments, player, known, glosses, results } = props;
    const at = Math.min(results.length, segments.length - 1);
    const seg = segments[at];
    const [typed, setTyped] = useState('');
    const [loop, setLoop] = useState(false);
    const [shown, setShown] = useState();
    const [align, setAlign] = useState();
    const [word, setWord] = useState();
    useEffect(() => {
        setTyped('');
        setShown(undefined);
        setAlign(undefined);
        setWord(undefined);
        if (player.ready)
            player.play(seg.start, seg.end, loop);
    }, [at, player.ready]);
    const play = () => player.play(seg.start, seg.end, loop);
    const reveal = () => {
        const c = check(seg.fa, typed, known);
        setAlign(c.align);
        setShown({ i: at, mode: 'typed', typed, s: c.s, d: c.d, ins: c.ins, n: c.n, misses: c.misses, starred: false });
    };
    const quick = (q) => setShown({ i: at, mode: 'quick', quick: q, s: 0, d: 0, ins: 0, n: 0, misses: [], starred: false });
    const tag = (k, t) => shown && setShown({ ...shown, misses: shown.misses.map((m) => (m.key === k ? { ...m, tag: t } : m)) });
    const [saving, setSaving] = useState(false);
    const next = async () => {
        if (!shown || saving)
            return;
        player.stop();
        setSaving(true);
        await props.onResult(shown); // saved before the summary reads it
        setSaving(false);
        if (at + 1 >= segments.length)
            props.onDone();
    };
    const words = useMemo(() => seg.fa.split(/\s+/).filter(Boolean), [seg.fa]);
    const g = word ? glosses?.get(key(word)) : undefined;
    return (_jsxs(_Fragment, { children: [_jsxs("div", { class: "row small muted", style: { justifyContent: 'space-between' }, children: [_jsxs("span", { children: ["Segment ", at + 1, " of ", segments.length] }), _jsxs("span", { children: [(seg.end - seg.start).toFixed(0), " s"] })] }), _jsx("div", { style: { blockSize: 6, borderRadius: 3, background: 'var(--hairline)' }, children: _jsx("div", { style: { blockSize: 6, borderRadius: 3, background: 'var(--accent)', inlineSize: `${(100 * results.length) / segments.length}%` } }) }), _jsxs("section", { class: "card stack", children: [_jsxs("div", { class: "row", style: { gap: 8, flexWrap: 'nowrap' }, children: [_jsxs("button", { class: "btn ghost grow", onClick: play, disabled: !player.ready, "aria-label": "Play this segment", children: [_jsx(Icon, { name: "play", size: 20 }), " ", player.playing ? 'Playing…' : 'Play'] }), _jsx("button", { class: "btn ghost sm", "aria-pressed": loop, onClick: () => { setLoop(!loop); player.play(seg.start, seg.end, !loop); }, style: loop ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : undefined, children: "Loop" })] }), _jsx("div", { class: "seg", role: "tablist", "aria-label": "Speed", children: [0.75, 1].map((r) => (_jsx("button", { role: "tab", "aria-selected": player.rate === r, onClick: () => player.setRate(r), children: r === 1 ? 'Full speed' : '0.75×' }))) }), !shown ? (_jsxs(_Fragment, { children: [_jsx("textarea", { dir: "rtl", lang: "fa", class: "fa", style: { minBlockSize: 90 }, placeholder: "\u0647\u0631\u0686\u06CC \u0634\u0646\u06CC\u062F\u06CC \u0628\u0646\u0648\u06CC\u0633\u2026", value: typed, onInput: (e) => setTyped(e.currentTarget.value) }), _jsx("button", { class: "btn", onClick: reveal, disabled: !typed.trim(), children: "Check" }), _jsx("div", { class: "small muted", children: "Or, without typing:" }), _jsxs("div", { class: "row", style: { gap: 8 }, children: [_jsx("button", { class: "btn ghost sm grow", onClick: () => quick('got'), children: "Got it" }), _jsx("button", { class: "btn ghost sm grow", onClick: () => quick('partly'), children: "Partly" }), _jsx("button", { class: "btn ghost sm grow", onClick: () => quick('lost'), children: "Lost" })] })] })) : (_jsxs(_Fragment, { children: [align && shown.n > 0 && (_jsxs("div", { class: "stack", style: { gap: 4 }, children: [_jsxs("div", { class: "small muted", children: ["What you typed, against what was said (", shown.n - shown.s - shown.d, " of ", shown.n, " words heard)"] }), _jsx(WordAlign, { ops: align })] })), _jsxs("div", { class: "stack", style: { gap: 4 }, children: [_jsx("div", { class: "small muted", children: "What was said. Tap a word for its meaning." }), _jsx(FaText, { as: "p", class: "listen-fa", children: words.map((w, j) => (_jsxs(_Fragment, { children: [j ? ' ' : '', _jsx("button", { class: "word", "aria-pressed": word === w, onClick: () => setWord(word === w ? undefined : w), children: w })] }))) }), word && (_jsxs("div", { class: "banner", style: { background: 'var(--accent-soft)', color: 'var(--ink)' }, children: [_jsx(FaText, { children: word }), ' ', g ? _jsxs(_Fragment, { children: ["= ", g.gloss, settings.value.showFinglish && g.tr ? _jsxs("i", { class: "muted", children: [" (", g.tr, ")"] }) : null] }) : _jsx("span", { class: "muted", children: "no gloss: you probably know this one" })] })), seg.en && _jsx("div", { class: "muted", children: seg.en })] }), shown.misses.length > 0 && (_jsxs("div", { class: "stack", style: { gap: 10 }, children: [_jsx("div", { class: "small muted", children: "Why did you miss each word? One tap each." }), shown.misses.map((m) => (_jsxs("div", { class: "stack", style: { gap: 6 }, children: [_jsx(FaText, { as: "div", style: { fontWeight: 700 }, children: m.form }), _jsx("div", { class: "seg", role: "radiogroup", "aria-label": `Why you missed ${m.form}`, children: MISS_TAGS.map((t) => (_jsx("button", { role: "radio", "aria-selected": m.tag === t.id, title: t.hint, onClick: () => tag(m.key, t.id), children: t.label }))) })] })))] })), _jsx(Shadow, { play: () => player.play(seg.start, seg.end, false), tool: props.tool ?? 'listening' }, at), _jsx("button", { class: "btn ghost", "aria-pressed": shown.starred, onClick: () => setShown({ ...shown, starred: !shown.starred }), style: shown.starred ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : undefined, children: shown.starred ? 'Will become a card' : 'Make this a card' }), _jsx("button", { class: "btn", onClick: next, disabled: saving, children: at + 1 >= segments.length ? 'Finish' : 'Next segment' })] }))] })] }));
}
