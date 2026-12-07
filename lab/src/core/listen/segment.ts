/**
 * Cutting a timed transcript into drill segments (Clip Miner, Logic step 2; acceptance 3):
 * 5–15 seconds each, split at the longest pause or a sentence end, never inside a word. Done on
 * the device rather than by Claude so the bounds are guaranteed and tested.
 */

export interface TimedWord { w: string; start: number; end: number }
export interface Segment { start: number; end: number; text: string; words: TimedWord[] }

export const MIN_SEC = 5;
export const MAX_SEC = 15;

const ENDS = /[.!?؟…:]$/;
const SOFT = /[،,؛;]$/;

/** How good a break after word i is: the pause after it, plus a bonus for punctuation. */
function breakScore(words: TimedWord[], i: number): number {
  const w = words[i]!;
  const next = words[i + 1];
  const gap = next ? Math.max(0, next.start - w.end) : 1;
  return gap + (ENDS.test(w.w) ? 1 : SOFT.test(w.w) ? 0.4 : 0);
}

function make(words: TimedWord[]): Segment {
  return { start: words[0]!.start, end: words[words.length - 1]!.end, text: words.map((w) => w.w).join(' '), words };
}

export function segmentWords(input: TimedWord[], min = MIN_SEC, max = MAX_SEC): Segment[] {
  const words = input.filter((w) => w.w.trim() && Number.isFinite(w.start) && Number.isFinite(w.end)).sort((a, b) => a.start - b.start);
  const out: Segment[] = [];
  let from = 0;
  while (from < words.length) {
    const t0 = words[from]!.start;
    // The furthest word that still ends within max (always at least one word).
    let last = from;
    while (last + 1 < words.length && words[last + 1]!.end - t0 <= max) last++;
    if (last === words.length - 1) {
      out.push(make(words.slice(from)));
      break;
    }
    // Best break among words that make the segment at least min long; a clear pause or full stop
    // after min seconds wins early, so segments follow the speaker's phrasing.
    let best = -1;
    let bestScore = -1;
    for (let i = from; i <= last; i++) {
      if (words[i]!.end - t0 < min) continue;
      const s = breakScore(words, i);
      if (s > bestScore + 0.05) { best = i; bestScore = s; }
    }
    if (best < 0) best = last; // one long word or no pause: take what fits
    out.push(make(words.slice(from, best + 1)));
    from = best + 1;
  }
  // A final scrap under 2 s joins the one before when that stays within max.
  if (out.length > 1) {
    const tail = out[out.length - 1]!;
    const prev = out[out.length - 2]!;
    if (tail.end - tail.start < 2 && tail.end - prev.start <= max) out.splice(-2, 2, make([...prev.words, ...tail.words]));
  }
  return out;
}

/** Word times spread by length across a stretch, for transcribers that give no word timings. */
export function spreadTimes(text: string, start: number, end: number): TimedWord[] {
  const ws = text.split(/\s+/).filter(Boolean);
  const total = ws.reduce((n, w) => n + w.length + 1, 0);
  let t = start;
  return ws.map((w) => {
    const d = ((end - start) * (w.length + 1)) / total;
    const out = { w, start: t, end: t + d * 0.92 };
    t += d;
    return out;
  });
}
