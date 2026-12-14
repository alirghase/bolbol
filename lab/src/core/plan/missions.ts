import { db } from '../db';
import { WEEKS, weekFor } from './plan';

/**
 * Weekly family missions (missions plan, build 3, D-43). One real job a week: rehearse it with Sara
 * (help allowed), then the hard run is a sibling scene with a hidden twist and no English. A hard run
 * that reaches 4 of 5 goals, with the week's structure right often enough and little English, banks the
 * mission; banked missions come back at +1, +3 and +8 weeks with a new twist; two failed hard runs split
 * a mission into two smaller ones.
 *
 * The Family Map holds relations only (khaleh, amoo), never names: each relative the learner adds makes
 * the scenes theirs (city, شما or تو, speed, three facts). Everything here is written by hand and runs on
 * the device: no Claude call makes a mission.
 */

export * from './mission-cards';
import { MISSIONS, TWISTS, type FamilyMember, type MissionCard, type Scene } from './mission-cards';

export function missionFor(week: number): MissionCard | undefined {
  return MISSIONS.find((m) => m.week === week);
}

/** This week's mission for a London date; before week 1, week 1; after week 26, none. */
export function missionOn(date: string): MissionCard | undefined {
  const w = weekFor(date);
  return w ? missionFor(w.week.n) : undefined;
}

/** Next week's mission card (shown on Sundays). */
export function nextMission(date: string): MissionCard | undefined {
  const w = weekFor(date);
  if (!w) return undefined;
  return missionFor(w.upcoming ? 1 : w.week.n + 1);
}

/** The relative from the Family Map who plays a scene: the same relation if there is one. */
export function relativeFor(scene: Scene, family: FamilyMember[]): FamilyMember | undefined {
  return family.find((f) => f.relation === scene.relation);
}

const SPEED = { slow: 'slowly and clearly', normal: 'at a normal pace', fast: 'fast, like a native' } as const;
const AGE = { young: 'young', middle: 'middle-aged', older: 'older' } as const;

/** The role line Sara plays, made personal from the Family Map when the relative is on it. */
export function roleFor(scene: Scene, family: FamilyMember[]): string {
  const f = relativeFor(scene, family);
  if (!f) return scene.role;
  const bits = [
    f.age ? `${AGE[f.age]}` : '',
    f.city ? `living in ${f.city}` : '',
    f.address === 'shoma' ? 'speaks to me formally with شما and expects شما back' : 'speaks to me with تو',
    `talks ${SPEED[f.speed]}`,
  ].filter(Boolean);
  const facts = f.facts.map((x) => x.trim()).filter(Boolean);
  return `${scene.role}. About them: ${bits.join(', ')}${facts.length ? `; ${facts.join('; ')}` : ''}`;
}

export type RunKind = 'rehearse' | 'hard' | 'rerun';

/** What a finished mission run left behind (stored inside the Sara session). */
export interface MissionRun {
  week: number;
  run: RunKind;
  date: string;
  /** Which goals were reached, after the learner checked Claude's ticks. */
  goalsMet: boolean[];
  /** Uses of the week's structure in the learner's lines. */
  right: number;
  wrong: number;
  englishPerMin: number;
  /** For a split mission: which half this run was for. */
  part?: 1 | 2;
}

/** The goals a run is judged on: all five, or one half of a split mission. */
export function goalsFor(card: MissionCard, part?: 1 | 2): string[] {
  if (part === 1) return card.goals.slice(0, 3);
  if (part === 2) return card.goals.slice(2);
  return [...card.goals];
}

/** Goals needed to pass: 4 of 5, or all 3 of a split half. */
export const goalsNeeded = (n: number) => Math.ceil(n * 0.8);

export interface MissionBaseline { accuracy: number; englishPerMin: number; runs: number }

function median(xs: number[]): number {
  const v = [...xs].sort((a, b) => a - b);
  const m = Math.floor(v.length / 2);
  return v.length % 2 ? v[m]! : (v[m - 1]! + v[m]!) / 2;
}

/**
 * The learner's own starting point, from their first three mission runs of any kind: how often the
 * week's structure came out right, and English words a minute. Until three runs exist the structure bar
 * starts at 60% and English isn't gated, so nothing fails on a number that hasn't been measured.
 */
export function missionBaseline(runs: MissionRun[]): MissionBaseline {
  const first = [...runs].sort((a, b) => a.date.localeCompare(b.date)).slice(0, 3);
  if (first.length < 3) return { accuracy: 0.6, englishPerMin: Infinity, runs: first.length };
  const acc = first.map((r) => (r.right + r.wrong ? r.right / (r.right + r.wrong) : 0));
  return { accuracy: median(acc), englishPerMin: median(first.map((r) => r.englishPerMin)), runs: 3 };
}

export interface BankCheck { banks: boolean; goals: boolean; structure: boolean; english: boolean }

/**
 * Banking (plan): enough goals, the target structure right at baseline + 15 points on 3 or more uses,
 * and English at most half the baseline (a floor of 0.2 a minute, so a near-zero baseline doesn't ask for
 * perfection on a noisy count).
 */
export function bankCheck(run: MissionRun, base: MissionBaseline): BankCheck {
  const met = run.goalsMet.filter(Boolean).length;
  const goals = met >= goalsNeeded(run.goalsMet.length);
  const uses = run.right + run.wrong;
  const structure = uses >= 3 && run.right / uses >= Math.min(0.95, base.accuracy + 0.15);
  const english = !Number.isFinite(base.englishPerMin) || run.englishPerMin <= Math.max(base.englishPerMin / 2, 0.2);
  return { banks: goals && structure && english, goals, structure, english };
}

export interface MissionStatus {
  week: number;
  rehearsals: number;
  hardRuns: number;
  /** Failed hard runs since the last pass (for the split rule). */
  fails: number;
  /** Split after two failed hard runs: the half being worked on now. */
  part?: 1 | 2;
  banked: boolean;
  bankedOn?: string;
  /** Rerun dates (+1, +3, +8 weeks after banking) and whether each was done. */
  reruns: { due: string; done: boolean }[];
  /** Best hard-run goals so far, e.g. 3 of 5. */
  best?: { met: number; of: number };
}

export function addDays(date: string, n: number): string {
  const d = new Date(`${date}T12:00:00Z`);
  d.setUTCDate(d.getUTCDate() + n);
  return d.toISOString().slice(0, 10);
}

export const RERUN_WEEKS = [1, 3, 8] as const;

/** Where a mission stands, from its runs (oldest first is not required). */
export function missionStatus(week: number, all: MissionRun[], base: MissionBaseline): MissionStatus {
  const runs = all.filter((r) => r.week === week).sort((a, b) => a.date.localeCompare(b.date));
  const st: MissionStatus = { week, rehearsals: 0, hardRuns: 0, fails: 0, banked: false, reruns: [] };
  let partsBanked = new Set<number>();
  for (const r of runs) {
    if (r.run === 'rehearse') { st.rehearsals++; continue; }
    if (r.run === 'rerun') continue;
    st.hardRuns++;
    const met = r.goalsMet.filter(Boolean).length;
    if (!r.part && (!st.best || met / r.goalsMet.length > st.best.met / st.best.of)) st.best = { met, of: r.goalsMet.length };
    if (st.banked) continue;
    const ok = bankCheck(r, base).banks;
    if (ok && !r.part) { st.banked = true; st.bankedOn = r.date; st.fails = 0; st.part = undefined; continue; }
    if (ok && r.part) {
      partsBanked.add(r.part);
      st.fails = 0;
      if (partsBanked.has(1) && partsBanked.has(2)) { st.banked = true; st.bankedOn = r.date; st.part = undefined; }
      else st.part = partsBanked.has(1) ? 2 : 1;
      continue;
    }
    st.fails++;
    if (!st.part && st.fails >= 2) { st.part = 1; st.fails = 0; partsBanked = new Set(); }
  }
  if (st.bankedOn) {
    const later = runs.filter((r) => r.run === 'rerun' && r.date > st.bankedOn!).map((r) => r.date);
    st.reruns = RERUN_WEEKS.map((w) => addDays(st.bankedOn!, w * 7)).map((due, i) => ({ due, done: later.length > i }));
  }
  return st;
}

/** The banked mission whose rerun is due soonest on or before `date`, if any. */
export function dueRerun(date: string, all: MissionRun[], base: MissionBaseline): MissionStatus | undefined {
  const weeks = [...new Set(all.map((r) => r.week))];
  return weeks
    .map((w) => missionStatus(w, all, base))
    .filter((m) => m.reruns.some((r) => !r.done && r.due <= date))
    .sort((a, b) => a.reruns.find((r) => !r.done)!.due.localeCompare(b.reruns.find((r) => !r.done)!.due))[0];
}

/** An earlier mission that was never banked, most recent first: the Talk round reruns it when nothing is due. */
export function carriedOver(date: string, all: MissionRun[], base: MissionBaseline): MissionCard | undefined {
  const now = weekFor(date);
  if (!now || now.upcoming) return undefined;
  for (let n = now.week.n - 1; n >= 1; n--) {
    if (!missionStatus(n, all, base).banked) return missionFor(n);
  }
  return undefined;
}

/** The twist for the k-th hard run or rerun of a mission: its own two first, then the shared ones. */
export function twistFor(card: MissionCard, k: number): string {
  const all = [...card.twists, ...TWISTS];
  return all[k % all.length]!;
}

/** Sanity: one mission for every plan week. */
export const MISSION_WEEKS_OK = WEEKS.every((w) => missionFor(w.n));

/** Every finished mission run, read from the Sara sessions that hold them (newest first). */
export async function savedMissionRuns(): Promise<MissionRun[]> {
  const rows = (await db.sessions.where('tool').equals('sara').toArray()).sort((a, b) => b.startedAt - a.startedAt);
  return rows.map((s) => (s.analysis as { missionResult?: MissionRun & { check?: unknown } } | undefined)?.missionResult)
    .filter((r): r is MissionRun & { check?: unknown } => !!r)
    .map(({ check: _check, ...r }) => r);
}
