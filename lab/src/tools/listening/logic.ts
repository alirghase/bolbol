import { db, londonDate, recordMetric, setHabit, ulid, type CardRow, type ContentRow, type SessionRow, type Settings } from '../../core/db';
import { key, normalise, tokenise } from '../../core/fa';
import { parse } from '../../core/claude/client';
import { coverage, isKnown, markLearning } from '../../core/srs/vocab';
import { newFsrs } from '../../core/srs/cards';
import { speakAzure, VOICES, type Voice } from '../../core/speech/tts';
import { loadAudio, saveAudio } from '../../core/speech/audio-store';
import { decodeMono, encodeWav, joinPcm, trimSilence } from '../../core/listen/pcm';
import { summarise, type DrillSummary, type SegResult } from '../../core/listen/drill';
import { DialogueOut } from './schema';
import { DIALOGUE_SYSTEM, REVISE_SYSTEM } from './prompts';

/**
 * Graded Listening (docs/tools/15-graded-listening.md): Claude writes a short Tehrani dialogue at
 * the learner's level, Azure's two Persian voices read it, and the learner listens first with no
 * text, answers 3 gist questions, then drills it turn by turn.
 */

export const THEMES: { id: string; label: string; fa: string }[] = [
  { id: 'film', label: 'Two friends argue about a film', fa: 'فیلم' },
  { id: 'football', label: 'Watching football together', fa: 'فوتبال' },
  { id: 'work', label: 'A bad day at work', fa: 'کار' },
  { id: 'taxi', label: 'In a shared taxi across Tehran', fa: 'تاکسی' },
  { id: 'mehmooni', label: 'Planning a family mehmooni', fa: 'مهمونی' },
  { id: 'bazaar', label: 'Haggling in the bazaar', fa: 'بازار' },
  { id: 'doctor', label: 'At the doctor', fa: 'دکتر' },
  { id: 'trip', label: 'Planning a trip to the north', fa: 'سفر' },
  { id: 'cooking', label: 'Cooking ghormeh sabzi with mum', fa: 'آشپزی' },
  { id: 'phone', label: 'A phone call with an aunt abroad', fa: 'تلفن' },
  { id: 'flat', label: 'Looking for a flat to rent', fa: 'خونه' },
  { id: 'news', label: 'Chatting about the news', fa: 'اخبار' },
];
export const LENGTHS = [60, 120, 240];
export const BUDGETS = [3, 5, 8];
export const SPEEDS = [0.9, 1, 1.1];
export const COVERAGE_MIN = 0.95;
/** Pause between turns (speech.md, Dialogues). */
export const TURN_GAP_SEC = 0.3;
const RATE = 24000;

export interface Turn { s: 0 | 1; fa: string; en: string; start?: number; end?: number }
export interface Question { q: string; options: string[]; answer: number }
export interface Target { word: string; key: string; gloss: string; tr: string }

export interface DialogueState {
  stage: 'listen' | 'drill' | 'done';
  title: string;
  theme: string;
  seconds: number;
  rate: number;
  speakers: [string, string];
  turns: Turn[];
  questions: Question[];
  targets: Target[];
  coverage: number;
  /** Words still likely unknown after the revision pass. */
  hard: string[];
  revised: boolean;
  audioPath?: string;
  chars?: number;
  /** First answer to each question (index), -1 unanswered. */
  answers: number[];
  comprehension?: number;
  followable?: boolean;
  results: SegResult[];
  summary?: DrillSummary;
  cardIds: string[];
  costUsd: number;
  error?: string;
}

const state = (s: SessionRow) => s.analysis as DialogueState;

async function put(s: SessionRow, st: DialogueState, status?: SessionRow['status']): Promise<SessionRow> {
  const next: SessionRow = { ...s, analysis: st, status: status ?? s.status, updatedAt: Date.now() };
  await db.sessions.put(next);
  return next;
}

export async function dialogueSessions(): Promise<SessionRow[]> {
  return db.sessions.where('tool').equals('listening').reverse().sortBy('startedAt');
}

/** Words being learned (lexicon "seen", newest first): hearing them again in context is the point. */
export async function learningWords(n: number): Promise<{ form: string; gloss?: string }[]> {
  const rows = await db.lexicon.where('status').equals('seen').toArray();
  return rows.sort((a, b) => b.firstSeen - a.firstSeen).slice(0, n).map((r) => ({ form: r.form, gloss: r.gloss }));
}

export function dialogueInput(o: { theme: string; seconds: number; targets: { form: string; gloss?: string }[]; budget: number }): string {
  const given = o.targets.map((t) => (t.gloss ? `${t.form} (${t.gloss})` : t.form));
  const choose = Math.max(0, o.budget - given.length);
  const targets = [given.length ? `Use these words I'm learning: ${given.join('، ')}.` : '', choose ? `Choose ${choose} new word${choose === 1 ? '' : 's'} for me.` : '']
    .filter(Boolean).join(' ');
  return `<theme>${o.theme}</theme>\n<seconds>${o.seconds}</seconds>\n<targets>${targets}</targets>`;
}

/** Check the shape the prompt asked for, and tidy it: two speakers, 3 questions of 3 options, Persian normalised. */
export function tidy(out: DialogueOut): { speakers: [string, string]; turns: Turn[]; questions: Question[]; targets: Target[]; title: string } {
  const turns = out.turns
    .map((t) => ({ s: (t.s === 1 ? 1 : 0) as 0 | 1, fa: normalise(t.fa.trim()), en: t.en.trim() }))
    .filter((t) => t.fa);
  if (turns.length < 4) throw new Error('The dialogue came back too short. Try again.');
  const questions = out.questions
    .filter((q) => q.options.length >= 2 && q.answer >= 0 && q.answer < q.options.length)
    .slice(0, 3)
    .map((q) => ({ q: normalise(q.q), options: q.options.slice(0, 3).map(normalise), answer: Math.min(q.answer, 2) }));
  const seen = new Set<string>();
  const targets = out.targets.flatMap((t) => {
    const word = normalise(t.word);
    const k = key(word);
    if (!k || seen.has(k)) return [];
    seen.add(k);
    return [{ word, key: k, gloss: t.gloss, tr: t.tr }];
  });
  const speakers: [string, string] = [out.speakers[0] || 'سارا', out.speakers[1] || 'علی'];
  return { title: out.title, speakers, turns, questions, targets };
}

/** Coverage of the dialogue on what the learner knows, counting the targets as known (they're taught). */
export function dialogueCoverage(turns: Turn[], targets: Target[], known: Set<string>): { share: number; hard: string[] } {
  const k = new Set([...known, ...targets.map((t) => t.key)]);
  const text = turns.map((t) => t.fa).join('\n');
  const hard = new Map<string, string>();
  for (const t of tokenise(text)) {
    if (!t.isPersian || t.isNumber || isKnown(t.key, k) || t.keys.every((x) => isKnown(x, k))) continue;
    hard.set(t.key, t.text);
  }
  return { share: coverage(text, k), hard: [...hard.values()] };
}

/**
 * Write a dialogue with Claude, check its coverage, and revise once if it's under 95%.
 * The learner's text never goes out; only the theme and target words do.
 */
export async function createDialogue(
  o: { theme: string; seconds: number; budget: number; rate: number }, settings: Settings, known: Set<string>,
): Promise<SessionRow> {
  const given = await learningWords(Math.ceil(o.budget / 2));
  const input = dialogueInput({ ...o, targets: given });
  const maxTokens = 3000 + o.seconds * 25;
  const first = await parse({ route: 'generate', tool: 'listening', settings, system: DIALOGUE_SYSTEM, schema: DialogueOut, input, maxTokens });
  let d = tidy(first.data);
  let cost = first.costUsd;
  let cov = dialogueCoverage(d.turns, d.targets, known);
  let revised = false;
  if (cov.share < COVERAGE_MIN && cov.hard.length) {
    const again = await parse({
      route: 'generate', tool: 'listening', settings, system: REVISE_SYSTEM, schema: DialogueOut, maxTokens,
      input: `${input}\n<dialogue>${JSON.stringify(first.data)}</dialogue>\n<too_hard>${cov.hard.slice(0, 40).join('، ')}</too_hard>`,
    });
    const d2 = tidy(again.data);
    const cov2 = dialogueCoverage(d2.turns, d2.targets, known);
    cost += again.costUsd;
    revised = true;
    if (cov2.share >= cov.share) { d = d2; cov = cov2; }
  }
  const now = Date.now();
  const id = ulid(now);
  const theme = THEMES.find((t) => t.id === o.theme)?.label ?? o.theme;
  const content: ContentRow = {
    id, kind: 'dialogue', title: d.title, register: 'spoken', status: 'new', text: d.turns.map((t) => t.fa).join('\n'),
    coverage: { at: now, knownShare: cov.share, unknownKeys: cov.hard.map(key) },
  };
  await db.content.put(content);
  const st: DialogueState = {
    stage: 'listen', title: d.title, theme, seconds: o.seconds, rate: o.rate, speakers: d.speakers, turns: d.turns,
    questions: d.questions, targets: d.targets, coverage: cov.share, hard: cov.hard, revised,
    answers: d.questions.map(() => -1), results: [], cardIds: [], costUsd: cost,
  };
  const row: SessionRow = { id, tool: 'listening', startedAt: now, status: 'analysed', input: id, analysis: st, updatedAt: now, topic: theme };
  await db.sessions.put(row);
  return row;
}

export const voiceOf = (s: 0 | 1): Voice => (s === 0 ? VOICES.female : VOICES.male);

/** Azure characters a dialogue costs to render (acceptance 2: a 2-minute one is under 3,000). */
export function renderChars(turns: Turn[]): number {
  return turns.reduce((n, t) => n + [...t.fa].length, 0);
}

/** Lay out turns one after another with a pause between them. Pure, so timings are tested. */
export function layout(durations: number[], gap = TURN_GAP_SEC): { start: number; end: number }[] {
  let t = 0;
  return durations.map((d, i) => {
    const span = { start: t, end: t + d };
    t += d + (i < durations.length - 1 ? gap : 0);
    return span;
  });
}

/**
 * Render every turn in its speaker's voice (each cached in ttsCache, so a re-render makes no
 * Azure call), then join them into one file with 300 ms between turns. Turn times come from the
 * joined samples themselves, so drill segments line up exactly.
 */
export async function renderDialogue(s: SessionRow, settings: Settings, onStep?: (n: number, of: number) => void): Promise<SessionRow> {
  const st = state(s);
  try {
    const parts: Float32Array[] = [];
    let chars = 0;
    for (let i = 0; i < st.turns.length; i++) {
      onStep?.(i, st.turns.length);
      const t = st.turns[i]!;
      const r = await speakAzure(t.fa, voiceOf(t.s), settings.keys.azureSpeech, { tool: 'listening' });
      if (!r.cached) chars += [...t.fa].length;
      parts.push(trimSilence(await decodeMono(r.blob, RATE), RATE));
    }
    const { samples, spans } = joinPcm(parts, RATE, TURN_GAP_SEC);
    const audioPath = await saveAudio(`dlg-${s.id}`, encodeWav(samples, RATE));
    await db.content.update(s.id, { audio: { cacheKey: audioPath } });
    const next: DialogueState = { ...st, turns: st.turns.map((t, i) => ({ ...t, ...spans[i] })), audioPath, chars: (st.chars ?? 0) + chars };
    delete next.error;
    return put(s, next);
  } catch (e) {
    return put(s, { ...st, error: e instanceof Error ? e.message : String(e) });
  }
}

export async function dialogueAudio(st: DialogueState): Promise<Blob | undefined> {
  return st.audioPath ? loadAudio(st.audioPath) : undefined;
}

/** First answer to a gist question counts; changing your mind afterwards doesn't. */
export async function answer(s: SessionRow, q: number, option: number): Promise<SessionRow> {
  const st = state(s);
  if (st.answers[q] !== -1) return s;
  const answers = st.answers.map((a, i) => (i === q ? option : a));
  const next: DialogueState = { ...st, answers };
  if (answers.every((a) => a >= 0)) {
    next.comprehension = Math.round((100 * answers.filter((a, i) => a === st.questions[i]!.answer).length) / st.questions.length);
    await recordMetric('listen.comprehension', next.comprehension, { tool: 'listening', sessionId: s.id, tags: { kind: 'generated' } });
    await recordMetric('listen.minutes', Math.round(((st.turns.at(-1)?.end ?? st.seconds) / 60) * 10) / 10, { tool: 'listening', sessionId: s.id, tags: { kind: 'generated' } });
    await db.content.update(s.id, { status: 'started' });
    await setHabit(6, true, londonDate());
  }
  return put(s, next);
}

/** "Could you follow it at this speed?" Yes records the speed as followable (listen.maxSpeed). */
export async function markFollowable(s: SessionRow, yes: boolean): Promise<SessionRow> {
  const st = state(s);
  if (yes) await recordMetric('listen.maxSpeed', st.rate, { tool: 'listening', sessionId: s.id });
  return put(s, { ...st, followable: yes });
}

export async function startDrill(s: SessionRow): Promise<SessionRow> {
  return put(s, { ...state(s), stage: 'drill', results: [] });
}

export async function saveResult(s: SessionRow, r: SegResult): Promise<SessionRow> {
  const st = state(s);
  return put(s, { ...st, results: [...st.results.filter((x) => x.i !== r.i), r].sort((a, b) => a.i - b.i) });
}

export function buildCards(st: DialogueState, sessionId: string, now = Date.now()): CardRow[] {
  const starred = new Set(st.results.filter((r) => r.starred).map((r) => r.i));
  return st.turns.flatMap((t, i) => {
    if (!starred.has(i) || !st.audioPath || t.start === undefined) return [];
    const keys = new Set(tokenise(t.fa).map((x) => x.key));
    const hit = st.targets.filter((g) => keys.has(g.key));
    const card: CardRow = {
      id: `lab-${ulid(now + i)}`, fa: t.fa, en: t.en, kind: 'sentence', words: hit.map((g) => g.key),
      source: { tool: 'listening', sessionId, at: now, t: t.start, note: st.title },
      tags: ['listen', 'dialogue'], clip: { src: 'opfs', path: st.audioPath, start: t.start, end: t.end },
      fsrs: newFsrs(now), ladder: 'new', useCount: 0, suspended: false, createdAt: now + i, updatedAt: now + i,
    };
    if (hit.length) card.note = hit.map((g) => `${g.word} = ${g.gloss}`).join(' · ');
    return [card];
  });
}

export async function finishDrill(s: SessionRow, now = Date.now()): Promise<SessionRow> {
  const st = state(s);
  const summary = summarise(st.results);
  const cards = buildCards(st, s.id, now);
  await db.cards.bulkPut(cards);
  for (const c of cards) {
    await markLearning(c.words.map((k) => { const g = st.targets.find((x) => x.key === k)!; return { key: k, form: g.word, gloss: g.gloss }; }), c.id, now);
  }
  if (summary.wer !== undefined) await recordMetric('listen.wer', Math.round(summary.wer * 1000) / 10, { tool: 'listening', sessionId: s.id, tags: { source: 'generated' } });
  for (const [tag, n] of Object.entries(summary.tags)) if (n) await recordMetric('listen.missType', n, { tool: 'listening', sessionId: s.id, tags: { tag } });
  await db.content.update(s.id, { status: 'done', doneAt: now });
  await setHabit(6, true, londonDate(now));
  return put(s, { ...st, stage: 'done', summary, cardIds: [...st.cardIds, ...cards.map((c) => c.id)] }, 'done');
}

/** Dialogues for the passive pack, oldest first, until about `minutes`. */
export function packPick(rows: { id: string; seconds: number }[], minutes: number): string[] {
  const out: string[] = [];
  let t = 0;
  for (const r of rows) {
    if (t >= minutes * 60) break;
    out.push(r.id);
    t += r.seconds;
  }
  return out;
}

/** Join rendered dialogues into one file with a breath between them, for the commute (User flow 6). */
export async function buildPack(sessions: SessionRow[], minutes = 20): Promise<{ blob: Blob; titles: { title: string; start: number }[] } | undefined> {
  const ready = sessions.map((s) => ({ s, st: state(s) })).filter((x) => x.st.audioPath && x.st.turns.at(-1)?.end).reverse();
  const ids = packPick(ready.map((x) => ({ id: x.s.id, seconds: x.st.turns.at(-1)!.end! })), minutes);
  if (!ids.length) return undefined;
  const rate = 16000;
  const parts: Float32Array[] = [];
  const titles: string[] = [];
  for (const id of ids) {
    const x = ready.find((r) => r.s.id === id)!;
    const blob = await dialogueAudio(x.st);
    if (!blob) continue;
    parts.push(await decodeMono(blob, rate));
    titles.push(x.st.title);
  }
  if (!parts.length) return undefined;
  const { samples, spans } = joinPcm(parts, rate, 2);
  return { blob: encodeWav(samples, rate), titles: titles.map((title, i) => ({ title, start: spans[i]!.start })) };
}
