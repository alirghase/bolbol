import { jsx as _jsx, jsxs as _jsxs, Fragment as _Fragment } from "preact/jsx-runtime";
import { useEffect, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { localGloss, lookupOne, translateSentence, sentenceCard, saveSentenceCard } from '../core/read';
import { spokenOf, splitWord } from '../core/fa';
import { markKnown } from '../core/srs/vocab';
import { settings } from './state';
import { FaText } from './FaText';
import { Icon } from './Icon';
import { hear } from './speak';
/**
 * Tap a word → its meaning in context, vowels, Finglish, parts, ezafe, notes for Arabic readers and
 * the spoken form; hear it, save the sentence (both registers) or mark the word known.
 */
export function GlossSheet({ word, ctx, prefetched, onClose, onKnown }) {
    const [g, setG] = useState(prefetched);
    const [loading, setLoading] = useState(!prefetched);
    const [error, setError] = useState();
    const [tr, setTr] = useState(settings.value.showFinglish);
    const [sent, setSent] = useState();
    const [sentBusy, setSentBusy] = useState(false);
    const [saved, setSaved] = useState();
    const hasKey = !!settings.value.keys.anthropic;
    const load = async () => {
        setError(undefined);
        let got = prefetched ?? (await localGloss(word));
        setG(got);
        setLoading(!got);
        // The glossary has the meaning only: ask Claude for vowels, Finglish and ezafe when we can.
        if ((!got || got.from === 'glossary') && hasKey && navigator.onLine) {
            setLoading(true);
            try {
                got = await lookupOne(word, ctx.sentence, settings.value, ctx.tool);
                setG(got);
            }
            catch (e) {
                if (!got)
                    setError(e instanceof Error ? e.message : String(e));
            }
        }
        setLoading(false);
    };
    useEffect(() => { setSent(undefined); setSaved(undefined); setG(prefetched); load(); }, [word.id]);
    useEffect(() => {
        const esc = (e) => e.key === 'Escape' && onClose();
        addEventListener('keydown', esc);
        return () => removeEventListener('keydown', esc);
    }, []);
    const split = splitWord(word.text, (k) => !!ctx.lex?.has(k));
    const spoken = spokenOf(word.text, ctx.lex);
    const whole = async () => {
        setSentBusy(true);
        try {
            setSent(await translateSentence(ctx.sentence, settings.value, ctx.tool));
        }
        catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
        setSentBusy(false);
    };
    const save = async () => {
        setSentBusy(true);
        try {
            const s = sent ?? (await translateSentence(ctx.sentence, settings.value, ctx.tool));
            setSent(s);
            const card = sentenceCard({ ...s, original: ctx.sentence }, { tool: ctx.tool, ...(ctx.url ? { url: ctx.url } : {}), ...(ctx.title ? { title: ctx.title } : {}), ...(ctx.sessionId ? { sessionId: ctx.sessionId } : {}), word: { form: word.text, ...(g?.gloss ? { gloss: g.gloss } : {}) } });
            setSaved((await saveSentenceCard(card)) === 'saved' ? 'Saved: a sentence card with both registers.' : 'This sentence is already a card.');
        }
        catch (e) {
            setError(e instanceof Error ? e.message : String(e));
        }
        setSentBusy(false);
    };
    const known = async () => {
        await markKnown([{ form: word.text, key: word.key }]);
        onKnown?.(word);
        onClose();
    };
    // Rendered into <body> so it sits above the nav dock (main's animation makes its own stacking context).
    return createPortal(_jsxs(_Fragment, { children: [_jsx("div", { class: "sheet-backdrop", onClick: onClose }), _jsxs("section", { class: "sheet", role: "dialog", "aria-label": `Meaning of ${word.text}`, children: [_jsx("div", { class: "sheet-grip", "aria-hidden": "true" }), _jsxs("div", { class: "row", style: { alignItems: 'flex-start' }, children: [_jsxs("div", { class: "grow", children: [_jsx(FaText, { as: "div", class: "sheet-word", children: g?.vowelled || word.text }), g?.vowelled && g.vowelled !== word.text && _jsxs("div", { class: "small faint", children: ["as written: ", _jsx(FaText, { children: word.text })] })] }), _jsx("button", { class: "icon-btn", "aria-label": "Close", onClick: onClose, children: _jsx(Icon, { name: "close" }) })] }), loading && !g ? _jsx("div", { class: "muted", children: "Looking it up\u2026" }) : g ? (_jsxs(_Fragment, { children: [_jsx("div", { class: "sheet-gloss", children: g.gloss }), g.tr && (tr ? _jsx("div", { class: "finglish", children: g.tr }) : _jsx("button", { class: "link-btn small", onClick: () => setTr(true), children: "Show Finglish" }))] })) : (_jsx("div", { class: "small muted", children: error ?? (hasKey ? "You're offline. The meaning comes when you're back online." : _jsxs(_Fragment, { children: ["Not in your word list yet. ", _jsx("a", { href: "#/settings", children: "Add your Anthropic key" }), " to look up any word (about $0.001 each)."] })) })), error && g && _jsx("div", { class: "error-box", children: error }), _jsxs("div", { class: "sheet-facts", children: [split.parts.length > 1 && (_jsxs("div", { children: [_jsx("span", { class: "faint small", children: "Parts" }), " ", _jsx(FaText, { children: split.parts.join(' + ') }), split.labels.length > 0 && _jsxs("span", { class: "small muted", children: [" \u00B7 ", split.labels.join(', ')] })] })), (g?.lemma || split.verb) && (g?.lemma ?? split.lemma) !== word.text && (_jsxs("div", { children: [_jsx("span", { class: "faint small", children: "Dictionary form" }), " ", _jsx(FaText, { children: g?.lemma ?? split.lemma }), split.verb && _jsxs("span", { class: "small muted", children: [" \u00B7 ", split.verb.en] })] })), g?.ezafe && _jsxs("div", { children: [_jsx("span", { class: "faint small", children: "Ezafe here" }), " ", _jsxs(FaText, { children: [word.text, "\u0650"] }), " ", _jsx("span", { class: "small muted", children: "(\u2011e: \u201C\u2026 of \u2026\u201D)" })] }), spoken && _jsxs("div", { children: [_jsx("span", { class: "faint small", children: "In speech" }), " ", _jsx(FaText, { children: spoken })] }), g?.note && _jsxs("div", { class: "small", children: [_jsx("span", { class: "faint", children: "For Arabic readers" }), " \u00B7 ", g.note] })] }), sent && (_jsxs("div", { class: "rule-card", style: { '--c': 'var(--accent)' }, children: [_jsx("div", { children: sent.en }), _jsxs("div", { class: "small", children: [_jsx("span", { class: "faint", children: "Spoken" }), " ", _jsx(FaText, { children: sent.spoken })] }), sent.formal !== sent.spoken && _jsxs("div", { class: "small", children: [_jsx("span", { class: "faint", children: "Written" }), " ", _jsx(FaText, { children: sent.formal })] }), (tr || settings.value.showFinglish) && _jsx("div", { class: "finglish", children: sent.tr })] })), saved && _jsx("div", { class: "small", style: { color: 'var(--success)' }, children: saved }), _jsxs("div", { class: "row", style: { gap: 8 }, children: [_jsx("button", { class: "btn ghost sm", onClick: () => hear(word.text), children: "Hear" }), _jsx("button", { class: "btn ghost sm", onClick: () => hear(ctx.sentence, 0.85), children: "Hear sentence" }), !sent && hasKey && _jsx("button", { class: "btn ghost sm", disabled: sentBusy, onClick: whole, children: sentBusy ? '…' : 'Whole sentence' })] }), _jsxs("div", { class: "row", style: { gap: 8 }, children: [_jsx("button", { class: "btn grow", disabled: sentBusy || !hasKey || !!saved, onClick: save, children: "Save sentence" }), _jsx("button", { class: "btn ghost", onClick: known, children: "I know it" })] })] })] }), document.body);
}
