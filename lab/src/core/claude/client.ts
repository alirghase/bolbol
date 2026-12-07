import type Anthropic from '@anthropic-ai/sdk';
import type { z } from 'zod';
import type { Route, Settings } from '../db/settings';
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
            { type: 'text', text: o.system },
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
  if (e instanceof Anthropic.BadRequestError) return new ClaudeError('other', `Claude rejected the request: ${e.message.slice(0, 160)}`);
  if (e instanceof Anthropic.APIError) return new ClaudeError('other', `Claude had a problem (${e.status ?? 'unknown'}). Try again.`);
  return new ClaudeError('other', e instanceof Error ? e.message : String(e));
}
