import type Anthropic from '@anthropic-ai/sdk';
import type { z } from 'zod';
import type { KeyCheck, Route, Settings } from '../db/settings';
import type { ToolSlug } from '../db/types';
import { db } from '../db/schema';
import { ulid } from '../db/id';
import { PERSIAN_PACK } from './persian-pack';
import { ROUTES, costUsd } from './models';
import { normaliseDeep } from './postprocess';
import { spendThisCycle } from './budget';
import { isEssential } from './budget-guard';

/** A failure the UI can explain in one line, with what to do next. */
export class ClaudeError extends Error {
  constructor(
    public kind: 'no-key' | 'bad-key' | 'rate-limit' | 'offline' | 'refusal' | 'too-long' | 'budget' | 'invalid' | 'other',
    message: string,
  ) {
    super(message);
  }
}

type SDK = typeof import('@anthropic-ai/sdk');
let sdk: SDK | undefined;
let zodHelper: typeof import('@anthropic-ai/sdk/helpers/beta/zod') | undefined;
let cached: { key: string; client: Anthropic } | undefined;

/** The SDK is loaded on first use so it stays out of the initial bundle (architecture.md budgets). */
async function client(key: string): Promise<Anthropic> {
  sdk ??= await import('@anthropic-ai/sdk');
  zodHelper ??= await import('@anthropic-ai/sdk/helpers/beta/zod');
  if (cached?.key !== key) cached = { key, client: new sdk.default({ apiKey: key, dangerouslyAllowBrowser: true, maxRetries: 2, timeout: 180_000 }) };
  return cached.client;
}

export interface ParseOpts<S extends z.ZodType> {
  route: Route;
  tool: ToolSlug;
  /** The tool's own system prompt: stable per tool, no dates or IDs. */
  system: string;
  /** Volatile content: the learner's data, wrapped in tags. */
  input: string;
  schema: S;
  settings: Settings;
  maxTokens?: number;
  signal?: AbortSignal;
  /** Also cache the tool's system prompt (a second breakpoint), for tools that call many times a session. */
  cacheSystem?: boolean;
}

export interface ParseResult<T> { data: T; costUsd: number; model: string; cacheRead: number; persianFixes: number }

/**
 * The one way tools call Claude: structured output on a route, with the cached Persian pack,
 * cost logging, budget rules and typed errors (docs/core/claude.md).
 */
export async function parse<S extends z.ZodType>(o: ParseOpts<S>): Promise<ParseResult<z.infer<S>>> {
  const key = o.settings.keys.anthropic;
  if (!key) throw new ClaudeError('no-key', 'Add your Anthropic key in Settings to use this.');
  if (!isEssential(o.tool)) {
    const spend = await spendThisCycle(o.settings.monthlyBudgetUsd, o.settings.creditCycleDay);
    if (spend.level === 'pause') throw new ClaudeError('budget', "You've used 90% of this month's API credit, so extras are paused until the 26th. Your daily habits still work.");
  }
  const r = ROUTES[o.route];
  const model = o.settings.models[o.route] ?? r.model;
  let maxTokens = o.maxTokens ?? r.maxTokens;

  for (let attempt = 0; attempt < 2; attempt++) {
    let res;
    try {
      const c = await client(key);
      res = await c.beta.messages.parse(
        {
          model,
          max_tokens: maxTokens,
          ...(r.fallbacks && model.startsWith('claude-opus') ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
          output_config: { effort: r.effort, format: zodHelper!.betaZodOutputFormat(o.schema) },
          system: [
            { type: 'text', text: PERSIAN_PACK, cache_control: { type: 'ephemeral', ttl: '1h' } },
            o.cacheSystem ? { type: 'text', text: o.system, cache_control: { type: 'ephemeral', ttl: '1h' } } : { type: 'text', text: o.system },
          ],
          messages: [{ role: 'user', content: o.input }],
        },
        { signal: o.signal },
      );
    } catch (e) {
      await log(o.tool, model, undefined, false);
      throw toClaudeError(e);
    }
    const cost = costUsd(res.model ?? model, res.usage);
    await log(o.tool, res.model ?? model, res, true, cost);
    if (res.stop_reason === 'refusal') {
      throw new ClaudeError('refusal', 'Claude declined this one. Try again, or remove anything sensitive from the text.');
    }
    if (res.stop_reason === 'max_tokens') {
      if (attempt === 0) { maxTokens *= 2; continue; }
      throw new ClaudeError('too-long', 'The answer was too long to finish. Try a shorter recording or entry.');
    }
    if (res.parsed_output == null) throw new ClaudeError('invalid', "Claude's answer couldn't be read. Try again.");
    const stats = { fixed: 0, arabic: 0 };
    const data = normaliseDeep(res.parsed_output as z.infer<S>, stats);
    return { data, costUsd: cost, model: res.model ?? model, cacheRead: res.usage.cache_read_input_tokens ?? 0, persianFixes: stats.fixed };
  }
  throw new ClaudeError('other', 'Something went wrong. Try again.');
}

export interface ConverseMessage { role: 'user' | 'assistant'; content: string }

export interface ConverseOpts {
  tool: ToolSlug;
  settings: Settings;
  /** Stable for the whole chat (persona + mode): cached after the Persian pack. */
  system: string;
  /** Stable within one chat (today's phrases, scenario, "so far" note); sits below the cache breakpoints. */
  context?: string;
  messages: ConverseMessage[];
  /** Called with each piece of text as it streams in. */
  onText: (delta: string, soFar: string) => void;
  signal?: AbortSignal;
  maxTokens?: number;
}

export interface ConverseResult { text: string; costUsd: number; model: string; cacheRead: number; stop: string | null }

/**
 * Streaming multi-turn chat on the `converse` route (Sara Voice). Plain text, no schema, so the
 * first words arrive fast. Three cache breakpoints: the Persian pack, the persona, and the newest
 * user turn, so each turn only pays full price for what was said since the last one.
 */
export async function converse(o: ConverseOpts): Promise<ConverseResult> {
  const key = o.settings.keys.anthropic;
  if (!key) throw new ClaudeError('no-key', 'Add your Anthropic key in Settings to talk to Sara.');
  if (!isEssential(o.tool)) {
    const spend = await spendThisCycle(o.settings.monthlyBudgetUsd, o.settings.creditCycleDay);
    if (spend.level === 'pause') throw new ClaudeError('budget', "You've used 90% of this month's API credit, so extras are paused until the 26th.");
  }
  const r = ROUTES.converse;
  const model = o.settings.models.converse ?? r.model;
  const last = o.messages.length - 1;
  const messages = o.messages.map((m, i) =>
    i === last && m.role === 'user'
      ? { role: m.role, content: [{ type: 'text' as const, text: m.content, cache_control: { type: 'ephemeral' as const } }] }
      : { role: m.role, content: m.content },
  );
  const system = [
    { type: 'text' as const, text: PERSIAN_PACK, cache_control: { type: 'ephemeral' as const, ttl: '1h' as const } },
    { type: 'text' as const, text: o.system, cache_control: { type: 'ephemeral' as const, ttl: '1h' as const } },
    ...(o.context ? [{ type: 'text' as const, text: o.context }] : []),
  ];
  let res;
  try {
    const c = await client(key);
    const stream = c.beta.messages.stream(
      {
        model,
        max_tokens: o.maxTokens ?? r.maxTokens,
        ...(r.fallbacks && model.startsWith('claude-opus') ? { betas: ['server-side-fallback-2026-07-01'], fallbacks: 'default' as const } : {}),
        output_config: { effort: r.effort },
        system,
        messages,
      },
      { signal: o.signal },
    );
    stream.on('text', (d, snap) => o.onText(d, snap));
    res = await stream.finalMessage();
  } catch (e) {
    await log(o.tool, model, undefined, false);
    throw toClaudeError(e);
  }
  const cost = costUsd(res.model ?? model, res.usage);
  await log(o.tool, res.model ?? model, res, true, cost);
  if (res.stop_reason === 'refusal') throw new ClaudeError('refusal', 'Sara declined to answer that one. Try saying it another way.');
  const text = res.content.map((b) => (b.type === 'text' ? b.text : '')).join('');
  return { text, costUsd: cost, model: res.model ?? model, cacheRead: res.usage.cache_read_input_tokens ?? 0, stop: res.stop_reason ?? null };
}

async function log(tool: ToolSlug, model: string, res: { usage: Parameters<typeof costUsd>[1]; stop_reason?: string | null } | undefined, ok: boolean, cost = 0) {
  await db.apiLog.add({
    id: ulid(), at: Date.now(), tool, provider: 'anthropic', model, ok, costUsd: cost,
    inputTokens: res?.usage.input_tokens, outputTokens: res?.usage.output_tokens,
    cacheRead: res?.usage.cache_read_input_tokens ?? undefined, cacheWrite: res?.usage.cache_creation_input_tokens ?? undefined,
    stopReason: res?.stop_reason ?? undefined,
  });
}

function toClaudeError(e: unknown): ClaudeError {
  if (e instanceof ClaudeError) return e;
  if (!sdk) return new ClaudeError('offline', "Couldn't load the Claude client. Check your connection and retry.");
  const Anthropic = sdk.default;
  if (e instanceof Anthropic.AuthenticationError || e instanceof Anthropic.PermissionDeniedError)
    return new ClaudeError('bad-key', 'Your Anthropic key was refused. Check it in Settings.');
  if (e instanceof Anthropic.RateLimitError) return new ClaudeError('rate-limit', 'Too many requests right now. Wait a minute and try again.');
  if (e instanceof Anthropic.APIConnectionError) return new ClaudeError('offline', "Couldn't reach Claude. Check your connection; your work is saved and you can retry.");
  if (e instanceof Anthropic.PaymentRequiredError || (e instanceof Anthropic.BadRequestError && /credit balance/i.test(e.message)))
    return new ClaudeError('budget', "Your Anthropic organisation is out of API credit. In Console, open Billing and check your Max plan's monthly credit.");
  if (e instanceof Anthropic.BadRequestError) return new ClaudeError('other', `Claude rejected the request: ${e.message.slice(0, 160)}`);
  if (e instanceof Anthropic.APIError) return new ClaudeError('other', `Claude had a problem (${e.status ?? 'unknown'}). Try again.`);
  return new ClaudeError('other', e instanceof Error ? e.message : String(e));
}

/** Keys from console.anthropic.com start like this; anything else is almost certainly a paste mistake. */
export const ANTHROPIC_KEY_PREFIX = 'sk-ant-';

/**
 * The Test button in Settings: confirms the key, that it can see the corrections model, and that
 * the organisation has credit, with one tiny call on the cheap route (well under $0.001, logged).
 */
export async function checkAnthropicKey(key: string, s: Pick<Settings, 'models'>): Promise<KeyCheck> {
  const at = Date.now();
  const fail = (message: string): KeyCheck => ({ ok: false, at, message });
  key = key.trim();
  if (!key) return fail('Paste your key first.');
  if (!key.startsWith(ANTHROPIC_KEY_PREFIX)) return fail(`That doesn't look like an Anthropic key: they start with ${ANTHROPIC_KEY_PREFIX}. Copy it again from Console, API keys.`);
  const correct = s.models.correct ?? ROUTES.correct.model;
  const cheap = s.models.extract ?? ROUTES.extract.model;
  let step: 'load' | 'model' | 'call' = 'load';
  try {
    const c = await client(key);
    step = 'model';
    await c.models.retrieve(correct);
    step = 'call';
    const res = await c.messages.create({ model: cheap, max_tokens: 16, messages: [{ role: 'user', content: 'Reply with one word: سلام' }] });
    await log('manual', res.model ?? cheap, res, true, costUsd(res.model ?? cheap, res.usage));
    return { ok: true, at, message: `Working. Debrief, Daftar and the Speaking fixes can now use Claude (${correct}).` };
  } catch (e) {
    if (step === 'call') await log('manual', cheap, undefined, false);
    if (!sdk) return fail("Couldn't load the Claude client. Check your connection and try again.");
    const A = sdk.default;
    if (e instanceof A.AuthenticationError) return fail('Anthropic refused this key. It may have been deleted or mistyped: create a new one in Console, API keys, and paste it again.');
    if (e instanceof A.PermissionDeniedError) return fail("This key isn't allowed to use Claude's models. In Console, check the key's workspace has model access.");
    if (e instanceof A.NotFoundError) return fail(`The key works, but it can't see ${correct}. Check the model name in Settings or your Console organisation.`);
    if (e instanceof A.PaymentRequiredError || (e instanceof A.BadRequestError && /credit|billing|balance/i.test(e.message)))
      return fail("The key works, but its organisation has no API credit. In Console, open Billing and check your Max plan's monthly credit is on this organisation.");
    if (e instanceof A.RateLimitError) return fail('The key works, but Anthropic says too many requests right now. Wait a minute and test again.');
    if (e instanceof A.APIConnectionError) return fail("Couldn't reach Anthropic. Check your connection and try again.");
    if (e instanceof A.APIError) return fail(`Anthropic had a problem (${e.status ?? 'unknown'}). Try again in a minute.`);
    return fail(e instanceof Error ? e.message : String(e));
  }
}
