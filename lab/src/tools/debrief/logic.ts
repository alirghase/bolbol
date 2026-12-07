import { db, londonDate, recordMetric, setHabit, ulid, type ErrorRow, type SessionRow, type Settings, type TranscriptRow } from '../../core/db';
import { key, tokenise, wordCount } from '../../core/fa';
import { parse } from '../../core/claude/client';
import { clampSeverity, type CardDraft } from '../../core/claude/schemas';
import { redact } from '../../core/privacy/redact';
import { availableTranscribers, TranscribeError, type Transcript } from '../../core/speech';
import { cardFromDraft, dedupeDrafts, existingKeys } from '../../core/srs/cards';
import { loadP1000, p1000Progress } from '../../core/srs/p1000';
import { AnalysisOut, CleanupOut } from './schema';
import { ANALYSE_SYSTEM, CLEANUP_SYSTEM } from './prompts';

export type Stage = 'captured' | 'transcribed' | 'pick-speaker' | 'cleaned' | 'analysed' | 'done' | 'failed';

export interface Turn {
  i: number;
  start?: number;
  end?: number;
  speaker: 'learner' | 'partner';
  clean: string;
  english: string[];
  uncertain: string[];
}

/**
 * What was debriefed. The learner doesn't record calls (7 Dec 2026), so the main inputs are a
 * pasted text chat and a retelling of a call in their own voice or words. 'audio' is kept for
 * sessions made before that.
 */
export type DebriefKind = 'chat' | 'retell' | 'audio';

export interface DebriefState {
  stage: Stage;
  kind?: DebriefKind;
  /** Placeholder → name, for text debriefs (audio ones keep this in the transcript row). Stays on the device. */
  redactions?: { placeholder: string; original: string }[];
  consent: boolean;
  marks: number[];
  inferredSpeakers?: boolean;
  /** For sessions without consent: which ASR speaker label is the learner. */
  learnerLabel?: string;
  turns?: Turn[];
  result?: AnalysisOut;
  metrics?: DebriefMetrics;
  costUsd: number;
  error?: string;
}

export interface DebriefMetrics { errorsPer100: number; englishPerMin: number; talkShare: number; wpm?: number; minutesSpoken: number; learnerWords: number; errors: number; english: number }

// ---------- storage ----------

export async function getState(s: SessionRow): Promise<DebriefState> {
  return s.analysis as DebriefState;
}

async function put(s: SessionRow, st: DebriefState, status?: SessionRow['status']): Promise<SessionRow> {
  const next: SessionRow = { ...s, analysis: st, status: status ?? s.status, updatedAt: Date.now() };
  if (st.error) next.error = st.error;
  else delete next.error;
  await db.sessions.put(next);
  return next;
}

export async function createSession(audio: Blob, opts: { consent: boolean; marks: number[]; durationSec?: number; topic?: string; kind?: 'retell' | 'audio' }): Promise<SessionRow> {
  const now = Date.now();
  const id = ulid(now);
  const kind = opts.kind ?? 'audio';
  // A retelling is only the learner's own voice: nobody else to ask.
  const st: DebriefState = { stage: 'captured', kind, consent: kind === 'retell' ? false : opts.consent, marks: opts.marks, costUsd: 0 };
  const row: SessionRow = { id, tool: 'debrief', startedAt: now, updatedAt: now, status: 'captured', durationSec: opts.durationSec, topic: opts.topic, mode: kind, analysis: st };
  await db.transaction('rw', db.sessions, db.audio, async () => {
    await db.sessions.add(row);
    await db.audio.put({ sessionId: id, blob: audio, mime: audio.type, at: now, marks: opts.marks });
  });
  return row;
}

// ---------- text chats ----------

export interface ChatLine { who: string; text: string }

const MEDIA = /^<?(media omitted|image omitted|video omitted|audio omitted|sticker omitted|gif omitted|document omitted|this message was deleted|you deleted this message)>?$/i;
// WhatsApp Android "07/12/2026, 21:15 - Ali: hi", iOS "[07/12/2026, 21:15:03] Ali: hi", or plain "Ali: hi".
const LINE = /^(?:\u200e?\[?\d{1,4}[./-]\d{1,2}[./-]\d{1,4},?\s+\d{1,2}:\d{2}(?::\d{2})?\s*(?:[ap]\.?m\.?)?\]?\s*(?:-\s*)?)?([^:\n]{1,40}?):\s(.*)$/i;

/** Split a pasted chat into messages. Lines without a "Name:" prefix continue the previous message. */
export function parseChat(text: string): ChatLine[] {
  const out: ChatLine[] = [];
  for (const raw of text.replace(/\r/g, '').split('\n')) {
    const line = raw.replace(/^\u200e/, '').trim();
    if (!line) continue;
    const m = LINE.exec(line);
    if (m && !/^https?$/i.test(m[1]!.trim())) {
      const body = m[2]!.trim();
      if (MEDIA.test(body)) continue;
      out.push({ who: m[1]!.trim(), text: body });
    } else if (out.length) {
      out[out.length - 1]!.text += `\n${line}`;
    } else {
      out.push({ who: '?', text: line });
    }
  }
  return out;
}

export function chatSpeakers(lines: ChatLine[]): string[] {
  const n = new Map<string, number>();
  for (const l of lines) n.set(l.who, (n.get(l.who) ?? 0) + 1);
  return [...n.keys()].sort((a, b) => n.get(b)! - n.get(a)!);
}

/**
 * A debrief from text: a pasted chat (learner picks who they are) or a typed retelling of a call.
 * Names are hidden before anything is stored for sending; the friend's messages are only kept
 * when they agreed (consent).
 */
export async function createTextSession(
  settings: Settings,
  input: { kind: 'chat'; lines: ChatLine[]; me: string; consent: boolean } | { kind: 'retell'; text: string },
): Promise<SessionRow> {
  const now = Date.now();
  const redactions: NonNullable<DebriefState['redactions']> = [];
  const hide = (t: string) => {
    const r = redact(t, settings.redactNames, settings.friendName);
    for (const x of r.redactions) if (!redactions.some((y) => y.placeholder === x.placeholder)) redactions.push(x);
    return r.text;
  };
  const turns: Turn[] = input.kind === 'retell'
    ? [{ i: 0, speaker: 'learner', clean: hide(input.text.trim()), english: [], uncertain: [] }]
    : input.lines
      .map((l, i) => ({ i, speaker: (l.who === input.me ? 'learner' : 'partner') as Turn['speaker'], clean: hide(l.text), english: [], uncertain: [] }))
      .filter((t) => input.consent || t.speaker === 'learner');
  const st: DebriefState = { stage: 'cleaned', kind: input.kind, consent: input.kind === 'chat' && input.consent, marks: [], turns, redactions, costUsd: 0 };
  const row: SessionRow = { id: ulid(now), tool: 'debrief', startedAt: now, updatedAt: now, status: 'transcribed', mode: input.kind, analysis: st };
  await db.sessions.add(row);
  return row;
}

export async function debriefSessions(): Promise<SessionRow[]> {
  return db.sessions.where('tool').equals('debrief').reverse().sortBy('startedAt');
}

// ---------- step 1: transcribe ----------

export async function transcribeStep(s: SessionRow, settings: Settings): Promise<SessionRow> {
  const st = await getState(s);
  const audio = await db.audio.get(s.id);
  if (!audio) return put(s, { ...st, stage: 'failed', error: 'The recording is no longer on this device.' }, 'failed');
  const providers = availableTranscribers(settings);
  const p = providers.find((x) => x.id === settings.transcriber) ?? providers.find((x) => x.caps.diarise) ?? providers[0];
  if (!p) return put(s, { ...st, error: 'Add an OpenAI or Azure Speech key in Settings, or set up the bridge, to transcribe.' });
  let t: Transcript;
  try {
    const retell = st.kind === 'retell';
    t = await p.transcribe(audio.blob, { diarise: !retell, speakers: retell ? 1 : 2, hint: s.topic });
    if (retell) t = { ...t, segments: t.segments.map((x) => ({ ...x, speaker: 'learner' })) };
  } catch (e) {
    return put(s, { ...st, error: e instanceof TranscribeError || e instanceof Error ? e.message : String(e) });
  }
  // Redact before anything is stored for sending; the mapping stays local in the transcript row.
  const redactions: TranscriptRow['redactions'] = [];
  const segments = t.segments.filter((x) => x.text.trim()).map((seg) => {
    const r = redact(seg.text, settings.redactNames, settings.friendName);
    for (const x of r.redactions) if (!redactions.some((y) => y.placeholder === x.placeholder)) redactions.push(x);
    return { start: seg.start ?? 0, end: seg.end ?? 0, speaker: seg.speaker ?? '?', text: r.text, words: seg.words };
  });
  const labels = [...new Set(segments.map((x) => x.speaker))].filter((l) => l !== '?');
  const tr: TranscriptRow = {
    id: ulid(), sessionId: s.id, provider: t.provider, model: t.model, language: 'fa',
    speakers: labels.map((label) => ({ label, role: 'other' })), segments, redactions,
  };
  await db.transcripts.put(tr);
  const durationSec = s.durationSec ?? t.durationSec;
  const hasTimes = segments.some((x) => x.end > 0);
  if (st.kind === 'retell') {
    return put({ ...s, transcriptId: tr.id, durationSec }, { ...st, stage: 'transcribed', learnerLabel: 'learner', inferredSpeakers: !hasTimes, error: undefined }, 'transcribed');
  }
  const nextStage: Stage = !st.consent ? 'pick-speaker' : 'transcribed';
  if (!st.consent && labels.length < 2) {
    return put({ ...s, transcriptId: tr.id, durationSec }, { ...st, stage: 'failed', error: 'Without your friend\'s agreement only your own lines can be analysed, and this service could not tell the two voices apart. Use Azure Speech, which separates speakers, or ask your friend.' }, 'failed');
  }
  return put({ ...s, transcriptId: tr.id, durationSec }, { ...st, stage: nextStage, inferredSpeakers: labels.length < 2 || !hasTimes, error: undefined }, 'transcribed');
}

/** For sessions without consent: the learner picks their own voice before anything goes to Claude. */
export async function pickSpeaker(s: SessionRow, label: string): Promise<SessionRow> {
  const st = await getState(s);
  return put(s, { ...st, learnerLabel: label, stage: 'transcribed' });
}

// ---------- step 2: cleanup ----------

function mmss(sec?: number): string {
  if (sec === undefined || !Number.isFinite(sec)) return '--:--';
  return `${String(Math.floor(sec / 60)).padStart(2, '0')}:${String(Math.floor(sec % 60)).padStart(2, '0')}`;
}

export async function cleanupStep(s: SessionRow, settings: Settings): Promise<SessionRow> {
  const st = await getState(s);
  const tr = s.transcriptId ? await db.transcripts.get(s.transcriptId) : undefined;
  if (!tr) return put(s, { ...st, stage: 'captured', error: 'The transcript is missing; transcribe again.' });
  // Without consent, partner segments never leave the device.
  const keep = tr.segments.map((seg, i) => ({ seg, i })).filter(({ seg }) => st.consent || seg.speaker === st.learnerLabel);
  const lines = keep.map(({ seg, i }) => `${i} [${mmss(seg.end ? seg.start : undefined)}]${seg.speaker !== '?' ? ` ${st.consent ? seg.speaker : 'learner'}` : ''}: ${seg.text}`);
  try {
    const r = await parse({
      route: 'extract', tool: 'debrief', settings, system: CLEANUP_SYSTEM, schema: CleanupOut,
      input: `<transcript>\n${lines.join('\n')}\n</transcript>`,
    });
    const turns: Turn[] = r.data.turns
      .filter((t) => t.clean.trim())
      .map((t) => {
        const seg = tr.segments[t.from];
        return {
          i: t.from, start: seg?.end ? seg.start : undefined, end: seg?.end || undefined,
          speaker: st.consent ? t.speaker : 'learner', clean: t.clean, english: t.english, uncertain: t.uncertain,
        };
      });
    return put(s, { ...st, turns, stage: 'cleaned', costUsd: st.costUsd + r.costUsd, error: undefined });
  } catch (e) {
    return put(s, { ...st, error: e instanceof Error ? e.message : String(e) });
  }
}

export async function setTurns(s: SessionRow, turns: Turn[]): Promise<SessionRow> {
  const st = await getState(s);
  return put(s, { ...st, turns });
}

// ---------- step 3: analyse ----------

/** Up to 300 known phrases most relevant to this conversation, by shared words (keeps tokens down). */
export async function knownPhrases(text: string, limit = 300): Promise<string[]> {
  const words = new Set(tokenise(text).flatMap((t) => t.keys));
  const progress = p1000Progress();
  const p1000 = (await loadP1000().catch(() => [])).filter((p) => (progress[p.id]?.[0] ?? 0) >= 1).map((p) => p.fa);
  const lab = (await db.cards.toArray()).map((c) => c.fa);
  const scored = [...new Set([...lab, ...p1000])].map((fa) => ({ fa, n: tokenise(fa).filter((t) => t.keys.some((k) => words.has(k))).length }));
  return scored.filter((x) => x.n > 0).sort((a, b) => b.n - a.n).slice(0, limit).map((x) => x.fa);
}

export async function analyseStep(s: SessionRow, settings: Settings): Promise<SessionRow> {
  const st = await getState(s);
  if (!st.turns?.length) return put(s, { ...st, error: 'There is nothing to analyse yet.' });
  const transcript = st.turns.map((t) => `[${mmss(t.start)}] ${t.speaker}: ${t.clean}`).join('\n');
  const known = await knownPhrases(transcript);
  const kind = st.kind ?? 'audio';
  const input = [
    `<kind>${kind === 'chat' ? 'text chat' : kind === 'retell' ? 'retelling of a call' : 'recorded conversation'}</kind>`,
    `<weekly_focus>${settings.weeklyFocus.join(', ') || 'none set'}</weekly_focus>`,
    `<phrases_of_the_day>none yet</phrases_of_the_day>`,
    `<known_phrases>\n${known.join('\n')}\n</known_phrases>`,
    `<marked_moments>${st.marks.map((m) => mmss(m)).join(', ') || 'none'}</marked_moments>`,
    `<transcript>\n${transcript}\n</transcript>`,
  ].join('\n\n');
  try {
    const r = await parse({ route: 'correct', tool: 'debrief', settings, system: ANALYSE_SYSTEM, schema: AnalysisOut, input });
    const existing = await existingKeys(known);
    const result: AnalysisOut = {
      ...r.data,
      topFixes: r.data.topFixes.slice(0, 3),
      partnerPhrases: st.consent ? r.data.partnerPhrases.slice(0, 5) : [],
      cards: dedupeDrafts(r.data.cards, existing, 10),
      errors: r.data.errors.map((e) => ({ ...e, severity: clampSeverity(e.severity) })),
    };
    const metrics = computeMetrics(st.turns, result, s.transcriptId ? s.durationSec : undefined);
    return put(s, { ...st, result, metrics, stage: 'analysed', costUsd: st.costUsd + r.costUsd, error: undefined }, 'analysed');
  } catch (e) {
    return put(s, { ...st, error: e instanceof Error ? e.message : String(e) });
  }
}

// ---------- metrics ----------

/** speech.errorsPer100 (severity ≥ 2, self-corrections excluded), englishPerMin, talkShare, wpm (metrics.md). */
export function computeMetrics(turns: Turn[], result: Pick<AnalysisOut, 'errors' | 'englishFallbacks'>, durationSec?: number): DebriefMetrics {
  const learner = turns.filter((t) => t.speaker === 'learner');
  const words = (ts: Turn[]) => ts.reduce((n, t) => n + wordCount(t.clean), 0);
  const learnerWords = words(learner);
  const allWords = words(turns) || 1;
  const timed = turns.every((t) => t.start !== undefined && t.end !== undefined && t.end > t.start);
  const time = (ts: Turn[]) => ts.reduce((n, t) => n + ((t.end ?? 0) - (t.start ?? 0)), 0);
  const talkShare = timed && time(turns) > 0 ? time(learner) / time(turns) : learnerWords / allWords;
  const learnerSec = timed ? time(learner) : (durationSec ?? 0) * (learnerWords / allWords);
  const minutes = Math.max(learnerSec / 60, 0.1);
  const english = learner.reduce((n, t) => n + tokenise(t.clean).filter((x) => x.isLatin).length, 0);
  const counted = result.errors.filter((e) => e.severity >= 2 && !e.selfCorrected).length;
  return {
    errorsPer100: learnerWords ? (counted / learnerWords) * 100 : 0,
    englishPerMin: english / minutes,
    talkShare,
    wpm: timed ? learnerWords / minutes : undefined,
    minutesSpoken: learnerSec / 60,
    learnerWords,
    errors: counted,
    english,
  };
}

// ---------- step 4: save ----------

export async function saveStep(s: SessionRow, accepted: CardDraft[]): Promise<SessionRow> {
  const st = await getState(s);
  if (!st.result || !st.metrics) return s;
  const now = Date.now();
  const source = { tool: 'debrief' as const, sessionId: s.id };
  const cards = accepted.map((d) => cardFromDraft(d, source, now));
  const byWrong = new Map(cards.filter((c) => c.wrong).map((c) => [key(c.wrong!), c.id]));
  const kind = st.kind ?? 'audio';
  const spoken = kind === 'audio' || !!s.transcriptId;
  const errors: ErrorRow[] = st.result.errors.map((e) => ({
    id: ulid(now), at: now, source: { ...source, at: e.at }, channel: spoken ? 'speech' : 'writing', type: e.type, wrong: e.wrong, right: e.right,
    context: e.context, explanation: e.explanation, severity: clampSeverity(e.severity), selfCorrected: e.selfCorrected,
    friendCorrected: e.partnerCorrected, cardId: byWrong.get(key(e.wrong)), correctUsesSince: 0,
  }));
  await db.transaction('rw', [db.cards, db.errors, db.sessions, db.metrics, db.habits], async () => {
    await db.cards.bulkPut(cards);
    await db.errors.bulkPut(errors);
    const m = st.metrics!;
    const opts = { tool: 'debrief' as const, sessionId: s.id, at: now };
    if (!spoken) {
      // Written (a chat, or a typed retelling): its own series, so typing doesn't blur the speaking numbers.
      await recordMetric('chat.errorsPer100', m.errorsPer100, opts);
      await recordMetric('chat.englishPer100', m.learnerWords ? (m.english / m.learnerWords) * 100 : 0, opts);
    } else {
      await recordMetric('speech.errorsPer100', m.errorsPer100, opts);
      await recordMetric('speech.englishPerMin', m.englishPerMin, opts);
      if (kind === 'audio') await recordMetric('speech.talkShare', m.talkShare, opts);
      if (m.wpm !== undefined) await recordMetric('speech.wpm', m.wpm, opts);
    }
    await setHabit(5, true, londonDate(now));
    await db.sessions.put({ ...s, status: 'done', wordCount: m.learnerWords, metrics: { ...m, wpm: m.wpm ?? -1 }, analysis: { ...st, stage: 'done' }, updatedAt: now });
  });
  return (await db.sessions.get(s.id))!;
}

/** Average of a metric over the previous sessions (for "compared with your last 7"). */
export function average(sessions: SessionRow[], name: keyof DebriefMetrics, excludeId: string, n = 7): number | undefined {
  const xs = sessions.filter((x) => x.id !== excludeId && x.status === 'done').slice(0, n)
    .map((x) => (x.analysis as DebriefState).metrics?.[name]).filter((v): v is number => typeof v === 'number');
  return xs.length ? xs.reduce((a, b) => a + b, 0) / xs.length : undefined;
}

/** Delete a session and everything it produced on this device (friend asked, or learner wants to). */
export async function deleteSession(id: string): Promise<void> {
  await db.transaction('rw', [db.sessions, db.audio, db.transcripts, db.metrics], async () => {
    await db.sessions.delete(id);
    await db.audio.delete(id);
    await db.transcripts.where('sessionId').equals(id).delete();
    await db.metrics.where('sessionId').equals(id).delete();
  });
}
