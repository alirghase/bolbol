import { signal } from '@preact/signals';
import { DEFAULT_SETTINGS, loadSettings, saveSettings } from '../core/db';
/** App-wide settings, loaded once from IndexedDB and kept in a signal. */
export const settings = signal(DEFAULT_SETTINGS);
export async function initSettings() {
    settings.value = await loadSettings();
}
let saving = Promise.resolve();
/** Update the signal at once (so quick successive edits build on each other), then persist in order. */
export async function updateSettings(patch) {
    settings.value = { ...settings.value, ...patch };
    const snapshot = settings.value;
    saving = saving.then(() => saveSettings(snapshot));
    await saving;
}
