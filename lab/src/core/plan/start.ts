import type { HabitNo } from '../db/repos';
import { WEEKS, weekFor } from './plan';

/**
 * Start (missions plan, build 4, D-44): the day's rounds in order of value, each still its own tool, run
 * one after another from one button. How long the day is comes from the earned ramp: 60 minutes in week 1,
 * 90 in week 2, then 120 (60 on Saturdays), but you only move up after 5 of 7 days on target. A missed day
 * makes the next one 30 minutes; two in a row drop a level. Sundays are the 45-minute Sunday session.
 */

export type RoundId = 'daily3' | 'rehearse' | 'fix' | 'hard' | 'verbs' | 'deck' | 'listen' | 'talk' | 'write' | 'majid' | 'retell' | 'next-mission';

export interface Round {
  id: RoundId;
  name: string;
  mins: number;
  how: string;
  /** Where the round happens: a tool route (#/…) or the phrase deck (phrases/). */
  href: string;
  /** The Today block this round ticks when it is the block's last round of the day. */
  habit?: HabitNo;
  /** The shortest day that includes this round. */
  from: Level;
}

export const LEVELS = [10, 30, 60, 90, 120] as const;
export type Level = (typeof LEVELS)[number];

/** Every weekday round, in order of value (plan: stop anywhere and the best part is done). */
export const ROUNDS: Round[] = [
  { id: 'daily3', name: 'Daily Three', mins: 8, from: 10, habit: 4, href: '#/tool/mirror/story', how: 'The story ladder: 1, 3, 6 sentences, then 3 minutes. Your daily score.' },
  { id: 'rehearse', name: 'Rehearsal', mins: 12, from: 30, href: '#/tool/sara/mission/rehearse', how: "This week's family mission with Sara. Help allowed." },
  { id: 'fix', name: 'Fix ×3', mins: 5, from: 30, href: '#/tool/sara/fix', how: 'Say each of your fixes out loud three times.' },
  { id: 'hard', name: 'Hard run', mins: 12, from: 30, habit: 10, href: '#/tool/sara/mission/hard', how: 'The sibling scene: Persian only, with a surprise.' },
  { id: 'verbs', name: 'Verb Coach', mins: 8, from: 60, href: '#/tool/verb-ladder/coach', how: 'Quick questions on your #1 error.' },
  { id: 'deck', name: 'Phrase deck', mins: 15, from: 60, habit: 2, href: 'phrases/', how: 'Due cards plus 10 new phrases, out loud.' },
  { id: 'listen', name: 'Listen', mins: 20, from: 90, habit: 6, href: '#/tool/listening', how: "This week's dialogue: no text first, then the questions, then shadow 4 lines." },
  { id: 'write', name: 'Write', mins: 10, from: 90, habit: 7, href: '#/tool/daftar', how: 'The mission as a WhatsApp message in the Daftar.' },
  { id: 'talk', name: 'Talk', mins: 30, from: 120, habit: 5, href: '#/tool/debrief', how: 'Call your friend, then a 3-minute retell in Debrief. No friend: rerun an old mission with Sara.' },
];

/** Sunday, 45 minutes: an unseen Daily Three, Majid at normal speed plus a retell, next week's mission. */
export const SUNDAY: Round[] = [
  { id: 'daily3', name: 'Daily Three', mins: 8, from: 10, habit: 4, href: '#/tool/mirror/story', how: 'On a topic you have not seen.' },
  { id: 'majid', name: "Majid's episode", mins: 25, from: 30, habit: 6, href: '#/start/majid', how: 'This week\'s lesson at normal speed, no subtitles.' },
  { id: 'retell', name: 'Retell it', mins: 7, from: 30, href: '#/tool/mirror/free', how: 'Tell the episode back for 2 minutes, in Persian.' },
  { id: 'next-mission', name: "Next week's mission", mins: 5, from: 30, href: '#/start/mission', how: 'Read the card and add the relative to your Family Map.' },
];

/** The Today blocks a day at each level needs, to count as "on target". */
export const NEEDS: Record<Level, HabitNo[]> = { 10: [4], 30: [4, 10], 60: [4, 10, 2], 90: [4, 10, 2, 6, 7], 120: [4, 10, 2, 6, 7, 5] };

export const PLAN_START = WEEKS[0]!.start;

export function dayOfWeek(date: string): number {
  return new Date(`${date}T12:00:00Z`).getUTCDay(); // 0 Sunday
}

export const isSunday = (date: string) => dayOfWeek(date) === 0;
const CHRISTMAS = ['12-24', '12-25', '12-26'];

/** The plan's minutes for a date, before earning: week 1 60, week 2 90, then 120 (60 on Saturdays). */
export function plannedFor(date: string): Level {
  if (CHRISTMAS.includes(date.slice(5))) return 30;
  const w = weekFor(date);
  if (!w || w.upcoming || w.week.n === 1) return 60;
  if (w.week.n === 2) return 90;
  return dayOfWeek(date) === 6 ? 60 : 120;
}

/** The rounds for a day at a level, in order. Sundays run the Sunday session whatever the level. */
export function roundsFor(date: string, level: Level): Round[] {
  if (isSunday(date)) return SUNDAY.filter((r) => r.from <= Math.max(level, 30));
  return ROUNDS.filter((r) => r.from <= level);
}

export const totalMins = (rs: Round[]) => rs.reduce((n, r) => n + r.mins, 0);

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

const up = (l: Level): Level => LEVELS[Math.min(LEVELS.indexOf(l) + 1, LEVELS.length - 1)]!;
const down = (l: Level): Level => LEVELS[Math.max(LEVELS.indexOf(l) - 1, 1)]!; // never below 30

export interface Ramp {
  /** Minutes for today. */
  mins: Level;
  /** What the plan asks for today, and what you have earned so far. */
  planned: Level;
  earned: Level;
  /** Days on target at the earned level in the last 7 (5 moves you up). */
  onTarget: number;
  why: string;
}

/**
 * Today's minutes from the habit history (date → blocks done). Earned starts at 60 on the plan's first
 * day and moves up one level after 5 of 7 days on target; two missed days in a row drop it one level.
 * Sundays count as on target with the Daily Three alone and never move the level.
 */
export function rampFor(date: string, done: Record<string, HabitNo[]>): Ramp {
  let earned: Level = 60;
  let since = PLAN_START;
  let misses = 0;
  const hit = (d: string) => {
    const did = new Set(done[d] ?? []);
    const need = isSunday(d) ? NEEDS[10] : NEEDS[Math.min(plannedFor(d), earned) as Level];
    return need.every((h) => did.has(h));
  };
  const window = (end: string) => {
    let n = 0;
    for (let i = 0; i < 7; i++) { const d = addDays(end, -i); if (d >= since && d >= PLAN_START && hit(d)) n++; }
    return n;
  };
  for (let d = PLAN_START; d < date; d = addDays(d, 1)) {
    const any = (done[d] ?? []).length > 0;
    misses = any ? 0 : misses + 1;
    if (misses > 0 && misses % 2 === 0) { earned = down(earned); since = addDays(d, 1); }
    if (window(d) >= 5 && earned < 120) { earned = up(earned); since = addDays(d, 1); }
  }
  const planned = plannedFor(date);
  const yesterday = addDays(date, -1);
  const missedYesterday = yesterday >= PLAN_START && !(done[yesterday] ?? []).length;
  const onTarget = window(yesterday);
  let mins = Math.min(planned, earned) as Level;
  let why: string;
  if (CHRISTMAS.includes(date.slice(5))) why = 'Christmas: a 30-minute day.';
  else if (missedYesterday) { mins = Math.min(mins, 30) as Level; why = 'You missed yesterday, so today is 30 minutes. No making up lost time.'; }
  else if (earned < planned) why = `The plan says ${planned} minutes; you move up from ${earned} after 5 of 7 days on target (${onTarget} so far).`;
  else why = planned === 60 && dayOfWeek(date) === 6 ? 'Saturday is a 60-minute day.' : `${mins} minutes, earned.`;
  if (isSunday(date)) why = 'Sunday session: 45 minutes.';
  return { mins, planned, earned, onTarget, why };
}
