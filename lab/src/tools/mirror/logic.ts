import { ARABIC_SCRIPT, LATIN } from '../../core/fa/chars';
import { db, DEFAULT_SETTINGS, londonDate, recordMetric, setHabit, ulid, type ErrorRow, type SessionRow, type Settings } from '../../core/db';
import { learnerFocus } from '../../core/plan/learner';
import { normalise } from '../../core/fa';
import { parse } from '../../core/claude/client';
import { clampSeverity, type CardDraft } from '../../core/claude/schemas';
import { redact } from '../../core/privacy/redact';
import { availableTranscribers, TranscribeError } from '../../core/speech';
import { fluency, roughWpm, type Fluency, type TimedWord } from '../../core/metrics/fluency';
import { cardForError, cardFromDraft, dedupeDrafts, existingKeys } from '../../core/srs/cards';
import { knownPhrases } from '../../core/srs/known';
import { detectAndRecord } from '../../core/srs/useit';
import { MirrorOut } from './schema';
import { MIRROR_SYSTEM, STORY_SYSTEM } from './prompts';
import { DAILY, SELF_TEST, STORIES, drawTopic, type Topic } from './topics';
import { countConnectors } from '../../core/fa';

/**
 * Fluency Mirror (docs/tools/05-fluency-mirror.md): speak on a topic against the clock, see
 * your speed and pauses (measured on the phone), get the 3 biggest fixes from Claude.
 */

export type Mode = 'story' | 'retell' | '432' | 'free' | 'benchmark' | 'self-test';

/**
 * The story ladder (Daily Three, 13 Dec 2026): one story told in 1, then 3, then 6 sentences, then
 * freely for up to 3 minutes, along a 4-part frame with linking words. Claude returns a natural
 * Tehrani version and 2–3 fixes; then the learner retells it once (mode 'retell').
 */
export const LADDER_CUES = [
  'One sentence: the whole story in a single line.',
  'Three sentences: how it started, what went wrong, how it ended. Link them with بعدش and ولی.',
  'Six sentences: add a detail to each part. Say why with چون.',
  'Now tell it freely, up to 3 minutes. Walk through the 4 parts and keep going. If a word won\'t come, say it another way.',
];

/** The 4-part frame shown on every step, with the linking words that join the parts. */
export const BEATS: { en: string; links: string }[] = [
  { en: 'When and where', links: 'یه روز، دیروز، اول' },
  { en: 'What happened', links: 'بعد، بعدش، وقتی' },
  { en: 'The problem or how you felt', links: 'ولی، چون، یهو' },
  { en: 'How it ended', links: 'آخرش، برای همین' },
];

export const MODES: Record<Mode, { name: string; rounds: (number | null)[]; blurb: string; cues?: string[] }> = {
  story: { name: 'Story ladder', rounds: [20, 45, 90, 180], cues: LADDER_CUES, blurb: 'Build one story up: 1 sentence, then 3, then 6, then tell it freely for 3 minutes. Then Claude shows you how a Tehrani would tell it, and you tell it once more.' },
  retell: { name: 'Retell', rounds: [180], cues: ['Tell the same story again, up to 3 minutes. Use your fixes below. Don\'t read the natural version: tell it your way, better.'], blurb: 'Tell the story again after the fixes.' },
  '432': { name: '4-3-2', rounds: [240, 180, 120], blurb: 'Tell the same story 3 times: 4, 3, then 2 minutes. You get faster each round.' },
  free: { name: 'Free talk', rounds: [null], blurb: 'Talk about anything for 1 to 5 minutes.' },
  benchmark: { name: 'Benchmark', rounds: [120], blurb: '2 minutes on a fresh topic. Do it on Saturdays to see your progress.' },
  'self-test': { name: 'Monthly self-test', rounds: [180], blurb: '3 minutes on a topic from the fixed list of 20.' },
};

export const FREE_MAX_SEC = 300;

export interface Round {
  limitSec: number | null;
  durationSec?: number;
  overTime?: boolean;
  text?: string;
  /** Word timestamps stay on the device; only the text goes to Claude. */
  words?: TimedWord[];
  fluency?: Fluency;
  /** No word timestamps: only a rough wpm from the recording length. */
  rough?: number;
  /** What the browser's own recogniser heard live (the fallback when no transcriber works). */
  live?: string;
  /** Who produced `text`: a transcriber, the browser live, or the learner typing it. */
  heardBy?: 'transcriber' | 'browser' | 'typed';
}

export interface MirrorState {
  stage: 'recording' | 'recorded' | 'transcribed' | 'analysed' | 'done';
  mode: Mode;
  topic: Topic;
  rounds: Round[];
  redactions: { placeholder: string; original: string }[];
  result?: MirrorOut;
  costUsd: number;
  error?: string;
  /** Some rounds have no text yet: ask the learner to type what they said (never a dead end). */
  needsText?: boolean;
  /** Why the app fell back (no key, or the transcriber failed), shown as a gentle note. */
  note?: string;
  /** A retell: the first telling it follows, to compare and to remind the learner of the fixes. */
  retell?: { of: string; text: string; rewrite: string; fixes: string[]; wpm: number; words: number; links: number };
}

const state = (s: SessionRow) => s.analysis as MirrorState;
export const audioKey = (id: string, i: number) => `${id}#${i}`;

async function put(s: SessionRow, st: MirrorState, status?: SessionRow['status']): Promise<SessionRow> {
  const next: SessionRow = { ...s, analysis: st, status: status ?? s.status, updatedAt: Date.now() };
  if (st.error) next.error = st.error;
  else delete next.error;
  await db.sessions.put(next);
  return next;
}

export async function mirrorSessions(): Promise<SessionRow[]> {
  return db.sessions.where('tool').equals('mirror').reverse().sortBy('startedAt');
}

/** Today's topic for a mode. "Another" passes n > 0. Self-test: fixed per date, never the last test's topic. */
export function topicFor(mode: Mode, date: string, n = 0, lastSelfTest?: string): Topic {
  if (mode === 'self-test') return drawTopic(SELF_TEST, `self-test:${date}`, lastSelfTest);
  if (mode === 'story' || mode === 'retell') return drawTopic(STORIES, `story:${date}:${n}`);
  return drawTopic(DAILY, `${mode}:${date}:${n}`);
}

export async function lastSelfTestTopic(): Promise<string | undefined> {
  const s = (await mirrorSessions()).find((x) => x.mode === 'self-test' && londonDate(x.startedAt) !== londonDate());
  return s ? state(s).topic.en : undefined;
}

export async function createMirror(mode: Mode, topic: Topic): Promise<SessionRow> {
  const now = Date.now();
  const st: MirrorState = { stage: 'recording', mode, topic, rounds: MODES[mode].rounds.map((limitSec) => ({ limitSec })), redactions: [], costUsd: 0 };
  const row: SessionRow = { id: ulid(now), tool: 'mirror', startedAt: now, status: 'captured', mode, topic: topic.en, analysis: st, updatedAt: now };
  await db.sessions.put(row);
  return row;
}

/** Words and linking words in a round's text (measured on the phone, no key needed). */
export function storyStats(r: Round): { words: number; links: number } {
  const text = r.text ?? '';
  return { words: text.split(/\s+/).filter(Boolean).length, links: countConnectors(text).total };
}

/** Start the retell of an analysed story: same topic, one 3-minute round, the fixes to hand. */
export async function createRetell(s: SessionRow): Promise<SessionRow> {
  const st = state(s);
  const last = st.rounds.at(-1)!;
  const row = await createMirror('retell', st.topic);
  const rst: MirrorState = {
    ...(row.analysis as MirrorState),
    retell: { of: s.id, text: last.text ?? '', rewrite: st.result?.rewrite ?? '', fixes: (st.result?.fixes ?? []).map((f) => f.what), wpm: wpmOf(last), ...storyStats(last) },
  };
  return put(row, rst);
}

/** The next round to record, or -1 when all are in. */
export function nextRound(st: MirrorState): number {
  return st.rounds.findIndex((r) => r.durationSec === undefined);
}

/** Keep one round's audio on this device (privacy rule 1) and move on. */
export async function saveRound(s: SessionRow, i: number, blob: Blob, durationSec: number, live?: string): Promise<SessionRow> {
  const st = state(s);
  await db.audio.put({ sessionId: audioKey(s.id, i), blob, mime: blob.type, at: Date.now(), marks: [] });
  const rounds = st.rounds.map((r, j) => (j === i ? { ...r, durationSec, overTime: r.limitSec !== null && durationSec > r.limitSec + 2, ...(live ? { live } : {}) } : r));
  const done = rounds.every((r) => r.durationSec !== undefined);
  const total = rounds.reduce((n, r) => n + (r.durationSec ?? 0), 0);
  return put({ ...s, durationSec: total }, { ...st, rounds, stage: done ? 'recorded' : 'recording' }, done ? 'captured' : s.status);
}

/** Words from every segment, in time order (a provider without word times gives none). */
function wordsOf(t: { segments: { words?: TimedWord[] }[] }): TimedWord[] {
  return t.segments.flatMap((x) => x.words ?? []).map((w) => ({ ...w, w: normalise(w.w) }));
}

export const NO_KEY_NOTE = 'No transcription key yet, so this is measured from what your browser heard or what you typed, which is rougher. An OpenAI key gives accurate scores.';

/** A round's text from plain words (browser captions or typing): redacted, with a rough wpm. */
function plainRound(r: Round, raw: string, heardBy: 'browser' | 'typed', settings: Settings, redactions: MirrorState['redactions']): Round {
  const red = redact(normalise(raw), settings.redactNames, settings.friendName);
  for (const x of red.redactions) if (!redactions.some((y) => y.placeholder === x.placeholder)) redactions.push(x);
  return { ...r, text: red.text, heardBy, rough: roughWpm(red.text, r.durationSec ?? 0) };
}

/**
 * Transcribe each round with a provider that gives word times when there is one, then measure.
 * Never a dead end: with no key, or when the transcriber fails, a round falls back to what the
 * browser heard live; a round with nothing heard asks the learner to type it (needsText).
 */
export async function transcribeStep(s: SessionRow, settings: Settings): Promise<SessionRow> {
  const st = state(s);
  const providers = availableTranscribers(settings);
  const p = providers.find((x) => x.id === settings.transcriber && x.caps.words) ?? providers.find((x) => x.caps.words) ?? providers[0];
  const rounds = [...st.rounds];
  const redactions = [...st.redactions];
  let note = p ? undefined : NO_KEY_NOTE;
  for (let i = 0; i < rounds.length; i++) {
    const r = rounds[i]!;
    if (r.text !== undefined) continue;
    if (p) {
      const audio = await db.audio.get(audioKey(s.id, i));
      if (audio) {
        try {
          const t = await p.transcribe(audio.blob, { speakers: 1, hint: st.topic.fa });
          const red = redact(normalise(t.text), settings.redactNames, settings.friendName);
          for (const x of red.redactions) if (!redactions.some((y) => y.placeholder === x.placeholder)) redactions.push(x);
          const words = wordsOf(t);
          rounds[i] = words.length
            ? { ...r, text: red.text, words, fluency: fluency(words), heardBy: 'transcriber' }
            : { ...r, text: red.text, rough: roughWpm(red.text, r.durationSec ?? t.durationSec ?? 0), heardBy: 'transcriber' };
          continue;
        } catch (e) {
          const why = e instanceof TranscribeError || e instanceof Error ? e.message : String(e);
          note = `The transcriber didn't work this time (${why}). ${r.live ? "Bolbol used your browser's own listening instead." : ''} Check your key in Settings.`.replace(/\s+/g, ' ');
        }
      }
    }
    if (r.live?.trim()) rounds[i] = plainRound(r, r.live, 'browser', settings, redactions);
  }
  const missing = rounds.some((r) => r.text === undefined);
  if (missing) return put(s, { ...st, rounds, redactions, needsText: true, note, error: undefined });
  return put(s, { ...st, rounds, redactions, stage: 'transcribed', needsText: false, note, error: undefined } as MirrorState, 'transcribed');
}

/** The learner typed (or pasted) what they said for the rounds with no text; then it's measured as usual. */
export async function saveTypedText(s: SessionRow, typed: string[], settings: Settings): Promise<SessionRow> {
  const st = state(s);
  const redactions = [...st.redactions];
  const rounds = st.rounds.map((r, i) => (r.text === undefined && typed[i]?.trim() ? plainRound(r, typed[i]!, 'typed', settings, redactions) : r));
  if (rounds.some((r) => r.text === undefined)) return put(s, { ...st, rounds, redactions, needsText: true });
  return put(s, { ...st, rounds, redactions, stage: 'transcribed', needsText: false, error: undefined } as MirrorState, 'transcribed');
}

/** wpm for a round: measured when there are word times, rough otherwise. */
export const wpmOf = (r: Round) => r.fluency?.wpm ?? r.rough ?? 0;

function mmss(sec: number): string {
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

export function analysisInput(st: MirrorState, known: string[], focus: string[]): string {
  const rounds = st.rounds.map((r, i) => `Round ${i + 1}${r.limitSec ? ` (${r.limitSec / 60} min)` : ''}:\n${r.text ?? ''}`).join('\n\n');
  const metrics = st.rounds.map((r, i) => {
    const f = r.fluency;
    return f
      ? `Round ${i + 1}: ${f.wpm.toFixed(0)} wpm, ${f.pausesPerMin.toFixed(1)} pauses/min, mean run ${f.mlr.toFixed(1)} words, longest pause ${f.maxPauseSec.toFixed(1)} s, ${f.filled} fillers, ${f.english} English words`
      : `Round ${i + 1}: about ${wpmOf(r).toFixed(0)} wpm (no pause data)`;
  }).join('\n');
  const pauses = st.rounds.flatMap((r, i) => (r.fluency?.longPauses ?? []).map((p) => `Round ${i + 1} [${mmss(p.at)}] ${p.sec.toFixed(1)} s: «${p.before}» … «${p.after}»`));
  return [
    `<topic>${st.topic.en} / ${st.topic.fa}</topic>`,
    `<weekly_focus>${focus.join(', ') || 'none set'}</weekly_focus>`,
    `<known_phrases>\n${known.join('\n')}\n</known_phrases>`,
    `<metrics>\n${metrics}\n</metrics>`,
    `<long_pauses>\n${pauses.join('\n') || 'none'}\n</long_pauses>`,
    ...(st.mode === 'story' ? ['<ladder>Round 1 = one sentence, round 2 = three sentences, round 3 = six sentences, round 4 = the free telling (the one to rewrite).</ladder>'] : []),
    ...(st.retell ? [`<first_telling>\n${st.retell.text}\n</first_telling>`, `<fixes_given_last_time>\n${st.retell.fixes.join('\n')}\n</fixes_given_last_time>`] : []),
    `<rounds>\n${rounds}\n</rounds>`,
  ].join('\n\n');
}

/** One Claude call (Opus, high effort) with every round. */
export async function analyseStep(s: SessionRow, settings: Settings): Promise<SessionRow> {
  const st = state(s);
  const all = st.rounds.map((r) => r.text ?? '').join('\n');
  if (!all.trim()) return put(s, { ...st, error: 'Nothing was heard in the recording. Try again closer to the microphone.' });
  const known = await knownPhrases(all, 150);
  try {
    const r = await parse({ route: 'correct', tool: 'mirror', settings, system: st.mode === 'story' || st.mode === 'retell' ? STORY_SYSTEM : MIRROR_SYSTEM, schema: MirrorOut, input: analysisInput(st, known, (await learnerFocus(settings, londonDate()))) });
    const result: MirrorOut = {
      ...r.data,
      fixes: r.data.fixes.slice(0, 3),
      cards: dedupeDrafts(r.data.cards, await existingKeys(known), 6),
      errors: r.data.errors.map((e) => ({ ...e, severity: clampSeverity(e.severity) })),
    };
    return put(s, { ...st, result, stage: 'analysed', costUsd: st.costUsd + r.costUsd, error: undefined } as MirrorState, 'analysed');
  } catch (e) {
    return put(s, { ...st, error: e instanceof Error ? e.message : String(e) });
  }
}

/** Errors a minute over all rounds (severity ≥ 2, not self-corrected), as metrics.md defines. */
export function errorsPerMin(st: MirrorState): number {
  const min = st.rounds.reduce((n, r) => n + (r.fluency?.speakingSec ?? r.durationSec ?? 0), 0) / 60;
  const n = (st.result?.errors ?? []).filter((e) => e.severity >= 2 && !e.selfCorrected).length;
  return min > 0 ? n / min : 0;
}

/** Save: cards, errors, one set of speech.* metrics per round (tagged by mode and round), habit 4. */
export async function saveStep(s: SessionRow, accepted: CardDraft[], settings?: Settings): Promise<SessionRow> {
  const st = state(s);
  if (!st.result) return s;
  const now = Date.now();
  const source = { tool: 'mirror' as const, sessionId: s.id };
  const cards = accepted.map((d) => cardFromDraft(d, source, now));
  const errors: ErrorRow[] = st.result.errors.map((e) => ({
    id: ulid(now), at: now, source: { ...source, ...(e.at !== undefined ? { at: e.at } : {}) }, channel: 'speech', type: e.type,
    wrong: e.wrong, right: e.right, context: e.context, explanation: e.explanation, severity: clampSeverity(e.severity),
    selfCorrected: e.selfCorrected, friendCorrected: false, cardId: cardForError(cards, e.wrong), correctUsesSince: 0,
  }));
  const epm = errorsPerMin(st);
  await db.transaction('rw', [db.cards, db.errors, db.sessions, db.metrics, db.habits], async () => {
    await db.cards.bulkPut(cards);
    await db.errors.bulkPut(errors);
    for (const [i, r] of st.rounds.entries()) {
      // Ladder steps of one to six sentences are too short to be a fair pace sample: only the free telling counts.
      if (st.mode === 'story' && i < st.rounds.length - 1) continue;
      const opts = { tool: 'mirror' as const, sessionId: s.id, at: now + i, tags: { mode: st.mode, round: String(i + 1) } };
      await recordMetric('speech.wpm', wpmOf(r), opts);
      const f = r.fluency;
      if (!f) {
        // No word timings (browser or typed): English a minute from the text and the recording length, for the baseline.
        const min = (r.durationSec ?? 0) / 60;
        if (r.text && min > 0) await recordMetric('speech.englishPerMin', r.text.split(/\s+/).filter((w) => LATIN.test(w) && !ARABIC_SCRIPT.test(w)).length / min, { ...opts, tags: { ...opts.tags, rough: '1' } });
        continue;
      }
      await recordMetric('speech.pausesPerMin', f.pausesPerMin, opts);
      await recordMetric('speech.longPausesPerMin', f.longPausesPerMin, opts);
      await recordMetric('speech.maxPauseSec', f.maxPauseSec, opts);
      await recordMetric('speech.mlr', f.mlr, opts);
      await recordMetric('speech.filledPerMin', f.filledPerMin, opts);
      await recordMetric('speech.englishPerMin', f.englishPerMin, opts);
    }
    await recordMetric('speech.errorsPerMin', epm, { tool: 'mirror', sessionId: s.id, at: now, tags: { mode: st.mode } });
    await setHabit(4, true, londonDate(now));
    await db.sessions.put({ ...s, status: 'done', analysis: { ...st, stage: 'done' }, metrics: { wpm: wpmOf(st.rounds.at(-1)!), errorsPerMin: epm }, updatedAt: now });
  });
  // Use-It: today's phrases said for real in the monologue.
  await detectAndRecord(st.rounds.map((r) => r.text ?? ''), { where: 'monologue', sessionId: s.id, tool: 'mirror', settings: settings ?? DEFAULT_SETTINGS }).catch(() => []);
  return (await db.sessions.get(s.id))!;
}

/** Delete a session and its recordings from this device. */
export async function deleteMirror(s: SessionRow): Promise<void> {
  const st = state(s);
  await db.transaction('rw', [db.sessions, db.audio, db.metrics], async () => {
    await db.sessions.delete(s.id);
    for (let i = 0; i < st.rounds.length; i++) await db.audio.delete(audioKey(s.id, i));
    await db.metrics.where('sessionId').equals(s.id).delete();
  });
}

/** Benchmark history: last round wpm, longest pause and errors a minute per finished benchmark or self-test. */
export async function history(): Promise<{ at: number; mode: Mode; wpm: number; maxPauseSec?: number; errorsPerMin?: number }[]> {
  return (await mirrorSessions())
    .filter((s) => s.status === 'done' && (s.mode === 'benchmark' || s.mode === 'self-test'))
    .map((s) => {
      const st = state(s);
      const last = st.rounds.at(-1)!;
      return { at: s.startedAt, mode: st.mode, wpm: wpmOf(last), ...(last.fluency ? { maxPauseSec: last.fluency.maxPauseSec } : {}), errorsPerMin: errorsPerMin(st) };
    })
    .reverse();
}
