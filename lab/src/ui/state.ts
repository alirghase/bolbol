import { signal } from '@preact/signals';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from '../core/db';

/** App-wide settings, loaded once from IndexedDB and kept in a signal. */
export const settings = signal<Settings>(DEFAULT_SETTINGS);

export async function initSettings(): Promise<void> {
  settings.value = await loadSettings();
}

export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  settings.value = await saveSettings(patch);
}
