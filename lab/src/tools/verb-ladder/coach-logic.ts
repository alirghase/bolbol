import { db, londonDate, recordMetric, setHabit, ulid, type ErrorRow, type Settings } from '../../core/db';
import { parse } from '../../core/claude/client';
import { key } from '../../core/fa';
import {
  FORM_INFO, PERSON_INFO, cellId, conjugate, englishCue, formsOf, parseCellId, personsOf, verbById, type Form,
} from '../../core/fa/verbs';
import { COACH_SYSTEM, CORE_VERBS, KINDS, PATTERN_INFO, type Kind, type Pattern } from './coach-prompts';
import { CoachTurn, type Feedback, type Question } from './coach-schema';
import { recordAnswer } from './logic';

/** Verb Coach rules, from the learner's own coach prompt. */
export const HARDER_AFTER = 3;
export const EASIER_AFTER = 2;
export const SUMMARY_EVERY = 10;

export type Focus = { kind: 'mixed' } | { kind: 'verb'; verb: string } | { kind: 'pattern'; pattern: Pattern };
export type Via = 'typed' | 'spoken' | 'gave-up';
export type Check = 'matched' | 'no match' | 'gave up';

/** A question on screen, with what the app will accept without asking Claude. */
export interface Asked {
  q: Question;
  cell?: string;
  /** fa.key() of accepted Persian answers. */
  fa: string[];
  /** Loose keys of accepted transliterations. */
  tr: string[];
  /** Loose keys of accepted English (fa-en questions). */
  en: string[];
  shownAt: number;
}

export interface Result {
  q: Question;
  cell?: string;
  answer: string;
  via: Via;
  verdict: Feedback['verdict'];
  ms: number;
  at: number;
}

export const isRight = (v: Feedback['verdict']) => v !== 'wrong';

export function focusLabel(f: Focus): string {
  if (f.kind === 'mixed') return 'Mixed sentences';
  if (f.kind === 'verb') return `Verb ${verbById(f.verb)?.inf ?? f.verb}`;
  return PATTERN_INFO[f.pattern].label;
}

// ---------- matching answers on the device ----------

const PERSIAN = /[؀-ۿ]/;

/** Persian answers compare by fa.key(), without punctuation or extra spaces. */
export function faKey(s: string): string {
  return key(s).replace(/[؟?!.،,؛;:«»"'()\-–—_]/g, ' ').replace(/\s+/g, ' ').trim();
}

/**
 * Transliteration compares loosely, so small spelling differences pass: case, spaces, hyphens and
 * apostrophes don't matter, long vowels may be single (aa/a, oo/u/ou, ee/i), w = v, q = gh, and
 * doubled letters count once (residim = rresidim).
 */
export function trKey(s: string): string {
  return s
    .toLowerCase()
    .normalize('NFKD')
    .replace(/[̀-ͯ]/g, '')
    .replace(/[^a-z]/g, '')
    .replace(/ou|oo|u/g, 'u')
    .replace(/aa/g, 'a')
    .replace(/ee/g, 'i')
    .replace(/w/g, 'v')
    .replace(/q/g, 'gh')
    .replace(/(.)\1+/g, '$1');
}

/** English compares on its words: case, punctuation and a leading "to" don't matter. */
export function enKey(s: string): string {
  return s.toLowerCase().replace(/[^a-z' ]/g, ' ').replace(/\s+/g, ' ').trim().replace(/^to /, '');
}

/** The cell (verb, form, person) a question drills, if the engine knows it. */
export function cellFor(q: Pick<Question, 'verb' | 'form' | 'person'>): string | undefined {
  const v = verbById(q.verb);
  if (!v || q.form === 'other' || q.person === 'none') return undefined;
  if (!formsOf(v).includes(q.form) || !personsOf(q.form).includes(q.person)) return undefined;
  return cellId(v.id, q.form, q.person);
}

/**
 * Get a question ready to show. For a single-form question the engine's forms are accepted too,
 * and if none of Claude's answers is one the engine knows, the engine's spoken form leads, so a
 * slip in a generated answer can't teach a wrong form.
 */
export function prepare(q: Question, now = performance.now()): Asked {
  const cell = cellFor(q);
  const answers = [...q.answers];
  if (cell && (q.kind === 'conjugate' || q.kind === 'fill')) {
    const c = parseCellId(cell)!;
    const conj = conjugate(c.verb, c.form, c.person);
    const engine = [conj.spoken, conj.formal, ...conj.variants];
    const known = new Set(engine.map(faKey));
    // A gap's answer is just the verb, so the engine's forms are accepted; only a bare conjugation
    // also puts the engine's spoken form first when Claude's answers miss it.
    if (q.kind === 'conjugate' && !answers.some((a) => known.has(faKey(a.fa)))) {
      answers.unshift({ fa: conj.spoken, tr: answers[0]?.tr ?? '', en: answers[0]?.en ?? englishCue(c.verb, c.form, c.person) });
    }
    for (const f of engine) if (!answers.some((a) => faKey(a.fa) === faKey(f))) answers.push({ fa: f, tr: '', en: '' });
  }
  const q2 = { ...q, answers };
  return {
    q: q2,
    cell,
    fa: answers.map((a) => faKey(a.fa)).filter(Boolean),
    tr: answers.map((a) => trKey(a.tr)).filter(Boolean),
    en: q.kind === 'fa-en' ? answers.flatMap((a) => a.en.split(/[/;]| or /)).map(enKey).filter(Boolean) : [],
    shownAt: now,
  };
}

/** Does the answer match an accepted one exactly enough to mark it right at once? */
export function localCheck(a: Asked, answer: string): 'matched' | 'no match' {
  const t = answer.trim();
  if (!t) return 'no match';
  if (a.q.kind === 'fa-en') return a.en.includes(enKey(t)) ? 'matched' : 'no match';
  if (PERSIAN.test(t)) return a.fa.includes(faKey(t)) ? 'matched' : 'no match';
  const k = trKey(t);
  return k && a.tr.includes(k) ? 'matched' : 'no match';
}

// ---------- tracking: streaks, rotation, weak spots ----------

/** Consecutive misses at the end, and consecutive right answers on the latest pattern. */
export function streaks(results: Result[]): { wrong: number; right: number; pattern?: Pattern } {
  let wrong = 0;
  for (let i = results.length - 1; i >= 0 && !isRight(results[i]!.verdict); i--) wrong++;
  const last = results.at(-1);
  let right = 0;
  if (last) for (let i = results.length - 1; i >= 0 && isRight(results[i]!.verdict) && results[i]!.q.pattern === last.q.pattern; i--) right++;
  return { wrong, right, pattern: last?.q.pattern };
}

export type Level = 'harder' | 'easier' | 'same';

export function directive(results: Result[]): { level: Level; text: string } {
  const s = streaks(results);
  if (s.wrong >= EASIER_AFTER) {
    return { level: 'easier', text: `EASIER: ${s.wrong} mistakes in a row. Make the next question easier on the same point and give a hint (the stem or the ending).` };
  }
  if (s.right >= HARDER_AFTER && s.right % HARDER_AFTER === 0) {
    return { level: 'harder', text: `HARDER: ${s.right} right in a row on ${s.pattern}. Step up: a new verb, a negative, a full sentence, or a subjunctive trigger.` };
  }
  return { level: 'same', text: 'SAME LEVEL: keep the difficulty, vary the verb or person.' };
}

/**
 * Verbs are only ever practised inside whole sentences (learner, 18 Dec: "verbs by themselves aren't
 * useful"), so a bare conjugation is never asked; every other kind is a sentence.
 */
export const SENTENCE_KINDS = KINDS.filter((k) => k !== 'conjugate');

/** Rotate exercise types: the kind used longest ago (or never) comes next; the first is a sentence with a gap. */
export function nextKind(results: Result[]): Kind {
  if (!results.length) return 'fill';
  const lastUse = new Map<Kind, number>();
  results.forEach((r, i) => lastUse.set(r.q.kind, i));
  let best: Kind = SENTENCE_KINDS[0]!;
  let bestAt = Infinity;
  for (const k of SENTENCE_KINDS) {
    const at = lastUse.get(k) ?? -1;
    if (at < bestAt) { best = k; bestAt = at; }
  }
  return best;
}

const cellLabel = (cell: string) => {
  const c = parseCellId(cell);
  if (!c) return cell;
  return `${c.verb.inf} ${FORM_INFO[c.form].label.toLowerCase()} ${PERSON_INFO[c.person].en}`;
};

/** What went wrong this session, by verb, tense and person, plus misses from earlier sessions. */
export function weakSpots(results: Result[], earlier: string[] = []): string[] {
  const count = (f: (r: Result) => string | undefined) => {
    const m = new Map<string, number>();
    for (const r of results) if (!isRight(r.verdict)) { const k = f(r); if (k) m.set(k, (m.get(k) ?? 0) + 1); }
    return [...m].sort((a, b) => b[1] - a[1]).slice(0, 3).map(([k, n]) => `${k} (${n}×)`);
  };
  const out: string[] = [];
  const verbs = count((r) => verbById(r.q.verb)?.inf);
  const forms = count((r) => (r.q.form === 'other' ? undefined : FORM_INFO[r.q.form].label.toLowerCase()));
  const persons = count((r) => (r.q.person === 'none' ? undefined : PERSON_INFO[r.q.person].en));
  const patterns = count((r) => r.q.pattern);
  if (verbs.length) out.push(`verbs missed today: ${verbs.join(', ')}`);
  if (forms.length) out.push(`tenses missed today: ${forms.join(', ')}`);
  if (persons.length) out.push(`persons missed today: ${persons.join(', ')}`);
  if (patterns.length) out.push(`patterns missed today: ${patterns.join(', ')}`);
  if (earlier.length) out.push(`missed in earlier sessions: ${earlier.join('; ')}`);
  return out;
}

/** Cells missed in the last 14 days, in the Coach or the Ladder, most missed first. */
export async function earlierMisses(now = Date.now()): Promise<string[]> {
  const since = now - 14 * 86_400_000;
  const rows = await db.reviews.where('at').above(since).filter((r) => r.rating === 1 && (r.tool === 'verb-coach' || r.tool === 'verb-ladder')).toArray();
  const m = new Map<string, number>();
  for (const r of rows) m.set(r.cardId, (m.get(r.cardId) ?? 0) + 1);
  return [...m].sort((a, b) => b[1] - a[1]).slice(0, 6).map(([c]) => cellLabel(c));
}

// ---------- the call ----------

const one = (s: string) => s.replace(/\s+/g, ' ').trim();

function focusLine(f: Focus): string {
  if (f.kind === 'mixed') return 'quick mixed drill (core verbs and weak spots, all grammar points)';
  if (f.kind === 'verb') { const v = verbById(f.verb); return `one verb: ${v?.inf ?? f.verb} (${f.verb}), every tense and person`; }
  return `one pattern: ${f.pattern} (${PATTERN_INFO[f.pattern].label}: ${PATTERN_INFO[f.pattern].line}), across the core verbs`;
}

function resultLine(r: Result, i: number): string {
  const mark = r.verdict === 'correct' ? 'right' : r.verdict === 'almost' ? 'almost' : 'WRONG';
  const said = r.via === 'gave-up' ? "(didn't know)" : `«${one(r.answer)}»`;
  return `Q${i + 1} [${r.q.kind}, ${r.q.pattern}, ${r.q.verb} ${r.q.form} ${r.q.person}] ${one(r.q.ask)} ${r.q.fa ? `«${one(r.q.fa)}»` : ''} → ${said} ${mark}; answer «${r.q.answers[0]?.fa ?? ''}»`;
}

/** The volatile part of a request: below the cache breakpoints, rebuilt every turn. */
export function buildInput(o: { focus: Focus; results: Result[]; earlier: string[]; asked?: Asked; answer?: string; via?: Via; check?: Check }): string {
  const { focus, results } = o;
  const n = results.length;
  const d = directive(results);
  const summaryDue = n > 0 && n % SUMMARY_EVERY === 0;
  const weak = weakSpots(results, o.earlier);
  const recent = results.slice(-6).map((r, k) => resultLine(r, n - Math.min(6, n) + k));
  const lines = [
    '<session>',
    `focus: ${focusLine(focus)}`,
    `answered so far: ${n} (${results.filter((r) => isRight(r.verdict)).length} right); the next question is number ${n + 1}`,
    `<directive>${d.text}</directive>`,
    `next kind: ${nextKind(results)}`,
    'style: every question is one short, everyday spoken sentence (4–10 words) about the learner\'s own life: family, work, the gym, food, the weekend. Never ask for a verb on its own; even a hint or an example is a whole sentence.',
    `summary due: ${summaryDue ? `yes, after ${n} questions` : 'no'}`,
    weak.length ? `weak spots: ${weak.join(' | ')}` : 'weak spots: none yet',
    '</session>',
    `<recent>\n${recent.join('\n') || '(first question)'}\n</recent>`,
  ];
  if (o.asked) {
    const q = o.asked.q;
    lines.push(`<last_question>${JSON.stringify({ kind: q.kind, ask: q.ask, fa: q.fa, answers: q.answers.slice(0, 4), verb: q.verb, form: q.form, person: q.person, pattern: q.pattern })}</last_question>`);
    lines.push(`<answer via="${o.via ?? 'typed'}">${o.via === 'gave-up' ? '' : (o.answer ?? '').trim()}</answer>`);
    lines.push(`<app_check>${o.check ?? 'no match'}</app_check>`);
  } else {
    lines.push('<last_question></last_question>\n<answer></answer>\n<app_check>first question: feedback must be null</app_check>');
  }
  return lines.join('\n');
}

export async function coachTurn(settings: Settings, input: string, signal?: AbortSignal): Promise<{ turn: CoachTurn; costUsd: number }> {
  const r = await parse({ route: 'coach', tool: 'verb-coach', system: COACH_SYSTEM, input, schema: CoachTurn, settings, signal, cacheSystem: true });
  return { turn: r.data, costUsd: r.costUsd };
}

/** The app's word wins on what it matched itself; a first turn never has feedback. */
export function settle(turn: CoachTurn, check: Check | undefined): CoachTurn {
  if (!check) return { ...turn, feedback: null };
  if (turn.feedback && check === 'matched') return { ...turn, feedback: { ...turn.feedback, verdict: 'correct' } };
  if (turn.feedback && check === 'gave up') return { ...turn, feedback: { ...turn.feedback, verdict: 'wrong' } };
  return turn;
}

// ---------- an instant first question ----------

const PATTERN_FORMS: Partial<Record<Pattern, Form[]>> = {
  past: ['past'], present: ['present'], negative: ['negPast', 'negPresent'], subjunctive: ['subjunctive'], compound: ['past', 'present', 'subjunctive'],
};
const STARTER_FORMS: Form[] = ['past', 'present', 'subjunctive', 'negPast', 'negPresent'];

/** Sentence frames for the instant first question, so even it is a whole sentence. */
const FRAMES: Partial<Record<Form, { fa: string; tr: string; en: string }>> = {
  past: { fa: 'دیروز', tr: 'diruz', en: 'yesterday' },
  negPast: { fa: 'دیروز', tr: 'diruz', en: 'yesterday' },
  present: { fa: 'هر روز', tr: 'har ruz', en: 'every day' },
  negPresent: { fa: 'این روزا', tr: 'in ruzaa', en: 'these days' },
  subjunctive: { fa: 'فردا باید', tr: 'fardaa baayad', en: 'tomorrow' },
};
const WHO: Record<string, { fa: string; tr: string }> = {
  '1s': { fa: 'من', tr: 'man' }, '2s': { fa: 'تو', tr: 'to' }, '3s': { fa: 'اون', tr: 'oon' },
  '1p': { fa: 'ما', tr: 'maa' }, '2p': { fa: 'شما', tr: 'shomaa' }, '3p': { fa: 'اونا', tr: 'oonaa' },
};

/**
 * The first question comes from the engine, so a session starts the moment you tap; Claude
 * writes every question after it. Undefined for patterns the engine can't ask (triggers, clitics…).
 */
export function starter(focus: Focus, rnd = Math.random): Question | undefined {
  const pick = <T,>(xs: readonly T[]) => xs[Math.floor(rnd() * xs.length)]!;
  let verbs: string[] = [...CORE_VERBS];
  let forms = STARTER_FORMS;
  let pattern: Pattern = 'past';
  if (focus.kind === 'verb') verbs = [focus.verb];
  if (focus.kind === 'pattern') {
    const f = PATTERN_FORMS[focus.pattern];
    if (!f) return undefined;
    forms = f;
    pattern = focus.pattern;
    if (focus.pattern === 'compound') verbs = ['peyda-kardan', 'neshun-dadan', 'esterahat-kardan'];
  }
  for (let k = 0; k < 20; k++) {
    const verb = verbById(pick(verbs));
    if (!verb) return undefined;
    const form = pick(forms.filter((f) => formsOf(verb).includes(f)).length ? forms.filter((f) => formsOf(verb).includes(f)) : formsOf(verb));
    const person = pick(personsOf(form).filter((p) => p !== '2p'));
    if (!formsOf(verb).includes(form)) continue;
    const c = conjugate(verb, form, person);
    if (focus.kind !== 'pattern') pattern = form === 'past' ? 'past' : form === 'present' ? 'present' : form === 'subjunctive' ? 'subjunctive' : 'negative';
    if (verb.compound && focus.kind !== 'pattern') pattern = 'compound';
    const cue = englishCue(verb, form, person);
    const frame = FRAMES[form];
    const who = WHO[person];
    if (!frame || !who) continue;
    return {
      kind: 'fill', ask: `Fill the verb «${verb.inf}»: “${cue.replace(/ \((usually|yesterday)\)$/, '')} ${frame.en}”.`,
      fa: `${who.fa} ${frame.fa} ___`, faTr: `${who.tr} ${frame.tr} ___`, hint: '',
      answers: [{ fa: c.spoken, tr: '', en: cue }], verb: verb.id, form, person, pattern,
    };
  }
  return undefined;
}

// ---------- saving ----------

export async function startSession(focus: Focus, now = Date.now()): Promise<string> {
  const id = ulid(now);
  await db.sessions.add({ id, tool: 'verb-coach', startedAt: now, status: 'captured', mode: focusLabel(focus), analysis: { focus, results: [] }, updatedAt: now });
  return id;
}

/**
 * One answer (`results` already includes it), stored three ways: the session's log; the verb cell's FSRS card (Again when wrong,
 * Good when right), so weak cells come back in the Ladder; and an error row for real mistakes,
 * so Error replay and the error log see it.
 */
export async function recordResult(sessionId: string, results: Result[], r: Result, fb: Feedback | null, now = Date.now()): Promise<void> {
  if (r.cell) await recordAnswer(r.cell, isRight(r.verdict), r.ms, now, { tool: 'verb-coach', grade: isRight(r.verdict) ? 3 : 1 });
  if (fb && r.verdict === 'wrong' && r.q.kind !== 'fa-en') {
    const row: ErrorRow = {
      id: ulid(now), at: now, source: { tool: 'verb-coach', sessionId, at: now, note: r.q.ask.slice(0, 120) },
      channel: r.via === 'spoken' ? 'speech' : 'writing', type: fb.errorType ?? 'verb.ending',
      wrong: r.via === 'gave-up' ? '' : fb.heard || r.answer, right: fb.right.fa,
      context: r.q.fa ? r.q.fa.replace(/_{2,}/g, fb.right.fa) : fb.right.fa,
      explanation: fb.note.slice(0, 200), severity: 2, selfCorrected: false, friendCorrected: false, correctUsesSince: 0,
    };
    await db.errors.add(row);
  }
  const right = results.filter((x) => isRight(x.verdict)).length;
  await db.sessions.update(sessionId, { analysis: { results: results.map(compact) }, metrics: { answers: results.length, right }, updatedAt: now });
}

const compact = (r: Result) => ({ kind: r.q.kind, pattern: r.q.pattern, verb: r.q.verb, form: r.q.form, person: r.q.person, answer: r.answer, verdict: r.verdict, ms: Math.round(r.ms), at: r.at });

export interface CoachDone { n: number; right: number; review: string[] }

/** verbs.coachAccuracy for the session; 15+ answers ticks the verb habit (habit 2), as the Ladder does. */
export async function finishSession(sessionId: string, results: Result[], now = Date.now()): Promise<CoachDone> {
  const n = results.length;
  const right = results.filter((r) => isRight(r.verdict)).length;
  const missed = [...new Set(results.filter((r) => !isRight(r.verdict)).map((r) => r.cell ? cellLabel(r.cell) : r.q.answers[0]?.fa ?? ''))].filter(Boolean);
  if (n) {
    await recordMetric('verbs.coachAccuracy', right / n, { tool: 'verb-coach', at: now, sessionId });
    if (n >= 15) await setHabit(2, true, londonDate(now));
  }
  await db.sessions.update(sessionId, { status: n ? 'done' : 'failed', metrics: { answers: n, right }, durationSec: Math.round((now - (await db.sessions.get(sessionId))!.startedAt) / 1000), updatedAt: now });
  return { n, right, review: missed.slice(0, 6) };
}

/** For the Coach's own screen: answers and accuracy over the last 7 days. */
export async function coachWeek(now = Date.now()): Promise<{ answers: number; accuracy?: number; sessions: number }> {
  const since = now - 7 * 86_400_000;
  const rows = await db.sessions.where('tool').equals('verb-coach').filter((s) => s.startedAt > since).toArray();
  let answers = 0;
  let right = 0;
  for (const s of rows) { answers += s.metrics?.answers ?? 0; right += s.metrics?.right ?? 0; }
  return { answers, accuracy: answers ? right / answers : undefined, sessions: rows.filter((s) => s.metrics?.answers).length };
}
