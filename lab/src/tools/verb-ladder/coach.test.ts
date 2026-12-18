import { beforeEach, describe, expect, it } from 'vitest';
import { db, metricSeries } from '../../core/db';
import { cellId } from '../../core/fa/verbs';
import {
  buildInput, cellFor, directive, enKey, faKey, finishSession, localCheck, nextKind, prepare, recordResult, settle, starter, startSession,
  streaks, trKey, weakSpots, type Result,
} from './coach-logic';
import { CoachTurn, type Feedback, type Question } from './coach-schema';
import { KINDS } from './coach-prompts';

beforeEach(async () => {
  await db.delete();
  await db.open();
});

const Z = '‌';
const q = (over: Partial<Question> = {}): Question => ({
  kind: 'fill', ask: 'Fill the blank (رسیدن، ما)', fa: 'باید زود ___', faTr: 'baayad zood ___', hint: '',
  answers: [{ fa: 'برسیم', tr: 'beresim', en: 'we should arrive' }], verb: 'residan', form: 'subjunctive', person: '1p', pattern: 'triggers', ...over,
});
const res = (verdict: Result['verdict'], over: Partial<Question> = {}): Result => ({ q: q(over), answer: 'x', via: 'typed', verdict, ms: 3000, at: 1 });
const fb = (over: Partial<Feedback> = {}): Feedback => ({
  verdict: 'wrong', heard: 'می‌رسیم', right: { fa: 'برسیم', tr: 'beresim', en: 'we arrive (subjunctive)' }, formal: '', note: 'After باید, use the subjunctive with ب.',
  parts: ['ب', 'رس', 'یم'], example: null, errorType: 'verb.subjunctive', ...over,
});

describe('answers in script or Finglish', () => {
  it('accepts Persian with or without ZWNJ, Arabic letters or punctuation', () => {
    const a = prepare(q({ answers: [{ fa: `می${Z}رسیم`, tr: 'miresim', en: '' }], kind: 'conjugate', form: 'present', person: '1p' }));
    expect(localCheck(a, 'میرسیم')).toBe('matched');
    expect(localCheck(a, 'می‌رسيم!')).toBe('matched');
    expect(localCheck(a, 'می‌پرسیم')).toBe('no match');
  });
  it('ignores small transliteration differences', () => {
    expect(trKey('baayad zood beresim')).toBe(trKey('bayad zud beresim'));
    expect(trKey("Neshoon bedeh")).toBe(trKey('neshun bede h'));
    expect(trKey('gereftam')).toBe(trKey('ggereftam'));
    const a = prepare(q());
    expect(localCheck(a, 'Beresim')).toBe('matched');
    expect(localCheck(a, 'miresim')).toBe('no match');
  });
  it('checks English for Persian → English questions', () => {
    const a = prepare(q({ kind: 'fa-en', answers: [{ fa: 'نتونست پیداش کنه', tr: '', en: "He couldn't find it / she couldn't find it" }] }));
    expect(localCheck(a, "she couldn't find it.")).toBe('matched');
    expect(enKey('To arrive')).toBe('arrive');
  });
  it('keys Persian without punctuation', () => {
    expect(faKey('برسیم؟')).toBe(faKey('برسیم'));
  });
});

describe('the engine backs up Claude', () => {
  it('maps a question to its verb cell', () => {
    expect(cellFor(q())).toBe(cellId('residan', 'subjunctive', '1p'));
    expect(cellFor(q({ verb: 'other' }))).toBeUndefined();
    expect(cellFor(q({ form: 'imperative', person: '1s' }))).toBeUndefined();
  });
  it('puts the engine form first when a conjugation answer is wrong', () => {
    const a = prepare(q({ kind: 'conjugate', form: 'past', person: '1p', answers: [{ fa: 'رسیدیمم', tr: 'residimam', en: 'we arrived' }] }));
    expect(a.q.answers[0]!.fa).toBe('رسیدیم');
    expect(localCheck(a, 'رسیدیم')).toBe('matched');
  });
  it('also accepts the written form of a spoken answer', () => {
    const a = prepare(q({ kind: 'conjugate', verb: 'tavanestan', form: 'past', person: '3s', answers: [{ fa: 'تونست', tr: 'toonest', en: 'could' }] }));
    expect(localCheck(a, 'توانست')).toBe('matched');
  });
});

describe('adapting difficulty (the learner’s rules)', () => {
  it('steps up after 3 right in a row on a pattern', () => {
    expect(directive([res('correct'), res('correct')]).level).toBe('same');
    expect(directive([res('correct'), res('almost'), res('correct')]).level).toBe('harder');
    expect(directive([res('correct', { pattern: 'past' }), res('correct'), res('correct')]).level).toBe('same');
  });
  it('makes it easier with a hint after 2 misses in a row', () => {
    const d = directive([res('correct'), res('wrong'), res('wrong')]);
    expect(d.level).toBe('easier');
    expect(d.text).toMatch(/hint/);
    expect(streaks([res('wrong'), res('wrong'), res('wrong')]).wrong).toBe(3);
  });
  it('rotates through every sentence exercise, never a verb on its own', () => {
    expect(nextKind([])).toBe('fill');
    const done: Result[] = [];
    const seen = new Set<string>();
    for (let i = 0; i < KINDS.length * 2; i++) {
      const k = nextKind(done);
      seen.add(k);
      done.push(res('correct', { kind: k }));
    }
    expect(seen.has('conjugate')).toBe(false);
    expect(seen.size).toBe(KINDS.length - 1);
    expect(buildInput({ focus: { kind: 'mixed' }, results: [], earlier: [] })).toMatch(/Never ask for a verb on its own/);
  });
  it('asks for a summary every 10 questions', () => {
    const nine = Array.from({ length: 9 }, () => res('correct'));
    expect(buildInput({ focus: { kind: 'mixed' }, results: nine, earlier: [] })).toContain('summary due: no');
    expect(buildInput({ focus: { kind: 'mixed' }, results: [...nine, res('wrong')], earlier: [] })).toContain('summary due: yes');
  });
  it('tells Claude what keeps going wrong, today and before', () => {
    const w = weakSpots([res('wrong'), res('wrong', { verb: 'porsidan', person: '3p' }), res('correct')], ['رسیدن past we']);
    expect(w.join(' ')).toMatch(/رسیدن \(1×\)/);
    expect(w.join(' ')).toMatch(/subjunctive \(2×\)/);
    expect(w.at(-1)).toMatch(/earlier sessions/);
  });
  it('sends the last question, the answer and the app check', () => {
    const input = buildInput({ focus: { kind: 'verb', verb: 'residan' }, results: [], earlier: [], asked: prepare(q()), answer: 'میرسیم', via: 'spoken', check: 'no match' });
    expect(input).toContain('<answer via="spoken">میرسیم</answer>');
    expect(input).toContain('<app_check>no match</app_check>');
    expect(input).toContain('one verb: رسیدن');
  });
});

describe('turns', () => {
  it('a first turn has no feedback; the app’s match always counts as right', () => {
    const turn = CoachTurn.parse({ feedback: fb(), summary: null, question: q() });
    expect(settle(turn, undefined).feedback).toBeNull();
    expect(settle(turn, 'matched').feedback!.verdict).toBe('correct');
    expect(settle({ ...turn, feedback: fb({ verdict: 'correct' }) }, 'gave up').feedback!.verdict).toBe('wrong');
  });
  it('starts instantly from the engine where it can', () => {
    const s = starter({ kind: 'verb', verb: 'residan' }, () => 0.1)!;
    expect(s.kind).toBe('fill');
    expect(s.fa).toContain('___');
    expect(prepare(s).fa).toContain(faKey(s.answers[0]!.fa));
    expect(s.verb).toBe('residan');
    expect(s.answers[0]!.fa).toBeTruthy();
    expect(starter({ kind: 'pattern', pattern: 'compound' }, () => 0.4)!.verb).toMatch(/-(kardan|dadan)$/);
    expect(starter({ kind: 'pattern', pattern: 'clitic' })).toBeUndefined();
  });
});

describe('mistakes reach the error log and the Ladder', () => {
  it('a wrong answer adds an error row and brings the cell back with FSRS', async () => {
    const id = await startSession({ kind: 'mixed' });
    const a = prepare(q());
    const r: Result = { q: a.q, cell: a.cell, answer: 'میرسیم', via: 'typed', verdict: 'wrong', ms: 4000, at: Date.now() };
    await recordResult(id, [r], r, fb());
    const errors = await db.errors.toArray();
    expect(errors).toHaveLength(1);
    expect(errors[0]).toMatchObject({ type: 'verb.subjunctive', right: 'برسیم', context: 'باید زود برسیم', source: { tool: 'verb-coach', sessionId: id } });
    const reviews = await db.reviews.toArray();
    expect(reviews[0]).toMatchObject({ cardId: cellId('residan', 'subjunctive', '1p'), rating: 1, tool: 'verb-coach' });
    const card = await db.cards.get(cellId('residan', 'subjunctive', '1p'));
    expect(card!.fsrs.due).toBeLessThan(Date.now() + 15 * 60_000);
  });
  it('right answers log a Good review and no error; finishing saves the metric', async () => {
    const id = await startSession({ kind: 'mixed' });
    const a = prepare(q());
    const rs: Result[] = [];
    for (let i = 0; i < 3; i++) {
      const r: Result = { q: a.q, cell: a.cell, answer: 'برسیم', via: 'typed', verdict: i === 2 ? 'wrong' : 'correct', ms: 2000, at: Date.now() };
      rs.push(r);
      await recordResult(id, [...rs], r, fb({ verdict: r.verdict, errorType: r.verdict === 'wrong' ? 'verb.subjunctive' : null }));
    }
    expect(await db.errors.count()).toBe(1);
    expect((await db.reviews.toArray()).map((x) => x.rating)).toEqual([3, 3, 1]);
    const done = await finishSession(id, rs);
    expect(done).toMatchObject({ n: 3, right: 2 });
    expect((await metricSeries('verbs.coachAccuracy'))[0]!.value).toBeCloseTo(2 / 3);
    expect((await db.sessions.get(id))!.metrics).toEqual({ answers: 3, right: 2 });
  });
  it('Persian → English misses are not logged as production errors', async () => {
    const id = await startSession({ kind: 'mixed' });
    const a = prepare(q({ kind: 'fa-en' }));
    const r: Result = { q: a.q, cell: a.cell, answer: 'we asked', via: 'typed', verdict: 'wrong', ms: 2000, at: Date.now() };
    await recordResult(id, [r], r, fb());
    expect(await db.errors.count()).toBe(0);
    expect(await db.reviews.count()).toBe(1);
  });
});
