import { db } from '../db/schema';
import { tokenise } from '../fa';
import { loadP1000, p1000Progress } from './p1000';

/** Up to 300 known phrases most relevant to this conversation, by shared words (keeps tokens down). */
export async function knownPhrases(text: string, limit = 300): Promise<string[]> {
  const words = new Set(tokenise(text).flatMap((t) => t.keys));
  const progress = p1000Progress();
  const p1000 = (await loadP1000().catch(() => [])).filter((p) => (progress[p.id]?.[0] ?? 0) >= 1).map((p) => p.fa);
  const lab = (await db.cards.toArray()).map((c) => c.fa);
  const scored = [...new Set([...lab, ...p1000])].map((fa) => ({ fa, n: tokenise(fa).filter((t) => t.keys.some((k) => words.has(k))).length }));
  return scored.filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, limit).map((x) => x.fa);
}

