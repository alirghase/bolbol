import { db, londonDate, recordMetric, ulid, type ErrorRow, type SessionRow, type Settings } from '../../core/db';
import { normalise, wordCount } from '../../core/fa';
import { parse } from '../../core/claude/client';
import { clampSeverity } from '../../core/claude/schemas';
import { redact, type Redaction } from '../../core/privacy/redact';
import { MARK_SYSTEM, SIBLING_SYSTEM, markInput } from './prompts';
import { MarkOut, SiblingOut } from './schema';
import { stageByN, stagePassed } from '../../core/plan/stages';
import { TASKS, promptFor, promptIndex, taskDef, type TaskId, type TaskPrompt } from './tasks';

export const CRITERIA = ['task', 'range', 'accuracy', 'coherence', 'register'] as const;
export type Criterion = (typeof CRITERIA)[number];
export type Scores = Record<Criterion, number>;

export const CRITERION_LABEL: Record<Criterion, string> = {
  task: 'Task achievement', range: 'Range', accuracy: 'Accuracy', coherence: 'Coherence and fluency', register: 'Register and form',
};

/** Pass = average ≥ 4 (the exam's rule). */
export const PASS = 4;
/** Two marks further apart than this on any criterion get a third, independent mark. */
export const GAP = 1;
/** A re-mark of the baseline that moves more than this (average per task) voids the month's comparison. */
export const DRIFT_LIMIT = 0.5;

export interface Combined {
  scores: Scores;
  /** Average of the five criteria, to one decimal. */
  score: number;
  /** How many independent marks this came from (2, or 3 when two disagreed). */
  marks: number;
  englishWords: number;
}

export interface Answer {
  task: TaskId;
  prompt: TaskPrompt;
  /** The learner's words (names replaced), as marked. Mistakes are kept: never cleaned. */
  text: string;
  heardBy: 'transcriber' | 'browser' | 'typed';
  durationSec?: number;
  marks?: MarkOut[];
  final?: Combined;
  /** The learner thinks a mark is wrong (more than 15% disputed voids the test). */
  disputed?: boolean;
  error?: string;
}

export type ExamKind = 'full' | 'practice' | 'drift' | 'stage';

export interface ExamState {
  kind: ExamKind;
  /** London month this test belongs to, YYYY-MM. */
  month: string;
  /** Prompt index: 0 = Dec 2026 baseline … 6 = Jun 2027. */
  index: number;
  tasks: TaskId[];
  answers: Partial<Record<TaskId, Answer>>;
  redactions: Redaction[];
  costUsd: number;
  stage: 'answering' | 'marking' | 'done';
  /** Drift checks: the baseline session re-marked, and how far it moved. */
  driftOf?: string;
  drift?: number;
  /** Stage tests: which stage, and whether it was passed. */
  stageNo?: number;
  passed?: boolean;
}

// ---------- pure helpers (tested) ----------

function median(xs: number[]): number {
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

const clamp = (n: number) => Math.max(0, Math.min(5, Math.round(n)));
const round1 = (n: number) => Math.round(n * 10) / 10;

export function scoresOf(m: MarkOut): Scores {
  return Object.fromEntries(CRITERIA.map((c) => [c, clamp(m.criteria[c].score)])) as Scores;
}

/** Any criterion where two marks differ by more than GAP. */
export function needsThird(a: MarkOut, b: MarkOut): boolean {
  const x = scoresOf(a), y = scoresOf(b);
  return CRITERIA.some((c) => Math.abs(x[c] - y[c]) > GAP);
}

/** Median per criterion (the average of two, the middle of three), then the average of the five. */
export function combineMarks(marks: MarkOut[]): Combined {
  if (!marks.length) throw new Error('No marks to combine');
  const all = marks.map(scoresOf);
  const scores = Object.fromEntries(CRITERIA.map((c) => [c, median(all.map((s) => s[c]))])) as Scores;
  const score = round1(CRITERIA.reduce((n, c) => n + scores[c], 0) / CRITERIA.length);
  return { scores, score, marks: marks.length, englishWords: Math.round(median(marks.map((m) => Math.max(0, m.englishWords)))) };
}

/** Monthly gate targets from the plan (necessity plan, Monthly gates). Undefined = not tested this month. */
export function target(task: TaskId, index: number): number | undefined {
  if (index <= 0) return undefined; // December is the baseline: no pass mark, just where you start.
  switch (task) {
    case 's1': case 's2': return 4;
    case 's3': return index === 1 ? 3.5 : 4;
    case 's4': return index === 1 ? 3 : 4;
    case 's5': return [2.5, 3, 3.5][index - 1] ?? 4;
    case 's6': return index <= 3 ? undefined : index < 6 ? 3 : 3.5; // March is a first attempt, unmarked against a target.
    case 'w': return [4, 3, 3.5][index - 1] ?? 4;
  }
}

/** The average of the speaking tasks that have a final mark. */
export function speakingScore(st: ExamState): number | undefined {
  const xs = TASKS.filter((t) => t.kind === 'speak').map((t) => st.answers[t.id]?.final?.score).filter((x): x is number => x !== undefined);
  return xs.length ? round1(xs.reduce((a, b) => a + b, 0) / xs.length) : undefined;
}

/** Average absolute change per task between the baseline's marks and a re-mark of the same answers. */
export function driftBetween(base: ExamState, again: ExamState): number | undefined {
  const diffs = again.tasks
    .map((t) => [base.answers[t]?.final?.score, again.answers[t]?.final?.score] as const)
    .filter((p): p is readonly [number, number] => p[0] !== undefined && p[1] !== undefined)
    .map(([a, b]) => Math.abs(a - b));
  return diffs.length ? Math.round((diffs.reduce((a, b) => a + b, 0) / diffs.length) * 100) / 100 : undefined;
}

/** More than 15% of marked answers disputed = the test is void (necessity plan, trust rules). */
export function isVoid(st: ExamState): boolean {
  const marked = Object.values(st.answers).filter((a) => a?.final);
  if (!marked.length) return false;
  return marked.filter((a) => a!.disputed).length / marked.length > 0.15;
}

export function monthOf(date = new Date()): string {
  return londonDate(date.getTime()).slice(0, 7);
}

// ---------- storage ----------

export async function examSessions(): Promise<SessionRow[]> {
  return (await db.sessions.where('tool').equals('exam').reverse().sortBy('startedAt'));
}

export function stateOf(s: SessionRow): ExamState {
  return s.analysis as ExamState;
}

async function put(s: SessionRow, st: ExamState, status: SessionRow['status'] = s.status): Promise<SessionRow> {
  const next: SessionRow = { ...s, analysis: st, status, updatedAt: Date.now() };
  await db.sessions.put(next);
  return next;
}

/** A full test (all seven tasks, this month's prompts) or practice on one task. */
export async function createExam(kind: 'full' | 'practice', tasks: TaskId[], date = new Date(), prompt?: TaskPrompt): Promise<SessionRow> {
  const index = promptIndex(date);
  const answers: ExamState['answers'] = {};
  const st: ExamState = { kind, month: monthOf(date), index, tasks, answers, redactions: [], costUsd: 0, stage: 'answering' };
  if (prompt && tasks.length === 1) answers[tasks[0]!] = { task: tasks[0]!, prompt, text: '', heardBy: 'typed' };
  const row: SessionRow = { id: ulid(), tool: 'exam', startedAt: Date.now(), status: 'captured', analysis: st, mode: kind, updatedAt: Date.now() };
  await db.sessions.put(row);
  return row;
}

/** A stage test: that stage's own prompts, unseen, marked like the monthly test. */
export async function createStageExam(n: number, date = new Date()): Promise<SessionRow> {
  const stage = stageByN(n);
  if (!stage) throw new Error(`There is no stage ${n}.`);
  const tasks = Object.keys(stage.prompts) as TaskId[];
  const answers: ExamState['answers'] = {};
  for (const t of tasks) answers[t] = { task: t, prompt: stage.prompts[t]!, text: '', heardBy: 'typed' };
  const st: ExamState = { kind: 'stage', stageNo: n, month: monthOf(date), index: promptIndex(date), tasks, answers, redactions: [], costUsd: 0, stage: 'answering' };
  const row: SessionRow = { id: ulid(), tool: 'exam', startedAt: Date.now(), status: 'captured', analysis: st, mode: 'stage', updatedAt: Date.now() };
  await db.sessions.put(row);
  return row;
}

/** Stages passed, from the synced metrics (so every device and the tutor see the same). */
export async function passedStages(): Promise<number[]> {
  const rows = await db.metrics.where('[name+at]').between(['stage.passed', 0], ['stage.passed', Infinity]).toArray();
  return [...new Set(rows.map((r) => r.value))].sort((a, b) => a - b);
}

/** The prompt an answer uses: a practice sibling if one was set, else this month's bank prompt. */
export function promptOf(st: ExamState, task: TaskId): TaskPrompt {
  return st.answers[task]?.prompt ?? promptFor(task, monthDate(st.month));
}

function monthDate(month: string): Date {
  const [y, m] = month.split('-').map(Number);
  return new Date(Date.UTC(y!, m! - 1, 15));
}

/** Save what the learner said or wrote. Names are replaced before anything leaves the device. */
export async function saveAnswer(
  s: SessionRow, task: TaskId, raw: string, heardBy: Answer['heardBy'], settings: Settings, durationSec?: number,
): Promise<SessionRow> {
  const st = stateOf(s);
  const red = redact(normalise(raw.trim()), settings.redactNames, settings.friendName);
  const answer: Answer = { task, prompt: promptOf(st, task), text: red.text, heardBy, ...(durationSec ? { durationSec } : {}) };
  return put(s, { ...st, answers: { ...st.answers, [task]: answer }, redactions: [...st.redactions, ...red.redactions] });
}

export function nextTask(st: ExamState): TaskId | undefined {
  return st.tasks.find((t) => !st.answers[t]?.text);
}

// ---------- marking ----------

async function markOnce(a: Answer, settings: Settings, signal?: AbortSignal): Promise<{ mark: MarkOut; cost: number }> {
  const d = taskDef(a.task);
  const input = markInput({ level: d.level, name: d.name, kind: d.kind, task: a.prompt.task, lines: a.prompt.lines, register: a.prompt.register, seconds: d.talk, text: a.text });
  const r = await parse({ route: 'correct', tool: 'exam', system: MARK_SYSTEM, input, schema: MarkOut, settings, cacheSystem: true, signal });
  return { mark: r.data, cost: r.costUsd };
}

/**
 * Two independent marks in parallel; a third when they disagree by more than a point on any
 * criterion; the median of each criterion is the result (necessity plan, "double marking").
 */
export async function markAnswer(a: Answer, settings: Settings, signal?: AbortSignal): Promise<{ answer: Answer; cost: number }> {
  if (!a.text.trim()) {
    const zero = { score: 0, evidence: 'No answer.' };
    const mark: MarkOut = { criteria: { task: zero, range: zero, accuracy: zero, coherence: zero, register: zero }, englishWords: 0, summary: 'No answer was given.', topFix: { wrong: '', right: '', why: '' }, errors: [] };
    return { answer: { ...a, marks: [mark], final: combineMarks([mark]) }, cost: 0 };
  }
  const [x, y] = await Promise.all([markOnce(a, settings, signal), markOnce(a, settings, signal)]);
  const marks = [x.mark, y.mark];
  let cost = x.cost + y.cost;
  if (needsThird(x.mark, y.mark)) {
    const z = await markOnce(a, settings, signal);
    marks.push(z.mark);
    cost += z.cost;
  }
  return { answer: { ...a, marks, final: combineMarks(marks), error: undefined }, cost };
}

/**
 * Mark every answered task that has no mark yet, three tasks at a time. Saves after each task, so a
 * failure loses nothing and Retry carries on where it stopped.
 */
export async function markAll(s: SessionRow, settings: Settings, onProgress?: (done: number, of: number) => void): Promise<SessionRow> {
  let st: ExamState = { ...stateOf(s), stage: 'marking' };
  let row = await put(s, st);
  const todo = st.tasks.filter((t) => st.answers[t] && !st.answers[t]!.final);
  let done = 0;
  let failed: unknown;
  onProgress?.(0, todo.length);
  const queue = [...todo];
  const worker = async () => {
    for (let t = queue.shift(); t; t = queue.shift()) {
      try {
        const { answer, cost } = await markAnswer(st.answers[t]!, settings);
        st = { ...st, answers: { ...st.answers, [t]: answer }, costUsd: st.costUsd + cost };
        row = await put(row, st);
      } catch (e) {
        failed ??= e;
        queue.length = 0;
      }
      onProgress?.(++done, todo.length);
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  if (failed) throw failed;
  return finish(row);
}

/** Save metrics and errors once every task is marked. */
async function finish(s: SessionRow): Promise<SessionRow> {
  const st = stateOf(s);
  if (st.stage === 'done') return s;
  const tags = { kind: st.kind, month: st.month };
  const now = Date.now();
  const errors: ErrorRow[] = [];
  let passed: boolean | undefined;
  if (st.kind !== 'drift') {
    for (const t of st.tasks) {
      const a = st.answers[t];
      if (!a?.final) continue;
      await recordMetric(`exam.${t}`, a.final.score, { tool: 'exam', sessionId: s.id, tags });
      // One examiner's error list (the first), so the same mistake isn't logged twice.
      for (const e of a.marks?.[0]?.errors.slice(0, 8) ?? []) {
        errors.push({
          id: ulid(), at: now, source: { tool: 'exam', sessionId: s.id, note: t }, channel: taskDef(t).kind === 'write' ? 'writing' : 'speech',
          type: e.type, wrong: normalise(e.wrong), right: normalise(e.right), context: normalise(e.context), explanation: e.explanation,
          severity: clampSeverity(e.severity), selfCorrected: e.selfCorrected, friendCorrected: false, correctUsesSince: 0,
        });
      }
    }
    const sp = st.kind === 'full' || st.kind === 'stage' ? speakingScore(st) : undefined;
    if (sp !== undefined && st.kind === 'full') await recordMetric('exam.speaking', sp, { tool: 'exam', sessionId: s.id, tags });
    if (st.kind === 'stage' && st.stageNo) {
      const scores = st.tasks.map((t) => st.answers[t]?.final?.score).filter((x): x is number => x !== undefined);
      passed = stagePassed(sp, scores) && !isVoid(st);
      if (sp !== undefined) await recordMetric('stage.speaking', sp, { tool: 'exam', sessionId: s.id, tags: { stage: String(st.stageNo) } });
      if (passed) await recordMetric('stage.passed', st.stageNo, { tool: 'exam', sessionId: s.id });
    }
    if (errors.length) await db.errors.bulkPut(errors);
  }
  let drift: number | undefined;
  if (st.kind === 'drift' && st.driftOf) {
    const base = await db.sessions.get(st.driftOf);
    drift = base ? driftBetween(stateOf(base), st) : undefined;
    if (drift !== undefined) await recordMetric('exam.drift', drift, { tool: 'exam', sessionId: s.id, tags });
  }
  const words = Object.values(st.answers).reduce((n, a) => n + (a ? wordCount(a.text) : 0), 0);
  const next: SessionRow = {
    ...s, status: 'done', wordCount: words, updatedAt: now,
    metrics: Object.fromEntries(st.tasks.flatMap((t) => (st.answers[t]?.final ? [[t, st.answers[t]!.final!.score]] : []))),
    analysis: { ...st, stage: 'done', ...(drift !== undefined ? { drift } : {}), ...(passed !== undefined ? { passed } : {}) },
  };
  await db.sessions.put(next);
  return next;
}

/** The first full test with every task marked: the baseline every later month is compared with. */
export async function baseline(): Promise<SessionRow | undefined> {
  const all = (await examSessions()).filter((s) => stateOf(s).kind === 'full' && stateOf(s).stage === 'done');
  return all.at(-1);
}

/**
 * Re-mark the baseline's answers with today's examiner. If the marks move more than DRIFT_LIMIT
 * on average, the examiner has drifted and this month's comparison is void.
 */
export async function driftCheck(settings: Settings): Promise<SessionRow | undefined> {
  const base = await baseline();
  if (!base) return undefined;
  const b = stateOf(base);
  const answers: ExamState['answers'] = {};
  for (const t of b.tasks) {
    const a = b.answers[t];
    if (a?.text) answers[t] = { task: t, prompt: a.prompt, text: a.text, heardBy: a.heardBy };
  }
  const st: ExamState = { kind: 'drift', month: monthOf(), index: b.index, tasks: Object.keys(answers) as TaskId[], answers, redactions: [], costUsd: 0, stage: 'answering', driftOf: base.id };
  const row: SessionRow = { id: ulid(), tool: 'exam', startedAt: Date.now(), status: 'captured', analysis: st, mode: 'drift', updatedAt: Date.now() };
  await db.sessions.put(row);
  return markAll(row, settings);
}

export async function setDisputed(s: SessionRow, task: TaskId, disputed: boolean): Promise<SessionRow> {
  const st = stateOf(s);
  const a = st.answers[task];
  if (!a) return s;
  return put(s, { ...st, answers: { ...st.answers, [task]: { ...a, disputed } } });
}

export async function deleteExam(s: SessionRow): Promise<void> {
  await db.sessions.delete(s.id);
}

/** A fresh prompt of the same kind, for practice, so the monthly prompts stay unseen. */
export async function siblingPrompt(task: TaskId, settings: Settings): Promise<TaskPrompt> {
  const base = promptFor(task, new Date());
  const d = taskDef(task);
  const input = `<original level="${d.level}" type="${d.name}">\n${base.task}\n${(base.lines ?? []).join('\n')}\n</original>\n<seed>${ulid()}</seed>`;
  const r = await parse({ route: 'generate', tool: 'exam', system: SIBLING_SYSTEM, input, schema: SiblingOut, settings, maxTokens: 2_000 });
  const lines = r.data.lines.map((l) => normalise(l)).filter(Boolean).slice(0, base.lines?.length ?? 0);
  return { task: r.data.task, ...(lines.length ? { lines } : {}), ...(base.register ? { register: base.register } : {}) };
}
