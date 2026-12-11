/**
 * "Never miss twice" streak: a day counts when at least one habit was done; one missed day
 * between counted days is forgiven, two in a row end the streak. Today doesn't break it
 * before it's over.
 */
export function streak(doneDates, today) {
    const done = new Set(doneDates);
    const step = (d) => {
        const t = new Date(`${d}T12:00:00Z`);
        t.setUTCDate(t.getUTCDate() - 1);
        return t.toISOString().slice(0, 10);
    };
    let d = today;
    let days = 0;
    let misses = 0;
    if (!done.has(d))
        d = step(d); // today isn't over yet
    const missedYesterday = !done.has(step(today));
    for (let i = 0; i < 3660; i++) {
        if (done.has(d)) {
            days++;
            misses = 0;
        }
        else if (++misses >= 2)
            break;
        d = step(d);
    }
    return { days, missedYesterday };
}
/** The last n dates up to today, oldest first (YYYY-MM-DD). */
export function lastDates(today, n) {
    const out = [];
    const t = new Date(`${today}T12:00:00Z`);
    for (let i = 0; i < n; i++) {
        out.unshift(t.toISOString().slice(0, 10));
        t.setUTCDate(t.getUTCDate() - 1);
    }
    return out;
}
