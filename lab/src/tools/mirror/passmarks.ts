/** Pass marks from the fluency plan, by phase (docs/tools/05-fluency-mirror.md, Logic 5). */
export interface PassMark { phase: number; label: string; wpm?: number; errorsPerMin?: number; maxPauseSec?: number }

export const PASS_MARKS: PassMark[] = [
  { phase: 1, label: 'No pause over 5 s in 3 minutes', maxPauseSec: 5 },
  { phase: 2, label: '60 words a minute, under 4 errors a minute', wpm: 60, errorsPerMin: 4 },
  { phase: 3, label: '80 words a minute', wpm: 80 },
  { phase: 4, label: '100 words a minute, under 2 errors a minute', wpm: 100, errorsPerMin: 2 },
];

/** The plan's phase for a date, on the one test calendar (the 9th): 1 until 9 Jan 2027, 2 until 9 Mar, 3 until 9 May, then 4. */
export function phaseOn(date: string): number {
  if (date <= '2027-01-09') return 1;
  if (date <= '2027-03-09') return 2;
  if (date <= '2027-05-09') return 3;
  return 4;
}

export function passes(m: PassMark, got: { wpm: number; errorsPerMin?: number; maxPauseSec: number }): boolean {
  if (m.wpm !== undefined && got.wpm < m.wpm) return false;
  if (m.errorsPerMin !== undefined && (got.errorsPerMin ?? Infinity) >= m.errorsPerMin) return false;
  if (m.maxPauseSec !== undefined && got.maxPauseSec > m.maxPauseSec) return false;
  return true;
}
