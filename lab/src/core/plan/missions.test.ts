import { describe, expect, it } from 'vitest';
import {
  addDays, bankCheck, carriedOver, dueRerun, goalsFor, missionBaseline, missionOn, missionStatus, nextMission, roleFor, twistFor,
  MISSIONS, MISSION_WEEKS_OK, type FamilyMember, type MissionRun,
} from './missions';

const run = (p: Partial<MissionRun>): MissionRun => ({ week: 1, run: 'hard', date: '2026-12-15', goalsMet: [true, true, true, true, false], right: 3, wrong: 0, englishPerMin: 0, ...p });
const base = { accuracy: 0.5, englishPerMin: 2, runs: 3 };

describe('missions', () => {
  it('has one card per plan week, each with sibling scenes and two own twists', () => {
    expect(MISSION_WEEKS_OK).toBe(true);
    expect(MISSIONS).toHaveLength(26);
    for (const m of MISSIONS) {
      expect(m.rehearse.title).not.toBe(m.hard.title);
      expect(new Set(m.goals).size).toBe(5);
    }
  });

  it('finds this week and next week by London date', () => {
    expect(missionOn('2026-12-14')?.week).toBe(1);
    expect(missionOn('2026-12-20')?.week).toBe(1);
    expect(missionOn('2026-12-21')?.week).toBe(2);
    expect(nextMission('2026-12-20')?.week).toBe(2);
    expect(missionOn('2026-12-01')?.week).toBe(1); // before the plan: week 1 is coming
  });

  it('makes a scene personal from the Family Map, relations only', () => {
    const fam: FamilyMember[] = [{ id: 'a', relation: 'grandma', city: 'Ilam', age: 'older', address: 'shoma', speed: 'slow', facts: ['retired teacher', ''] }];
    const role = roleFor(MISSIONS[0]!.hard, fam);
    expect(role).toContain('Ilam');
    expect(role).toContain('شما');
    expect(role).toContain('retired teacher');
    expect(roleFor(MISSIONS[0]!.rehearse, fam)).toBe(MISSIONS[0]!.rehearse.role); // no khaleh on the map
  });

  it('banks on 4 of 5 goals, the structure at baseline + 15 points on 3+ uses, and half the English', () => {
    expect(bankCheck(run({}), base).banks).toBe(true);
    expect(bankCheck(run({ goalsMet: [true, true, true, false, false] }), base).goals).toBe(false);
    expect(bankCheck(run({ right: 2, wrong: 0 }), base).structure).toBe(false); // only 2 uses
    expect(bankCheck(run({ right: 3, wrong: 3 }), base).structure).toBe(false); // 50% < 65%
    expect(bankCheck(run({ englishPerMin: 1.5 }), base).english).toBe(false); // > half of 2
    expect(bankCheck(run({ englishPerMin: 5 }), { accuracy: 0.6, englishPerMin: Infinity, runs: 0 }).english).toBe(true); // no baseline yet
  });

  it('takes the baseline from the first three runs', () => {
    expect(missionBaseline([run({})]).runs).toBe(1);
    const b = missionBaseline([run({ date: '2026-12-14', right: 1, wrong: 1, englishPerMin: 4 }), run({ date: '2026-12-15', right: 2, wrong: 2, englishPerMin: 2 }), run({ date: '2026-12-16', right: 0, wrong: 2, englishPerMin: 3 }), run({ date: '2026-12-20', right: 9, wrong: 0, englishPerMin: 0 })]);
    expect(b).toEqual({ accuracy: 0.5, englishPerMin: 3, runs: 3 });
  });

  it('splits after two failed hard runs, banks when both halves pass, then schedules +1/+3/+8-week reruns', () => {
    const fail = (d: string) => run({ date: d, goalsMet: [true, false, false, false, false] });
    let st = missionStatus(1, [run({ run: 'rehearse', date: '2026-12-14' }), fail('2026-12-15'), fail('2026-12-16')], base);
    expect(st).toMatchObject({ rehearsals: 1, hardRuns: 2, part: 1, banked: false });
    expect(goalsFor(MISSIONS[0]!, 1)).toHaveLength(3);
    const half = (d: string, part: 1 | 2) => run({ date: d, part, goalsMet: [true, true, true] });
    st = missionStatus(1, [fail('2026-12-15'), fail('2026-12-16'), half('2026-12-17', 1)], base);
    expect(st.part).toBe(2);
    const all = [fail('2026-12-15'), fail('2026-12-16'), half('2026-12-17', 1), half('2026-12-18', 2)];
    st = missionStatus(1, all, base);
    expect(st.banked).toBe(true);
    expect(st.reruns.map((r) => r.due)).toEqual([addDays('2026-12-18', 7), addDays('2026-12-18', 21), addDays('2026-12-18', 56)]);
    expect(dueRerun('2026-12-24', all, base)).toBeUndefined();
    expect(dueRerun('2026-12-25', all, base)?.week).toBe(1);
    const done = [...all, run({ run: 'rerun', date: '2026-12-26' })];
    expect(dueRerun('2026-12-27', done, base)).toBeUndefined();
  });

  it('carries over the latest unbanked mission and gives each run a new twist', () => {
    expect(carriedOver('2026-12-23', [], base)?.week).toBe(1);
    expect(carriedOver('2026-12-23', [run({ date: '2026-12-16' })], base)).toBeUndefined();
    expect(twistFor(MISSIONS[0]!, 0)).not.toBe(twistFor(MISSIONS[0]!, 1));
    expect(twistFor(MISSIONS[0]!, 6)).toBe(twistFor(MISSIONS[0]!, 0));
  });
});
