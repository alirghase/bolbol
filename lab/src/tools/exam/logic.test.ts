// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, DEFAULT_SETTINGS, metricSeries, type Settings } from '../../core/db';
import { hasArabicLetters } from '../../core/fa';
import type { MarkOut } from './schema';

const calls: { route: string; input: string }[] = [];
let next: (input: string, n: number) => MarkOut | object = () => mark(4);
vi.mock('../../core/claude/client', () => ({
  ClaudeError: class extends Error {},
  parse: vi.fn(async (o: { route: string; input: string }) => {
    calls.push({ route: o.route, input: o.input });
    return { data: next(o.input, calls.length), costUsd: 0.03, model: 'claude-opus-5-5', cacheRead: 0, persianFixes: 0 };
  }),
}));

const { PROMPTS, TASKS, promptIndex, promptFor } = await import('./tasks');
const L = await import('./logic');

const settings: Settings = { ...DEFAULT_SETTINGS, redactNames: ['مریم'], keys: { anthropic: 'sk-ant-test' } };

function mark(n: number, over: Partial<Record<'task' | 'range' | 'accuracy' | 'coherence' | 'register', number>> = {}): MarkOut {
  const c = (k: keyof typeof over) => ({ score: over[k] ?? n, evidence: '«می‌رم» ok' });
  return {
    criteria: { task: c('task'), range: c('range'), accuracy: c('accuracy'), coherence: c('coherence'), register: c('register') },
    englishWords: 1, summary: 'Fine.', topFix: { wrong: 'من رفتم خونه دیروز', right: 'دیروز رفتم خونه', why: 'Time first.' },
    errors: [{ type: 'word.order', wrong: 'رفتم خونه دیروز', right: 'دیروز رفتم خونه', context: 'دیروز رفتم خونه.', explanation: 'Time goes first.', severity: 1, selfCorrected: false }],
  };
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  calls.length = 0;
  next = () => mark(4);
});

describe('prompt bank', () => {
  it('has a fresh prompt for every task, every month from the December baseline to the June re-sit', () => {
    for (const t of TASKS) {
      expect(PROMPTS[t.id]).toHaveLength(7);
      const n = PROMPTS[t.id][0]!.lines?.length ?? 0;
      for (const p of PROMPTS[t.id]) {
        expect(p.lines?.length ?? 0).toBe(n);
        for (const l of p.lines ?? []) expect(hasArabicLetters(l)).toBe(false);
      }
      expect(new Set(PROMPTS[t.id].map((p) => JSON.stringify(p))).size).toBe(7);
    }
  });
  it('keeps the exam shapes: 4 interview questions, 3 taarof offers, 1 follow-up, 1 claim', () => {
    expect(PROMPTS.s1[0]!.lines).toHaveLength(4);
    expect(PROMPTS.s4[0]!.lines).toHaveLength(3);
    expect(PROMPTS.s5[0]!.lines).toHaveLength(1);
    expect(PROMPTS.s6[0]!.lines).toHaveLength(1);
    expect(PROMPTS.s1[0]!.lines![2]).toContain('می‌زنی');
  });
  it('maps months to prompts: Dec 2026 = 0, 9 Jan 2027 = 1 … 9 Jun 2027 = 6', () => {
    expect(promptIndex(new Date('2026-12-20T10:00:00Z'))).toBe(0);
    expect(promptIndex(new Date('2026-11-01T10:00:00Z'))).toBe(0);
    expect(promptIndex(new Date('2027-01-09T10:00:00Z'))).toBe(1);
    expect(promptIndex(new Date('2027-06-09T10:00:00Z'))).toBe(6);
    expect(promptFor('s6', new Date('2027-03-09T10:00:00Z'))).toBe(PROMPTS.s6[3]);
  });
});

describe('combining marks', () => {
  it('averages two marks per criterion, then the five criteria', () => {
    const c = L.combineMarks([mark(4), mark(3, { task: 4 })]);
    expect(c.scores.task).toBe(4);
    expect(c.scores.range).toBe(3.5);
    expect(c.score).toBe(3.6);
    expect(c.marks).toBe(2);
  });
  it('takes the middle of three, so one outlier examiner cannot move the result', () => {
    const c = L.combineMarks([mark(4), mark(1), mark(4)]);
    expect(c.score).toBe(4);
  });
  it('clamps scores to 0–5', () => {
    expect(L.combineMarks([mark(9)]).score).toBe(5);
  });
  it('asks for a third mark only when a criterion differs by more than a point', () => {
    expect(L.needsThird(mark(4), mark(3))).toBe(false);
    expect(L.needsThird(mark(4), mark(4, { accuracy: 2 }))).toBe(true);
  });
});

describe('targets', () => {
  it('follows the plan: no target in December, B2 rising 2.5 → 3 → 3.5 → 4, C1 from April', () => {
    expect(L.target('s1', 0)).toBeUndefined();
    expect(L.target('s1', 1)).toBe(4);
    expect(L.target('s3', 1)).toBe(3.5);
    expect(L.target('s4', 1)).toBe(3);
    expect([1, 2, 3, 4, 6].map((i) => L.target('s5', i))).toEqual([2.5, 3, 3.5, 4, 4]);
    expect(L.target('s6', 3)).toBeUndefined();
    expect(L.target('s6', 4)).toBe(3);
    expect(L.target('s6', 6)).toBe(3.5);
    expect(L.target('w', 2)).toBe(3);
  });
});

describe('a full test', () => {
  it('stores answers with names hidden, double-marks, and writes metrics and errors under "exam"', async () => {
    let s = await L.createExam('full', TASKS.map((t) => t.id), new Date('2026-12-20T10:00:00Z'));
    for (const t of TASKS) s = await L.saveAnswer(s, t.id, t.id === 's1' ? 'اسمم علیه، با مریم زندگی می‌کنم' : 'دیروز رفتم خونه', 'typed', settings, 60);
    expect(L.stateOf(s).answers.s1!.text).not.toContain('مریم');
    expect(L.nextTask(L.stateOf(s))).toBeUndefined();
    s = await L.markAll(s, settings);
    expect(calls).toHaveLength(14); // 7 answers × 2 independent marks, no disagreements
    expect(calls.every((c) => c.route === 'correct')).toBe(true);
    const st = L.stateOf(s);
    expect(st.stage).toBe('done');
    expect(s.tool).toBe('exam');
    expect(L.speakingScore(st)).toBe(4);
    expect((await metricSeries('exam.s3')).map((m) => m.value)).toEqual([4]);
    expect((await metricSeries('exam.speaking'))[0]!.tags).toEqual({ kind: 'full', month: '2026-12' });
    const errs = await db.errors.toArray();
    expect(errs).toHaveLength(7); // one examiner's list per task, so nothing is logged twice
    expect(errs.every((e) => e.source.tool === 'exam')).toBe(true);
    expect(errs.find((e) => e.source.note === 'w')!.channel).toBe('writing');
    expect(st.costUsd).toBeCloseTo(0.42);
  });

  it('gets a third mark when the first two disagree', async () => {
    next = (_i, n) => (n === 2 ? mark(4, { accuracy: 1 }) : mark(4));
    let s = await L.createExam('practice', ['s2']);
    s = await L.saveAnswer(s, 's2', 'آشپزخونه‌مون کوچیکه', 'typed', settings);
    s = await L.markAll(s, settings);
    expect(calls).toHaveLength(3);
    expect(L.stateOf(s).answers.s2!.final!.marks).toBe(3);
    expect(L.stateOf(s).answers.s2!.final!.scores.accuracy).toBe(4);
  });

  it('scores a skipped task 0 without calling Claude', async () => {
    let s = await L.createExam('full', ['s6']);
    s = await L.saveAnswer(s, 's6', '', 'typed', settings);
    s = await L.markAll(s, settings);
    expect(calls).toHaveLength(0);
    expect(L.stateOf(s).answers.s6!.final!.score).toBe(0);
  });

  it('keeps every finished mark when a call fails, and carries on after Retry', async () => {
    let s = await L.createExam('full', ['s1', 's2']);
    s = await L.saveAnswer(s, 's1', 'سلام', 'typed', settings);
    s = await L.saveAnswer(s, 's2', 'خونه‌مون', 'typed', settings);
    next = (input) => { if (input.includes('Describe')) throw new Error('offline'); return mark(4); };
    await expect(L.markAll(s, settings)).rejects.toThrow('offline');
    const saved = (await db.sessions.get(s.id))!;
    expect(L.stateOf(saved).answers.s1!.final).toBeDefined();
    next = () => mark(3);
    const done = await L.markAll(saved, settings);
    expect(L.stateOf(done).answers.s1!.final!.score).toBe(4);
    expect(L.stateOf(done).answers.s2!.final!.score).toBe(3);
  });
});

describe('trust checks', () => {
  it('re-marks the baseline and records how far the examiner moved', async () => {
    let s = await L.createExam('full', ['s1', 's3'], new Date('2026-12-20T10:00:00Z'));
    s = await L.saveAnswer(s, 's1', 'سلام، اسمم علیه', 'typed', settings);
    s = await L.saveAnswer(s, 's3', 'دیروز رفتم خونه', 'typed', settings);
    await L.markAll(s, settings);
    next = (input) => (input.includes('past') || input.includes('Past') ? mark(3) : mark(4));
    const d = (await L.driftCheck(settings))!;
    expect(L.stateOf(d).kind).toBe('drift');
    expect(L.stateOf(d).drift).toBe(0.5);
    expect((await metricSeries('exam.drift'))[0]!.value).toBe(0.5);
    expect(await metricSeries('exam.speaking')).toHaveLength(0 + 1); // the drift run adds no score
    expect(await db.errors.count()).toBe(2); // and no errors
  });

  it('voids a test when more than 15% of marks are disputed', async () => {
    let s = await L.createExam('full', ['s1', 's2', 's3', 's4', 's5', 's6', 'w']);
    for (const t of L.stateOf(s).tasks) s = await L.saveAnswer(s, t, 'سلام', 'typed', settings);
    s = await L.markAll(s, settings);
    s = await L.setDisputed(s, 's1', true);
    expect(L.isVoid(L.stateOf(s))).toBe(false); // 1 of 7 = 14%
    s = await L.setDisputed(s, 's2', true);
    expect(L.isVoid(L.stateOf(s))).toBe(true);
  });

  it('makes a practice sibling prompt with the same number of Persian lines', async () => {
    next = () => ({ task: 'Role play. A colleague offers you the last slice of cake. Reply politely, with proper taarof.', lines: ['بفرما، این آخریش مال تو.', 'تعارف نکن دیگه!', 'پس نصفش کنیم.', 'extra'] });
    const p = await L.siblingPrompt('s4', settings);
    expect(calls[0]!.route).toBe('generate');
    expect(p.lines).toHaveLength(3);
  });
});
