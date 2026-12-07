import { signal } from '@preact/signals';
import { DEFAULT_SETTINGS, loadSettings, saveSettings, type Settings } from '../core/db';

/** App-wide settings, loaded once from IndexedDB and kept in a signal. */
export const settings = signal<Settings>(DEFAULT_SETTINGS);

export async function initSettings(): Promise<void> {
  settings.value = await loadSettings();
}

let saving: Promise<unknown> = Promise.resolve();

/** Update the signal at once (so quick successive edits build on each other), then persist in order. */
export async function updateSettings(patch: Partial<Settings>): Promise<void> {
  settings.value = { ...settings.value, ...patch };
  const snapshot = settings.value;
  saving = saving.then(() => saveSettings(snapshot));
  await saving;
}
