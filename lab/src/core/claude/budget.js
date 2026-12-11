import { db } from '../db/schema';
/**
 * The API budget follows the Max plan's credit cycle: $100 renewing on the 26th, so the
 * budget month runs 26th → 25th (docs/core/claude.md, Budget). Times are UK local.
 */
export function cycleStart(now, cycleDay = 26) {
    const y = now.getFullYear();
    const m = now.getMonth();
    const start = new Date(y, m, cycleDay);
    return now >= start ? start : new Date(y, m - 1, cycleDay);
}
export function cycleEnd(now, cycleDay = 26) {
    const s = cycleStart(now, cycleDay);
    return new Date(s.getFullYear(), s.getMonth() + 1, cycleDay);
}
/** Month-to-date spend from apiLog, the 70% warning and 90% pause levels, and a straight-line forecast. */
export async function spendThisCycle(budgetUsd = 100, cycleDay = 26, now = new Date()) {
    const start = cycleStart(now, cycleDay);
    const end = cycleEnd(now, cycleDay);
    const rows = await db.apiLog.where('at').aboveOrEqual(start.getTime()).toArray();
    const usd = rows.reduce((s, r) => s + r.costUsd, 0);
    const elapsed = Math.max(1, now.getTime() - start.getTime());
    const forecastUsd = (usd * (end.getTime() - start.getTime())) / elapsed;
    const share = usd / budgetUsd;
    return { usd, share, level: share >= 0.9 ? 'pause' : share >= 0.7 ? 'warn' : 'ok', forecastUsd };
}
/** One tool's spend this credit cycle, for a tool with its own cap (Sara Voice, settings.saraCapUsd). */
export async function toolSpendThisCycle(tool, cycleDay = 26, now = new Date()) {
    const start = cycleStart(now, cycleDay).getTime();
    const rows = await db.apiLog.where('at').aboveOrEqual(start).toArray();
    return rows.filter((r) => r.tool === tool).reduce((s, r) => s + r.costUsd, 0);
}
