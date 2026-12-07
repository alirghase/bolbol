/**
 * Light, dark or follow the device (design.md §10). Light is the default: the cozy cream look.
 * Stored in localStorage, not Dexie, so it applies before the first paint.
 */
import { signal } from '@preact/signals';

export type Appearance = 'light' | 'dark' | 'auto';
const KEY = 'bolbol.appearance';

function read(): Appearance {
  try {
    const v = localStorage.getItem(KEY);
    return v === 'dark' || v === 'auto' ? v : 'light';
  } catch {
    return 'light';
  }
}

export const appearance = signal<Appearance>(read());

export function applyAppearance(a: Appearance = appearance.value): void {
  document.documentElement.dataset.theme = a;
}

export function setAppearance(a: Appearance): void {
  appearance.value = a;
  try { localStorage.setItem(KEY, a); } catch { /* private mode: still applies for this visit */ }
  applyAppearance(a);
}
