/** Tools behind the daily habits are never blocked by the 90% pause (docs/core/claude.md, Budget). */
export const ESSENTIAL = ['debrief', 'daftar', 'sara', 'use-it'];
export function isEssential(tool) {
    return ESSENTIAL.includes(tool);
}
