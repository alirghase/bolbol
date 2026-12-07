import { key } from '../fa';
import { ARABIC_SCRIPT, LATIN } from '../fa/chars';

/**
 * Fluency from word timestamps, computed on the device with no AI (docs/core/metrics.md).
 * Times in seconds. Words the recogniser is unsure of (p < 0.3) are left out, so background
 * noise doesn't count as speech.
 */

export interface TimedWord { w: string; start: number; end: number; p?: number }

export interface Fluency {
  /** Persian words spoken (fillers and English left out). */
  words: number;
  /** First word start to last word end, in seconds. */
  speakingSec: number;
  wpm: number;
  /** Silent pauses ≥ 250 ms between words. */
  pauses: number;
  pausesPerMin: number;
  /** Pauses ≥ 2 s. */
  longPausesPerMin: number;
  maxPauseSec: number;
  /** Mean words between pauses ≥ 250 ms. */
  mlr: number;
  filled: number;
  filledPerMin: number;
  english: number;
  englishPerMin: number;
  /** Pauses over 1 s with the words around them, for the coach's prompt. */
  longPauses: { at: number; sec: number; before: string; after: string }[];
}

export const PAUSE_SEC = 0.25;
export const LONG_PAUSE_SEC = 2;
export const SHOW_PAUSE_SEC = 1;
export const MIN_P = 0.3;

const FILLERS = new Set(['اِ', 'ا', 'اه', 'اِم', 'ام', 'اوم', 'ام‌م', 'امم', 'اوم‌م', 'چیزه', 'um', 'uh', 'erm', 'er', 'hmm', 'mm'].map((x) => key(x)));

export function isFiller(w: string): boolean {
  return FILLERS.has(key(w.replace(/[.,!?؟،…]+$/g, '')));
}

export function fluency(input: TimedWord[]): Fluency {
  const ws = input.filter((x) => (x.p ?? 1) >= MIN_P && x.w.trim() && x.end >= x.start).sort((a, b) => a.start - b.start);
  const empty: Fluency = {
    words: 0, speakingSec: 0, wpm: 0, pauses: 0, pausesPerMin: 0, longPausesPerMin: 0, maxPauseSec: 0, mlr: 0,
    filled: 0, filledPerMin: 0, english: 0, englishPerMin: 0, longPauses: [],
  };
  if (!ws.length) return empty;
  const speakingSec = Math.max(ws.at(-1)!.end - ws[0]!.start, 0.001);
  const min = speakingSec / 60;
  let words = 0;
  let filled = 0;
  let english = 0;
  let pauses = 0;
  let long = 0;
  let maxPause = 0;
  const runs: number[] = [];
  let run = 0;
  const longPauses: Fluency['longPauses'] = [];
  ws.forEach((x, i) => {
    if (i > 0) {
      const gap = x.start - ws[i - 1]!.end;
      if (gap >= PAUSE_SEC) {
        pauses++;
        if (run) runs.push(run);
        run = 0;
      }
      if (gap >= LONG_PAUSE_SEC) long++;
      if (gap > maxPause) maxPause = gap;
      if (gap > SHOW_PAUSE_SEC) {
        longPauses.push({
          at: ws[i - 1]!.end, sec: gap,
          before: ws.slice(Math.max(0, i - 4), i).map((y) => y.w).join(' '),
          after: ws.slice(i, i + 4).map((y) => y.w).join(' '),
        });
      }
    }
    if (isFiller(x.w)) filled++;
    else if (LATIN.test(x.w) && !ARABIC_SCRIPT.test(x.w)) english++;
    else if (ARABIC_SCRIPT.test(x.w)) { words++; run++; }
  });
  if (run) runs.push(run);
  return {
    words, speakingSec, wpm: words / min, pauses, pausesPerMin: pauses / min, longPausesPerMin: long / min, maxPauseSec: maxPause,
    mlr: runs.length ? runs.reduce((a, b) => a + b, 0) / runs.length : 0,
    filled, filledPerMin: filled / min, english, englishPerMin: english / min,
    longPauses: longPauses.sort((a, b) => b.sec - a.sec).slice(0, 12).sort((a, b) => a.at - b.at),
  };
}

/** Without word timestamps: words per minute from the recording length only (pauses unknown). */
export function roughWpm(text: string, durationSec: number): number {
  const words = text.split(/\s+/).filter((w) => ARABIC_SCRIPT.test(w) && !isFiller(w)).length;
  return durationSec > 0 ? words / (durationSec / 60) : 0;
}
