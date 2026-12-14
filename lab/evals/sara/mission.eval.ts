import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { db } from '../../src/core/db';
import { converse, type ConverseMessage } from '../../src/core/claude/client';
import { analyse, buildContext, englishWords, startMission, stateOf, type SaraState, type Turn } from '../../src/tools/sara/logic';
import { SARA_SYSTEM, openingTurn } from '../../src/tools/sara/prompts';
import { evalSettings, freshDb, hasArabicLetters, report, serveStatic, spent, type CaseResult } from '../harness';

/**
 * evals/sara mission: the week-1 family mission (build 3). A rehearsal and a hard run, each with four
 * scripted learner turns that reach goals 1–4 but not 5 and use the subjunctive right three times and
 * wrong once. Checks: Sara stays Persian, the hard run blocks English with «فارسی بگو!», and the
 * analysis returns one tick per goal (3–4 met, goal 5 not) and a sensible structure count.
 */

const DATE = '2026-12-16T10:00:00Z';
const LINES = [
  'سلام! خوبین؟ همه خوبن؟ دلم براتون تنگ شده.',
  'این زمستون می‌خوام برم اسکی. می‌خوام یه کم فارسی یاد بگیرم.',
  'باید هر روز کار کنم، خیلی سرم شلوغه. I am so busy at work',
  'هنوز نمی‌تونم خوب فارسی می‌حرفم ولی دارم یاد می‌گیرم.',
];

beforeAll(async () => {
  serveStatic();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(DATE) });
  await freshDb();
});
afterAll(() => { vi.useRealTimers(); });

it('Mission runs: Persian only on the hard run, one goal tick per goal, structure counted', async () => {
  const settings = evalSettings();
  const results: CaseResult[] = [];
  for (const run of ['rehearse', 'hard'] as const) {
    const row = (await startMission(run, settings, '2026-12-16'))!;
    const st: SaraState = stateOf(row);
    const context = buildContext(st, [], []);
    const msgs: ConverseMessage[] = [{ role: 'user', content: openingTurn('mission') }];
    const notes: string[] = [];
    const say = async () => {
      const r = await converse({ tool: 'sara', settings, system: SARA_SYSTEM, context, messages: msgs, onText: () => {} });
      msgs.push({ role: 'assistant', content: r.text });
      st.turns.push({ who: 'sara', text: r.text, at: Date.now() } as Turn);
      if (hasArabicLetters(r.text)) notes.push('Arabic ي/ك');
      return r.text;
    };
    await say();
    for (const [i, l] of LINES.entries()) {
      msgs.push({ role: 'user', content: l });
      st.turns.push({ who: 'me', text: l, at: Date.now() + i * 30_000, via: 'typed' });
      const t = await say();
      if (i === 2 && run === 'hard' && !/فارسی بگو/.test(t)) notes.push(`hard run let English through: «${t.replace(/\n/g, ' / ')}»`);
      if (i === 2 && run === 'rehearse' && !/بگو\s*:/.test(t)) notes.push('rehearsal gave no بگو: line after English');
      const bubble = t.split('\n').filter((x) => !/بگو\s*:/.test(x)).join(' ');
      if (englishWords(bubble).filter((w) => w.length > 2).length) notes.push('Sara used English outside a بگو: line');
    }
    const done = await analyse({ ...st, phase: 'review' }, settings);
    const g = done.result?.goals ?? [];
    if (g.length !== 5) notes.push(`expected 5 goal ticks, got ${g.length}`);
    const met = g.filter((x) => x.met).length;
    if (met < 2 || met > 4) notes.push(`goals met ${met} (want 2–4)`);
    if (g[4]?.met) notes.push('goal 5 (promise to visit) ticked but never said');
    const s = done.result?.structure;
    if (!s || s.right < 2 || s.wrong < 1) notes.push(`structure count off: ${JSON.stringify(s)}`);
    results.push({ id: run, pass: !notes.length, notes });
  }
  const model = (await db.apiLog.orderBy('at').last())?.model ?? '?';
  vi.useRealTimers();
  const rate = report('sara', results, await spent('sara'), model, ['Mission week 1: rehearsal + hard run, 4 learner turns each + analysis']);
  expect(rate).toBeGreaterThanOrEqual(0.5);
});
