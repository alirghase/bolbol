/** Sortable unique IDs (ULID-style: 10 chars of time, 16 of randomness, Crockford base32). */
const B32 = '0123456789ABCDEFGHJKMNPQRSTVWXYZ';
export function ulid(now = Date.now()) {
    let t = '';
    let n = now;
    for (let i = 0; i < 10; i++) {
        t = B32[n % 32] + t;
        n = Math.floor(n / 32);
    }
    const rnd = crypto.getRandomValues(new Uint8Array(16));
    let r = '';
    for (const b of rnd)
        r += B32[b % 32];
    return t + r;
}
/** Calendar date in the learner's time zone (Europe/London), as YYYY-MM-DD. */
export function londonDate(at = Date.now()) {
    return new Intl.DateTimeFormat('en-CA', { timeZone: 'Europe/London', year: 'numeric', month: '2-digit', day: '2-digit' }).format(at);
}
