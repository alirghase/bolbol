import { appendFileSync, existsSync, readFileSync, writeFileSync } from 'node:fs';
import { resolve } from 'node:path';
import { vi } from 'vitest';
import { db, DEFAULT_SETTINGS, type Settings } from '../src/core/db';
import type { ToolSlug } from '../src/core/db/types';

/**
 * Shared eval plumbing: the learner's key from the environment, the static data files served
 * from the repo (../base.json, ../glossary.json, data/graded/…), real calls to Claude, and a
 * line per run appended to evals/<tool>/RESULTS.md.
 */

const ROOT = resolve(__dirname, '..', '..');
const PUBLIC = resolve(__dirname, '..', 'public');

export function evalSettings(): Settings {
  // Claude Code cloud sessions keep ANTHROPIC_API_KEY for themselves and don't pass it to the
  // shell, so the learner's key can also be saved under BOLBOL_ANTHROPIC_API_KEY.
  const raw = process.env.BOLBOL_ANTHROPIC_API_KEY || process.env.ANTHROPIC_API_KEY;
  // Tolerate a pasted label or stray whitespace around the key (e.g. "Key: sk-ant-…").
  const key = raw?.match(/sk-ant-[A-Za-z0-9_-]+/)?.[0] ?? raw?.trim();
  if (!key) throw new Error('Set BOLBOL_ANTHROPIC_API_KEY (or ANTHROPIC_API_KEY) to the learner\'s key to run evals (they call the real API and cost credit).');
  // The app talks to api.anthropic.com directly; don't inherit a proxy base URL from the shell.
  delete process.env.ANTHROPIC_BASE_URL;
  return { ...DEFAULT_SETTINGS, keys: { ...DEFAULT_SETTINGS.keys, anthropic: key } };
}

/** Serve the app's static files from disk; everything else (Claude) goes to the network. */
export function serveStatic(): void {
  const real = globalThis.fetch;
  const store = new Map<string, string>();
  vi.stubGlobal('localStorage', { getItem: (k: string) => store.get(k) ?? null, setItem: (k: string, v: string) => store.set(k, v), removeItem: (k: string) => store.delete(k), clear: () => store.clear() });
  vi.stubGlobal('fetch', async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url instanceof Request ? url.url : url);
    const file = u.startsWith('../') ? resolve(ROOT, u.slice(3)) : u.startsWith('data/') ? resolve(PUBLIC, u) : undefined;
    if (file) return existsSync(file) ? new Response(readFileSync(file, 'utf8'), { status: 200, headers: { 'content-type': 'application/json' } }) : new Response('', { status: 404 });
    return real(url, init);
  });
}

export async function freshDb(): Promise<void> {
  await db.delete();
  await db.open();
}

export async function spent(tool: ToolSlug): Promise<number> {
  return (await db.apiLog.where('tool').equals(tool).toArray()).reduce((s, r) => s + r.costUsd, 0);
}

export interface CaseResult { id: string; pass: boolean; notes: string[] }

/** Print and append the run to RESULTS.md. Returns the pass rate (0–1). */
export function report(tool: string, results: CaseResult[], costUsd: number, model: string, extra: string[] = []): number {
  const passed = results.filter((r) => r.pass).length;
  const rate = results.length ? passed / results.length : 0;
  const file = resolve(__dirname, tool, 'RESULTS.md');
  if (!existsSync(file)) writeFileSync(file, `# evals/${tool} results\n\nOne section per run of \`pnpm eval ${tool}\`, newest last.\n`);
  const lines = [
    '', `## ${new Date().toISOString().slice(0, 16).replace('T', ' ')} UTC · ${model}`, '',
    `- Passed **${passed}/${results.length}** (${Math.round(rate * 100)}%) · cost US$${costUsd.toFixed(3)}`,
    ...extra.map((e) => `- ${e}`),
    ...results.filter((r) => !r.pass).map((r) => `- ✗ \`${r.id}\`: ${r.notes.join('; ')}`),
  ];
  appendFileSync(file, lines.join('\n') + '\n');
  console.log(lines.join('\n'));
  return rate;
}

/** Arabic ي/ك must never reach the learner. */
export const hasArabicLetters = (s: string) => /[يك]/.test(s);
