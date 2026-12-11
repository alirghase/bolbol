import { DefaultScheduler, Rating } from 'ts-fsrs';
let scheduler;
function get() {
    scheduler ??= DefaultScheduler({
        version: 'FSRS-6',
        desiredRetention: 0.9,
        enableShortTerm: true,
        learningSteps: ['1m', '10m'],
        relearningSteps: ['10m'],
        enableFuzz: true,
        maximumInterval: 365,
    });
    return scheduler;
}
const DATE_FIELDS = ['dueAt', 'lastReviewAt'];
function toStored(c) {
    const out = { due: 0, stability: 0, difficulty: 0, state: 0, reps: 0, lapses: 0 };
    for (const [k, v] of Object.entries(c))
        out[k] = v instanceof Date ? v.getTime() : v;
    out.due = c.dueAt.getTime();
    if (c.lastReviewAt)
        out.lastReview = c.lastReviewAt.getTime();
    out.state = Number(c.state);
    return out;
}
function fromStored(s) {
    const c = { ...s };
    for (const k of DATE_FIELDS) {
        const v = s[k];
        c[k] = typeof v === 'number' ? new Date(v) : v ?? null;
    }
    if (!(c.dueAt instanceof Date))
        c.dueAt = new Date(s.due);
    delete c.due;
    delete c.lastReview;
    // Stored shape is our own serialisation of a ts-fsrs card, so this cast is safe.
    return c;
}
/** A brand-new FSRS state, due now. */
export async function fsrsNew(now = Date.now()) {
    const s = await get();
    return toStored(s.newCard({ now: new Date(now) }));
}
/** Has this stored state ever gone through the scheduler (cards made before D-16 have not)? */
export function isScheduled(s) {
    return 'dueAt' in s;
}
/** Apply one review. Old placeholder states (newFsrs in cards.ts) are upgraded first. */
export async function fsrsReview(state, grade, now = Date.now()) {
    const s = await get();
    const card = isScheduled(state) ? fromStored(state) : s.newCard({ now: new Date(now) });
    const rating = [Rating.Again, Rating.Hard, Rating.Good, Rating.Easy][grade - 1];
    const r = s.review({ card, grade: rating, now: new Date(now) });
    return toStored(r.card);
}
