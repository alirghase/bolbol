import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, DEFAULT_SETTINGS, londonDate } from '../../core/db';
import { buildContext, fixesToSay, missionPlan, missionRuns, saveStep, startMission, stateOf, type SaraState } from './logic';

const settings = { ...DEFAULT_SETTINGS, redactNames: ['Mina'], family: [{ id: 'g', relation: 'grandma' as const, city: 'Ilam', address: 'shoma' as const, speed: 'slow' as const, facts: ['calls me every Friday', 'her friend Mina visits'] }] };

describe('family missions in Sara', () => {
  beforeEach(async () => {
    // No phrase deck in tests: Use-It detection finds nothing rather than fetching.
    vi.stubGlobal('fetch', async () => new Response('{}', { status: 404 }));
    await db.delete(); await db.open();
  });

  it('starts a rehearsal with the goals and no twist, and reuses today\'s open run', async () => {
    const date = '2026-12-15';
    const s = (await startMission('rehearse', settings, date))!;
    const st = stateOf(s);
    expect(st.mode).toBe('mission');
    expect(st.mission).toMatchObject({ week: 1, run: 'rehearse', title: 'Call your aunt' });
    expect(st.mission!.goals).toHaveLength(5);
    expect(st.mission!.twist).toBeUndefined();
    const again = await startMission('rehearse', settings, londonDate(s.startedAt));
    expect(again!.id).toBe(s.id);
  });

  it('plays your grandma from the Family Map on the hard run, hides names, and hides a twist in the context', async () => {
    const s = (await startMission('hard', settings, '2026-12-16'))!;
    const st = stateOf(s);
    expect(st.mission!.role).toContain('Ilam');
    expect(st.mission!.role).not.toContain('Mina');
    expect(st.mission!.twist).toBeTruthy();
    const c = buildContext(st, [], []);
    expect(c).toContain('<mission_goals>');
    expect(c).toContain('<target_structure>');
    expect(c).toContain('فارسی بگو!');
    expect(c).toContain(st.mission!.twist!);
  });

  it('saves the learner\'s goal ticks over Claude\'s, banks a good hard run and counts it', async () => {
    const s = (await startMission('hard', settings, '2026-12-16'))!;
    const st: SaraState = {
      ...stateOf(s), phase: 'review',
      turns: [{ who: 'me', text: 'سلام مامان‌بزرگ، می‌خوام بیام ببینمتون', at: 0 }, { who: 'me', text: 'باید برم سر کار', at: 60_000 }],
      result: { errors: [], englishFallbacks: [], cards: [], praise: 'ok', goals: [0, 1, 2, 3, 4].map(() => ({ met: false, evidence: '' })), structure: { right: 4, wrong: 0 } },
    };
    const done = await saveStep(s.id, st, [], settings, [true, true, true, true, false]);
    expect(done.missionResult?.check?.banks).toBe(true);
    expect((await missionRuns())[0]).toMatchObject({ week: 1, run: 'hard', goalsMet: [true, true, true, true, false], right: 4 });
    expect((await missionPlan(londonDate()))?.card).toBeTruthy();
  });

  it('Fix ×3 falls back to the learner\'s own recent errors', async () => {
    await db.errors.add({ id: 'e1', at: Date.now(), source: { tool: 'debrief' }, channel: 'speech', type: 'verb.mood', wrong: 'می‌خوام می‌رم', right: 'می‌خوام برم', severity: 2, selfCorrected: false, friendCorrected: false, correctUsesSince: 0 } as never);
    const f = await fixesToSay(3);
    expect(f[0]!.right).toBe('می‌خوام برم');
  });
});
