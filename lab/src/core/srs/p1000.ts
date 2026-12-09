import { z } from 'zod';
import { normalise } from '../fa/normalise';

/** Persian 1000's phrase screen and data are deployed to phrases/ inside Bolbol (D-02). */
export const P1000_BASE = 'phrases/';

const Phrase = z.object({
  id: z.string(), fa: z.string(), en: z.string(), cat: z.string().optional(),
  note: z.string().optional(), formal: z.string().optional(), tr: z.string().optional(),
  words: z.array(z.string()).optional(), rank: z.number().optional(),
});
export type P1000Phrase = z.infer<typeof Phrase>;
const Batch = z.object({ items: z.array(Phrase) });
const Fix = Phrase.partial().extend({ remove: z.boolean().optional() });

async function getJson(path: string): Promise<unknown> {
  const res = await fetch(P1000_BASE + path);
  if (!res.ok) throw new Error(`${path}: ${res.status}`);
  return res.json();
}

let cache: Promise<P1000Phrase[]> | undefined;

/** Every Persian 1000 phrase (base, weekly batches, core set) with fixes.json applied. */
export function loadP1000(): Promise<P1000Phrase[]> {
  cache ??= (async () => {
    const index = z.object({ batches: z.array(z.string()) }).parse(await getJson('weeks/index.json').catch(() => ({ batches: [] })));
    const files = ['base.json', ...index.batches.map((b) => `weeks/${b}`), 'core.json'];
    const batches = await Promise.all(files.map((f) => getJson(f).then((j) => Batch.parse(j).items).catch(() => [] as P1000Phrase[])));
    const fixes = z.record(z.string(), Fix).parse(await getJson('weeks/fixes.json').catch(() => ({})));
    const out: P1000Phrase[] = [];
    for (const p of batches.flat()) {
      const f = fixes[p.id];
      if (f?.remove) continue;
      const merged = f ? { ...p, ...f, id: p.id } as P1000Phrase : p;
      out.push({ ...merged, fa: normalise(merged.fa) });
    }
    return out;
  })();
  cache.catch(() => (cache = undefined));
  return cache;
}

/**
 * Persian 1000's FSRS state for one phrase (index.html, "scheduling"): stability and difficulty,
 * state (0 new, 1 learning, 2 review, 3 relearning), reps, lapses, due and last review (epoch ms),
 * and the last grade (1 Again … 4 Easy). Phrases reviewed before FSRS have none until their next review.
 */
export interface P1000Fsrs { s: number; d: number; t: number; r: number; l: number; ls?: number; sd?: number; due: number; last?: number; g?: number }
/** [box, due day, lapses, FSRS state?]. box indexes [0,1,3,7,16,35,90,180] days; due day is days since 1970 of the local date. */
export type P1000Card = [number, number, number, P1000Fsrs?];

/** Persian 1000's review state from this browser (same site). Empty on another device. */
export function p1000Progress(): Record<string, P1000Card> {
  try {
    const raw = JSON.parse(localStorage.getItem('p1000-progress') ?? 'null') as { cards?: Record<string, P1000Card> } | null;
    return raw?.cards ?? {};
  } catch {
    return {};
  }
}

let glossCache: Promise<Record<string, string>> | undefined;

/** Persian 1000's glossary: fa.key of a word or phrase → English (keys built with fa.key, CLAUDE.md rule 2). */
export function loadGlossary(): Promise<Record<string, string>> {
  glossCache ??= getJson('glossary.json').then((j) => z.record(z.string(), z.string()).parse(j));
  glossCache.catch(() => (glossCache = undefined));
  return glossCache;
}
