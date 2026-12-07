import { db, recordMetric, ulid, type SessionRow } from '../../core/db';
import { wer, type WerResult } from '../../core/metrics/wer';
import type { Transcriber, Transcript, TranscriberId } from '../../core/speech';
import { TranscribeError } from '../../core/speech';

/** The five clip kinds of the bake-off (docs/core/speech.md). */
export const CLIP_KINDS = {
  monologue: 'Me talking alone (2 min)',
  chat: 'Me and my friend (5 min)',
  majid: 'A Majid lesson excerpt',
  podcast: 'A fast native podcast',
  other: 'Something else',
} as const;
export type ClipKind = keyof typeof CLIP_KINDS;

export interface ProviderResult {
  provider: TranscriberId;
  label: string;
  model?: string;
  text?: string;
  ms: number;
  wer?: Omit<WerResult, 'align'>;
  words: boolean;
  speakers: number;
  error?: string;
}

export interface TestAnalysis { kind: ClipKind; name: string; durationSec?: number; results: ProviderResult[] }

/** Run every provider on the same clip, in parallel, and score each against the reference if given. */
export async function runTest(audio: Blob, providers: Transcriber[], reference: string, hint: string): Promise<ProviderResult[]> {
  return Promise.all(
    providers.map(async (p): Promise<ProviderResult> => {
      const t0 = performance.now();
      try {
        const t: Transcript = await p.transcribe(audio, { diarise: true, speakers: 2, hint });
        const speakers = new Set(t.segments.map((s) => s.speaker).filter(Boolean)).size;
        const words = t.segments.some((s) => (s.words?.length ?? 0) > 0);
        const r: ProviderResult = { provider: p.id, label: p.label, model: t.model, text: t.text, ms: performance.now() - t0, words, speakers };
        if (reference.trim()) {
          const { align: _align, ...score } = wer(reference, t.text);
          r.wer = score;
        }
        return r;
      } catch (e) {
        const msg = e instanceof TranscribeError ? e.message : e instanceof Error ? e.message : String(e);
        return { provider: p.id, label: p.label, ms: performance.now() - t0, words: false, speakers: 0, error: msg };
      }
    }),
  );
}

export async function saveTest(a: TestAnalysis, reference: string): Promise<SessionRow> {
  const now = Date.now();
  const row: SessionRow = {
    id: ulid(now), tool: 'transcribe-test', startedAt: now, updatedAt: now, status: 'done',
    durationSec: a.durationSec, input: reference || undefined, analysis: a, mode: a.kind, topic: a.name,
  };
  await db.sessions.add(row);
  for (const r of a.results) {
    if (r.wer) await recordMetric('asr.wer', r.wer.wer, { tool: 'transcribe-test', sessionId: row.id, tags: { provider: r.provider, kind: a.kind }, at: now });
  }
  return row;
}

export async function pastTests(): Promise<SessionRow[]> {
  return (await db.sessions.where('tool').equals('transcribe-test').reverse().sortBy('startedAt'));
}

export interface ProviderSummary { provider: TranscriberId; label: string; clips: number; scored: number; meanWer?: number; byKind: Partial<Record<ClipKind, number>>; failures: number; words: boolean; diarised: boolean; meanSecPerMin?: number }

/** Average WER per provider, overall and per clip kind: the numbers for decisions.md D-05. */
export function summarise(tests: SessionRow[]): ProviderSummary[] {
  const by = new Map<TranscriberId, { s: ProviderSummary; wers: number[]; kind: Map<ClipKind, number[]>; speed: number[] }>();
  for (const t of tests) {
    const a = t.analysis as TestAnalysis | undefined;
    if (!a) continue;
    for (const r of a.results) {
      let e = by.get(r.provider);
      if (!e) {
        e = { s: { provider: r.provider, label: r.label, clips: 0, scored: 0, byKind: {}, failures: 0, words: false, diarised: false }, wers: [], kind: new Map(), speed: [] };
        by.set(r.provider, e);
      }
      e.s.clips++;
      if (r.error) { e.s.failures++; continue; }
      e.s.words ||= r.words;
      e.s.diarised ||= r.speakers > 1;
      if (a.durationSec) e.speed.push(r.ms / 1000 / (a.durationSec / 60));
      if (r.wer) {
        e.wers.push(r.wer.wer);
        e.kind.set(a.kind, [...(e.kind.get(a.kind) ?? []), r.wer.wer]);
      }
    }
  }
  const mean = (xs: number[]) => (xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined);
  return [...by.values()].map(({ s, wers, kind, speed }) => ({
    ...s,
    scored: wers.length,
    meanWer: mean(wers),
    byKind: Object.fromEntries([...kind].map(([k, v]) => [k, mean(v)!])),
    meanSecPerMin: mean(speed),
  })).sort((a, b) => (a.meanWer ?? 9) - (b.meanWer ?? 9));
}

const pct = (x?: number) => (x === undefined ? '–' : `${Math.round(x * 100)}%`);

/** Markdown table to paste into docs/decisions.md under D-05. */
export function summaryMarkdown(rows: ProviderSummary[], date = new Date()): string {
  const kinds = Object.keys(CLIP_KINDS) as ClipKind[];
  const head = `| Provider | Mean WER | ${kinds.map((k) => k).join(' | ')} | Word times | Speakers | Seconds per audio minute | Failures |`;
  const sep = `|${'---|'.repeat(kinds.length + 6)}`;
  const body = rows.map((r) =>
    `| ${r.label} | ${pct(r.meanWer)} (${r.scored}) | ${kinds.map((k) => pct(r.byKind[k])).join(' | ')} | ${r.words ? 'yes' : 'no'} | ${r.diarised ? 'yes' : 'no'} | ${r.meanSecPerMin?.toFixed(1) ?? '–'} | ${r.failures} |`);
  return [`Transcription test results, ${date.toISOString().slice(0, 10)}`, '', head, sep, ...body].join('\n');
}
