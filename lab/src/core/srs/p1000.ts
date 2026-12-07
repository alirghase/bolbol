import { z } from 'zod';
import { normalise } from '../fa/normalise';

/** Persian 1000 lives in the same repo and site, one folder up from Bolbol (D-02). */
export const P1000_BASE = '../';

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
 * Persian 1000's review state from this browser (same site): id → [box, due, lapses], where box
 * indexes [0,1,3,7,16,35,90,180] days. Empty on another device.
 */
export function p1000Progress(): Record<string, [number, number, number]> {
  try {
    const raw = JSON.parse(localStorage.getItem('p1000-progress') ?? 'null') as { cards?: Record<string, [number, number, number]> } | null;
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
