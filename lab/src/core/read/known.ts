import { db } from '../db';
import { knownLex, knownKeys } from '../srs/vocab';
import type { Classifier } from './gloss';

/** Known and seen words for the readers: seen words (being learned) are dotted, not plain. */
export async function loadClassifier(targets?: string[]): Promise<Classifier> {
  const [known, lex, lexRows] = await Promise.all([knownKeys(), knownLex(), db.lexicon.toArray()]);
  const seen = new Set(lexRows.filter((w) => w.status === 'seen').map((w) => w.key));
  for (const k of seen) known.delete(k);
  return { known, seen, lex, ...(targets?.length ? { targets: new Set(targets) } : {}) };
}
