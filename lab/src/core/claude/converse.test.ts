import { afterEach, describe, expect, it, vi } from 'vitest';
import { converse, ClaudeError } from './client';
import { db } from '../db/schema';
import { DEFAULT_SETTINGS } from '../db/settings';

/** A streamed reply as server-sent events, in two text pieces. */
function sse(pieces: string[], usage = { input_tokens: 40, output_tokens: 12, cache_read_input_tokens: 4000, cache_creation_input_tokens: 100 }) {
  const ev = (type: string, data: object) => `event: ${type}\ndata: ${JSON.stringify({ type, ...data })}\n\n`;
  const body = [
    ev('message_start', { message: { id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [], stop_reason: null, stop_sequence: null,
      usage: { ...usage, output_tokens: 1 } } }),
    ev('content_block_start', { index: 0, content_block: { type: 'text', text: '' } }),
    ...pieces.map((t) => ev('content_block_delta', { index: 0, delta: { type: 'text_delta', text: t } })),
    ev('content_block_stop', { index: 0 }),
    ev('message_delta', { delta: { stop_reason: 'end_turn', stop_sequence: null }, usage: { output_tokens: usage.output_tokens } }),
    ev('message_stop', {}),
  ].join('');
  return new Response(body, { status: 200, headers: { 'content-type': 'text/event-stream', 'request-id': 'req_test' } });
}

let n = 0;
const settings = () => ({ ...DEFAULT_SETTINGS, keys: { anthropic: `sk-ant-converse-${++n}` } });

describe('converse (Sara turns)', () => {
  afterEach(() => vi.unstubAllGlobals());

  it('streams text, caches pack, persona and the newest turn, and logs the cost', async () => {
    let body: Record<string, unknown> = {};
    vi.stubGlobal('fetch', vi.fn(async (_input: RequestInfo | URL, init?: RequestInit) => {
      body = JSON.parse(String(init?.body)) as Record<string, unknown>;
      return sse(['سلام! ', 'چطوری؟']);
    }));
    const seen: string[] = [];
    const before = await db.apiLog.where('tool').equals('sara').count();
    const r = await converse({
      tool: 'sara', settings: settings(), system: 'persona', context: 'mode: chat',
      messages: [{ role: 'user', content: '(app: start)' }, { role: 'assistant', content: 'سلام' }, { role: 'user', content: 'خوبم' }],
      onText: (_d, soFar) => seen.push(soFar),
    });
    expect(r.text).toBe('سلام! چطوری؟');
    expect(seen).toEqual(['سلام! ', 'سلام! چطوری؟']);
    expect(body.stream).toBe(true);
    expect(body.model).toBe('claude-opus-5-5');
    expect(body.max_tokens).toBe(600);
    expect(body.output_config).toEqual({ effort: 'low' });
    expect(body.thinking).toBeUndefined();
    const system = body.system as { text: string; cache_control?: unknown }[];
    expect(system.map((b) => !!b.cache_control)).toEqual([true, true, false]);
    expect(system[2]!.text).toBe('mode: chat');
    const msgs = body.messages as { content: unknown }[];
    expect(msgs[0]!.content).toBe('(app: start)');
    expect(msgs[2]!.content).toEqual([{ type: 'text', text: 'خوبم', cache_control: { type: 'ephemeral' } }]);
    expect(r.costUsd).toBeGreaterThan(0);
    expect(r.cacheRead).toBe(4000);
    expect(await db.apiLog.where('tool').equals('sara').count()).toBe(before + 1);
  });

  it('needs a key', async () => {
    await expect(converse({ tool: 'sara', settings: DEFAULT_SETTINGS, system: '', messages: [], onText: () => undefined }))
      .rejects.toBeInstanceOf(ClaudeError);
  });

  it('turns a refused key into a plain message', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response(JSON.stringify({ type: 'error', error: { type: 'authentication_error', message: 'bad' } }), { status: 401, headers: { 'content-type': 'application/json' } })));
    await expect(converse({ tool: 'sara', settings: settings(), system: '', messages: [{ role: 'user', content: 'x' }], onText: () => undefined }))
      .rejects.toMatchObject({ kind: 'bad-key' });
  });
});
