import { weekFor } from './plan';
export const FOCUS_ERRORS = [
    { id: 'subjunctive', label: 'Subjunctive after می‌خوام، می‌تونم، باید', types: ['verb.subjunctive'], week: 1 },
    { id: 'ezafe', label: 'Ezafe order', types: ['ezafe.missing', 'ezafe.extra'], week: 2 },
    { id: 'place', label: 'Where you are: تو, not به', types: ['preposition'], week: 4 },
    { id: 'taarof', label: 'Taarof set phrases', types: ['pragmatics.taarof'], week: 11 },
    { id: 'english', label: 'Switching to English', types: ['lexical.english-fallback'] },
];
const DAY = 86_400_000;
/** Errors of each focus type in the last `days` days and the `days` before that. Disputed rows don't count. */
export function focusCounts(errors, now, days = 14) {
    const cut = now - days * DAY;
    const start = now - 2 * days * DAY;
    return FOCUS_ERRORS.map((f) => {
        const mine = errors.filter((e) => !e.disputed && f.types.includes(e.type) && e.at <= now);
        return { ...f, recent: mine.filter((e) => e.at > cut).length, before: mine.filter((e) => e.at > start && e.at <= cut).length };
    });
}
/**
 * What the correcting tools (Sara, Debrief, Daftar, Fluency Mirror) should press on: the learner's own
 * Settings choice if they set one, otherwise this week's structure from the plan plus the exam's errors.
 * Goes into <weekly_focus> / <learner_context>, which every prompt already reads.
 */
export function focusFor(date, override = []) {
    if (override.length)
        return [...override];
    const w = weekFor(date);
    const out = [];
    if (w && !w.upcoming)
        out.push(`this week's structure: ${w.week.title} (${w.week.drill.what} e.g. ${w.week.drill.spoken})`);
    for (const f of FOCUS_ERRORS)
        out.push(`${f.types.join('/')}: ${f.label}`);
    return out;
}
