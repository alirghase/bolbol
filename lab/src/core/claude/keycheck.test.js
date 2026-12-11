import { afterEach, describe, expect, it, vi } from 'vitest';
import { checkAnthropicKey } from './client';
import { db } from '../db/schema';
const json = (status, body) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json', 'request-id': 'req_test' } });
const err = (status, type, message) => json(status, { type: 'error', error: { type, message } });
const msg = { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-haiku-5-5', content: [{ type: 'text', text: 'سلام' }],
    stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 20, output_tokens: 3 } };
let n = 0;
/** A fresh key per test, so the client cache never reuses another test's fetch. */
const key = () => `sk-ant-test-${++n}`;
function mockApi(models, messages) {
    const calls = [];
    vi.stubGlobal('fetch', vi.fn(async (input, init) => {
        const url = String(input instanceof Request ? input.url : input);
        calls.push(`${init?.method ?? 'GET'} ${new URL(url).pathname}`);
        return url.includes('/v1/models/') ? models() : messages();
    }));
    return calls;
}
const S = { models: {} };
describe('checkAnthropicKey', () => {
    afterEach(() => vi.unstubAllGlobals());
    it('rejects an empty or mistyped key without calling the API', async () => {
        const calls = mockApi(() => json(200, {}), () => json(200, msg));
        expect((await checkAnthropicKey('', S)).ok).toBe(false);
        const r = await checkAnthropicKey('sk-proj-abc', S);
        expect(r.ok).toBe(false);
        expect(r.message).toMatch(/sk-ant-/);
        expect(calls).toHaveLength(0);
    });
    it('passes a working key: checks the corrections model, makes one cheap call and logs its cost', async () => {
        const before = await db.apiLog.count();
        const calls = mockApi(() => json(200, { id: 'claude-opus-5-5', type: 'model', display_name: 'Opus', created_at: '2026-01-01T00:00:00Z' }), () => json(200, msg));
        const r = await checkAnthropicKey(key(), S);
        expect(r).toMatchObject({ ok: true });
        expect(r.message).toMatch(/claude-opus-5-5/);
        expect(calls).toEqual(['GET /v1/models/claude-opus-5-5', 'POST /v1/messages']);
        expect(await db.apiLog.count()).toBe(before + 1);
        const row = (await db.apiLog.orderBy('at').last());
        expect(row).toMatchObject({ provider: 'anthropic', model: 'claude-haiku-5-5', ok: true, tool: 'manual' });
        expect(row.costUsd).toBeGreaterThan(0);
        expect(row.costUsd).toBeLessThan(0.001);
    });
    it('uses the model the learner picked in Settings', async () => {
        const calls = mockApi(() => json(200, { id: 'x', type: 'model' }), () => json(200, msg));
        await checkAnthropicKey(key(), { models: { correct: 'claude-fable-5-2' } });
        expect(calls[0]).toBe('GET /v1/models/claude-fable-5-2');
    });
    it('explains a refused key', async () => {
        mockApi(() => err(401, 'authentication_error', 'invalid x-api-key'), () => json(200, msg));
        const r = await checkAnthropicKey(key(), S);
        expect(r.ok).toBe(false);
        expect(r.message).toMatch(/refused this key/);
    });
    it('explains an organisation with no credit (400 or 402)', async () => {
        mockApi(() => json(200, {}), () => err(400, 'invalid_request_error', 'Your credit balance is too low to access the Anthropic API.'));
        expect((await checkAnthropicKey(key(), S)).message).toMatch(/no API credit/);
        mockApi(() => json(200, {}), () => err(402, 'billing_error', 'Payment required'));
        expect((await checkAnthropicKey(key(), S)).message).toMatch(/no API credit/);
    });
    it('explains a model the key cannot see', async () => {
        mockApi(() => err(404, 'not_found_error', 'model: claude-opus-5-5'), () => json(200, msg));
        expect((await checkAnthropicKey(key(), S)).message).toMatch(/can't see claude-opus-5-5/);
    });
});
