import { jsx as _jsx } from "preact/jsx-runtime";
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { render } from 'preact';
import { act } from 'preact/test-utils';
import { KeySetup, SetupNudge, keyStatus } from './KeySetup';
import { settings, updateSettings } from '../ui/state';
import { DEFAULT_SETTINGS } from '../core/db/settings';
const flush = () => act(async () => { await new Promise((r) => setTimeout(r, 10)); });
describe('Key setup in Settings', () => {
    let root;
    beforeEach(async () => {
        root = document.createElement('div');
        document.body.append(root);
        await updateSettings({ ...DEFAULT_SETTINGS, keys: {}, keyChecks: {} });
    });
    afterEach(() => { render(null, root); root.remove(); vi.unstubAllGlobals(); });
    it('starts with nothing switched on and the Claude steps open', async () => {
        await act(() => render(_jsx(KeySetup, {}), root));
        expect(root.textContent).toContain('0 of 3 switched on');
        expect(root.querySelector('#key-anthropic details').open).toBe(true);
        expect(root.querySelector('#key-anthropic button').disabled).toBe(true);
    });
    it('pastes an Azure key, tests it, shows Working and makes Azure the transcriber', async () => {
        vi.stubGlobal('fetch', vi.fn(async (u) => (String(u).includes('issueToken') ? new Response('t') : new Response('{"phrases":[]}'))));
        await act(() => render(_jsx(KeySetup, {}), root));
        const input = root.querySelector('#key-azureSpeech input[type=password]');
        input.value = 'azure-key';
        await act(() => { input.dispatchEvent(new Event('input', { bubbles: true })); });
        expect(keyStatus('azureSpeech')).toBe('untested');
        await act(() => { root.querySelector('#key-azureSpeech button').click(); });
        await vi.waitFor(() => expect(keyStatus('azureSpeech')).toBe('ok'));
        await flush();
        expect(root.querySelector('#key-azureSpeech .ok-box').textContent).toMatch(/pauses and speed/);
        expect(settings.value.transcriber).toBe('azure');
    });
    it('clears an old test result when the key changes', async () => {
        await updateSettings({ keys: { anthropic: 'sk-ant-1' }, keyChecks: { anthropic: { ok: true, at: 1, message: 'Working.' } } });
        await act(() => render(_jsx(KeySetup, {}), root));
        expect(keyStatus('anthropic')).toBe('ok');
        const input = root.querySelector('#key-anthropic input');
        input.value = 'sk-ant-2';
        await act(() => { input.dispatchEvent(new Event('input', { bubbles: true })); });
        expect(keyStatus('anthropic')).toBe('untested');
    });
    it('nudges on Today until Claude and Azure both work', async () => {
        await act(() => render(_jsx(SetupNudge, {}), root));
        expect(root.querySelector('a').getAttribute('href')).toBe('#/settings/anthropic');
        await act(async () => {
            await updateSettings({ keys: { anthropic: 'sk-ant-1', azureSpeech: { key: 'k', region: 'uksouth' } },
                keyChecks: { anthropic: { ok: true, at: 1, message: '' }, azureSpeech: { ok: true, at: 1, message: '' } } });
        });
        expect(root.querySelector('a')).toBeNull();
    });
});
