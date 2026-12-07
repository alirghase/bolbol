/**
 * Learning milestones: checkpoints on the way to the June 2027 self-test, celebrated in the app
 * and optionally sent to the phone. Targets follow the fluency plan's pass marks (600 phrases known
 * by Test 1; 60 → 80 → 100 words a minute; under 4 then 2 errors a minute; no pause over 5 s)
 * and the "never miss twice" streak.
 *
 * A milestone is a (family, target) pair. Each family reads one number from `measure.ts`.
 */

export type FamilyId = 'streak' | 'phrases' | 'used' | 'verbs' | 'pace' | 'speaking' | 'writing' | 'tests';

export interface Family {
  id: FamilyId;
  name: string;
  /** One line for Settings: what counts. */
  blurb: string;
  /** Lower numbers are better (answer time); everything else counts up. */
  lowerIsBetter?: boolean;
  steps: Step[];
}

export interface Step {
  /** Stable id, e.g. `phrases.600`; stored when reached. */
  id: string;
  family: FamilyId;
  target: number;
  /** Short title: "600 phrases known". */
  title: string;
  /** One warm line under the title in the celebration. */
  line: string;
  /** The plan's self-test this lines up with, if any. */
  passMark?: string;
}

function steps(family: FamilyId, list: [number, string, string, string?][]): Step[] {
  return list.map(([target, title, line, passMark]) => ({ id: `${family}.${target}`, family, target, title, line, ...(passMark ? { passMark } : {}) }));
}

export const FAMILIES: Family[] = [
  {
    id: 'streak', name: 'Streak', blurb: 'Days in a row with at least one habit (one missed day is forgiven).',
    steps: steps('streak', [
      [3, '3-day streak', 'Three days running. The habit is taking root.'],
      [7, '7-day streak', 'A whole week of Persian, every day.'],
      [14, '14-day streak', 'Two weeks without missing twice.'],
      [30, '30-day streak', 'A month of daily Persian. This is who you are now.'],
      [60, '60-day streak', 'Two months. Your friend will be hearing the difference.'],
      [100, '100-day streak', 'One hundred days. That is rare.'],
      [180, '180-day streak', 'Half a year, every day. The whole plan, done.'],
    ]),
  },
  {
    id: 'phrases', name: 'Phrases known', blurb: 'Persian 1000 phrases you have recalled at least once and are past the learning steps.',
    steps: steps('phrases', [
      [100, '100 phrases known', 'Your first hundred everyday phrases.'],
      [250, '250 phrases known', 'A quarter of the way to a thousand.'],
      [600, '600 phrases known', "That is self-test 1's phrase mark, reached.", 'Self-test 1 (2 Jan)'],
      [1000, '1,000 phrases known', 'A thousand phrases. The deck lives up to its name.'],
      [1500, '1,500 phrases known', 'Most of what people say day to day is in here now.'],
      [2000, '2,000 phrases known', 'Two thousand. Hardly anything everyday is new to you.'],
    ]),
  },
  {
    id: 'used', name: 'Phrases you really use', blurb: 'Phrases promoted to active: used 3 times in at least 2 places (chats, journal, monologues).',
    steps: steps('used', [
      [10, '10 phrases in real use', 'Ten phrases that left the deck and came out of your mouth.'],
      [25, '25 phrases in real use', 'Twenty-five phrases you actually say.'],
      [50, '50 phrases in real use', 'Fifty phrases that are yours now.'],
      [100, '100 phrases in real use', 'A hundred phrases in your everyday Persian.'],
      [250, '250 phrases in real use', 'Two hundred and fifty. You sound like you.'],
    ]),
  },
  {
    id: 'verbs', name: 'Verb speed', blurb: 'Your median answer time in a Verb Ladder session.', lowerIsBetter: true,
    steps: steps('verbs', [
      [2000, 'Verbs in under 2 seconds', 'Conjugations are coming out without a search.'],
      [1500, 'Verbs in under 1.5 seconds', 'Faster than you can think about it.'],
      [1000, 'Verbs in under a second', 'The Verb Ladder goal: endings on autopilot.'],
    ]),
  },
  {
    id: 'pace', name: 'Speaking pace', blurb: 'Words a minute in a Fluency Mirror round.',
    steps: steps('pace', [
      [60, '60 words a minute', "Self-test 2's pace, reached in a monologue.", 'Self-test 2 (13 Feb)'],
      [80, '80 words a minute', "Self-test 3's pace. Conversational speed.", 'Self-test 3 (10 Apr)'],
      [100, '100 words a minute', "Self-test 4's pace. That's natural speech.", 'Self-test 4 (5 Jun)'],
    ]),
  },
  {
    id: 'speaking', name: 'Time spent speaking', blurb: 'Minutes recorded in Fluency Mirror and call retellings (later Sara Voice).',
    steps: steps('speaking', [
      [10, '10 minutes of speaking', 'Ten recorded minutes of your own Persian.'],
      [60, '1 hour of speaking', 'A full hour of talking, recorded and checked.'],
      [180, '3 hours of speaking', 'Three hours. The pauses are getting shorter.'],
      [600, '10 hours of speaking', 'Ten hours of Persian out loud.'],
      [1200, '20 hours of speaking', 'Twenty hours. That is real practice.'],
    ]),
  },
  {
    id: 'writing', name: 'Words written', blurb: 'Words written in Daftar, your bedtime journal.',
    steps: steps('writing', [
      [500, '500 words written', 'Five hundred words in your journal.'],
      [2000, '2,000 words written', 'Two thousand words, all your own.'],
      [5000, '5,000 words written', 'Five thousand words. A small notebook, filled.'],
      [10000, '10,000 words written', 'Ten thousand words of Persian.'],
    ]),
  },
  {
    id: 'tests', name: 'Self-test pass marks', blurb: "The monologue part of each phase's self-test, passed in Fluency Mirror's self-test mode.",
    steps: steps('tests', [
      [1, 'Self-test 1 monologue passed', 'Three minutes with no pause over 5 seconds.', 'Self-test 1 (2 Jan)'],
      [2, 'Self-test 2 monologue passed', '60 words a minute with under 4 errors a minute.', 'Self-test 2 (13 Feb)'],
      [3, 'Self-test 3 monologue passed', '80 words a minute on your topic.', 'Self-test 3 (10 Apr)'],
      [4, 'Self-test 4 monologue passed', '100 words a minute with under 2 errors a minute.', 'Self-test 4 (5 Jun)'],
    ]),
  },
];

export const ALL_STEPS: Step[] = FAMILIES.flatMap((f) => f.steps);

export function familyOf(id: FamilyId): Family {
  return FAMILIES.find((f) => f.id === id)!;
}

export function stepById(id: string): Step | undefined {
  return ALL_STEPS.find((s) => s.id === id);
}

/**
 * What each family measured. `tests` is the set of passed self-test numbers (1–4); the rest are
 * one number each, undefined when there's nothing to measure yet.
 */
export interface Measures {
  streak?: number;
  phrases?: number;
  used?: number;
  verbs?: number;
  pace?: number;
  speaking?: number;
  writing?: number;
  tests?: number[];
}

export function isReached(step: Step, m: Measures): boolean {
  if (step.family === 'tests') return (m.tests ?? []).includes(step.target);
  const v = m[step.family];
  if (v === undefined || !Number.isFinite(v)) return false;
  return familyOf(step.family).lowerIsBetter ? v <= step.target : v >= step.target;
}

/** Steps reached now that weren't before, in family order, skipping families that are switched off. */
export function newlyReached(m: Measures, reached: Record<string, number>, off: FamilyId[] = []): Step[] {
  return ALL_STEPS.filter((s) => !off.includes(s.family) && !reached[s.id] && isReached(s, m));
}

/**
 * When several steps of a family land at once (first run, an import, a big session), celebrate
 * only the biggest one per family; the others are stored quietly.
 */
export function toCelebrate(fresh: Step[]): Step[] {
  const best = new Map<FamilyId, Step>();
  for (const s of fresh) best.set(s.family, s); // steps are listed in order, so the last wins
  return [...best.values()];
}

/** The next step of a family not yet reached, with how far along you are (0–1). */
export function nextStep(family: FamilyId, m: Measures, reached: Record<string, number>): { step: Step; progress: number } | undefined {
  const f = familyOf(family);
  const step = f.steps.find((s) => !reached[s.id] && !isReached(s, m));
  if (!step) return undefined;
  if (family === 'tests') return { step, progress: 0 };
  const v = m[family] as number | undefined;
  if (v === undefined) return { step, progress: 0 };
  if (f.lowerIsBetter) {
    // From 4 s (a slow start) down to the target.
    const start = 4000;
    return { step, progress: Math.max(0, Math.min(1, (start - v) / (start - step.target))) };
  }
  return { step, progress: Math.max(0, Math.min(1, v / step.target)) };
}

/** "63 of 100", "2.4 s", "41 min": the current number in words for the Milestones screen. */
export function formatMeasure(family: FamilyId, v: number | undefined): string {
  if (v === undefined) return 'nothing yet';
  switch (family) {
    case 'streak': return `${v} day${v === 1 ? '' : 's'}`;
    case 'verbs': return `${(v / 1000).toFixed(1)} s`;
    case 'pace': return `${Math.round(v)} words a minute`;
    case 'speaking': return v < 60 ? `${Math.round(v)} min` : `${(v / 60).toFixed(1)} hours`;
    case 'writing': return `${Math.round(v).toLocaleString('en-GB')} words`;
    default: return Math.round(v).toLocaleString('en-GB');
  }
}
