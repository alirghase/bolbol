import { jsx as _jsx, jsxs as _jsxs } from "preact/jsx-runtime";
import { useEffect, useRef } from 'preact/hooks';
import { familyOf, nextStep } from '../core/milestones/defs';
import { Bird } from './Bird';
import { FaText } from './FaText';
import { celebrations, dismissCelebration, measures } from './milestones';
import { settings } from './state';
/**
 * The milestone celebration: a warm sheet with the bolbol, «آفرین!», what you reached and what's
 * next. One at a time; a small burst plays once (none with reduced motion). design.md §6, Celebration.
 */
export function Celebrate() {
    const step = celebrations.value[0];
    const btn = useRef(null);
    useEffect(() => {
        if (!step)
            return;
        // Focus the button for keyboard and screen-reader users without drawing a ring for touch.
        btn.current?.focus({ focusVisible: false });
        const onKey = (e) => { if (e.key === 'Escape')
            dismissCelebration(); };
        addEventListener('keydown', onKey);
        return () => removeEventListener('keydown', onKey);
    }, [step?.id]);
    if (!step)
        return null;
    const more = celebrations.value.length - 1;
    const m = measures.value;
    const next = m ? nextStep(step.family, m, settings.value.milestones?.reached ?? {}) : undefined;
    return (_jsx("div", { class: "celebrate", onClick: (e) => { if (e.target === e.currentTarget)
            dismissCelebration(); }, children: _jsxs("div", { class: "celebrate-card", role: "dialog", "aria-modal": "true", "aria-labelledby": "celebrate-title", children: [_jsxs("div", { class: "burst", "aria-hidden": "true", children: [Array.from({ length: 10 }, (_, i) => _jsx("i", { style: { '--a': `${i * 36}deg` } }, i)), _jsx(Bird, { size: 76 })] }), _jsxs("div", { class: "overline", children: ["Milestone \u00B7 ", familyOf(step.family).name] }), _jsx(FaText, { class: "cheer", children: "\u0622\u0641\u0631\u06CC\u0646!" }), _jsx("h2", { id: "celebrate-title", children: step.title }), _jsx("p", { class: "muted", style: { margin: 0 }, children: step.line }), step.passMark && _jsxs("span", { class: "pill next", children: ["Pass mark for ", step.passMark] }), next && _jsxs("p", { class: "small faint", style: { margin: 0 }, children: ["Next: ", next.step.title] }), _jsxs("div", { class: "stack", style: { inlineSize: '100%', marginBlockStart: 6 }, children: [_jsx("button", { ref: btn, class: "btn", onClick: dismissCelebration, children: more ? `Lovely · ${more} more` : 'Lovely' }), !more && _jsx("a", { class: "btn ghost", href: "#/milestones", onClick: dismissCelebration, children: "All milestones" })] })] }, step.id) }));
}
