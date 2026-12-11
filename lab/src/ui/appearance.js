/**
 * Light, dark or follow the device (design.md §10). Light is the default: the cozy cream look.
 * Stored in localStorage, not Dexie, so it applies before the first paint.
 */
import { signal } from '@preact/signals';
const KEY = 'bolbol.appearance';
function read() {
    try {
        const v = localStorage.getItem(KEY);
        return v === 'dark' || v === 'auto' ? v : 'light';
    }
    catch {
        return 'light';
    }
}
export const appearance = signal(read());
export function applyAppearance(a = appearance.value) {
    document.documentElement.dataset.theme = a;
}
export function setAppearance(a) {
    appearance.value = a;
    try {
        localStorage.setItem(KEY, a);
    }
    catch { /* private mode: still applies for this visit */ }
    applyAppearance(a);
}
