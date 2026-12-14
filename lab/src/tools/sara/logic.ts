import { db, londonDate, recordMetric, setHabit, ulid, type ErrorRow, type SessionRow, type Settings } from '../../core/db';
import { learnerFocus } from '../../core/plan/learner';
import { key, normalise } from '../../core/fa';
import { parse, type ConverseMessage } from '../../core/claude/client';
import { clampSeverity, type CardDraft } from '../../core/claude/schemas';
import { toolSpendThisCycle } from '../../core/claude/budget';
import { redact, restore, type Redaction } from '../../core/privacy/redact';
import { cardForError, cardFromDraft, dedupeDrafts, existingKeys } from '../../core/srs/cards';
import { detectAndRecord } from '../../core/srs/useit';
import {
  bankCheck, goalsFor, missionBaseline, missionFor, missionOn, missionStatus, dueRerun, carriedOver, roleFor, twistFor,
  type BankCheck, type MissionCard, type MissionRun, type RunKind,
} from '../../core/plan/missions';
import { ANALYSE_SYSTEM, MISSION_ANALYSE, MODE_RULES, SCENARIOS, SUMMARY_SYSTEM, hardRunRules, type Mode, type Scenario } from './prompts';
import { AnalysisOut, MissionAnalysisOut, SummaryOut } from './schema';

export { SCENARIOS, type Mode, type Scenario };

/** A line Sara wants the learner to say back (from a «بگو: fa | tr | en» line). */
export interface Target { fa: string; tr?: string; en?: string }

export interface Turn {
  who: 'me' | 'sara' | 'app';
  /** What's shown: the learner's own words with names, or Sara's reply. */
  text: string;
  /** Learner turns: the redacted text that went to Claude. */
  sent?: string;
  at: number;
  via?: 'voice' | 'typed';
  /** Sara turns: lines she asked the learner to repeat. */
  targets?: Target[];
  /** Learner turns that answer a repeat request: how close it was (0–1) to the best target. */
  repeat?: { target: string; score: number };
  /** Sara turns: ms from the learner finishing to the first text and the first audio. */
  firstTextMs?: number;
  firstAudioMs?: number;
  /** Typed while offline: waits for the network. */
  pending?: boolean;
  /** Sara's end-of-chat recap (mixed English, not spoken). */
  recap?: boolean;
  /** App turns: a short note shown in the chat (none = hidden, like the opening turn). */
  note?: string;
}

export type Phase = 'chat' | 'recap' | 'review' | 'done';

export interface SaraState {
  mode: Mode;
  scenarioId?: string;
  turns: Turn[];
  /** Turns before this index are replaced by `summary` in requests. */
  summarisedUpTo: number;
  summary?: string;
  redactions: Redaction[];
  costUsd: number;
  phase: Phase;
  result?: AnalysisOut & Partial<Pick<MissionAnalysisOut, 'goals' | 'structure'>>;
  model?: string;
  /** A family mission run: the scene as it was when the run started (Family Map applied, names hidden). */
  mission?: MissionInfo;
  /** Set when a mission run is saved: the learner's checked goals and whether it banked. */
  missionResult?: MissionRun & { check?: BankCheck };
}

export interface MissionInfo {
  week: number;
  run: RunKind;
  title: string;
  fa: string;
  role: string;
  goal: string;
  goals: string[];
  target: string;
  /** Hard runs and reruns only; hidden from the learner until the review. */
  twist?: string;
  part?: 1 | 2;
}

// ---------- text helpers ----------

const SAY = /^\s*[-–•]?\s*بگو\s*[:：]\s*(.+)$/;

/** Sara's «بگو: fa | finglish | english» lines. */
export function parseTargets(text: string): Target[] {
  const out: Target[] = [];
  for (const line of text.split('\n')) {
    const m = SAY.exec(line);
    if (!m) continue;
    const [fa, tr, en] = m[1]!.split('|').map((x) => x.trim().replace(/^«|»$/g, ''));
    if (fa) out.push({ fa: normalise(fa), ...(tr ? { tr } : {}), ...(en ? { en } : {}) });
  }
  return out;
}

/** What Sara says out loud: her words with each «بگو:» line cut to just the Persian. */
export function spokenText(text: string): string {
  return text
    .split('\n')
    .map((line) => {
      const m = SAY.exec(line);
      return m ? m[1]!.split('|')[0]!.trim() : line;
    })
    .join('\n');
}

/** The text bubble without «بگو:» lines (they show as a "Say this" card instead). */
export function bubbleText(text: string): string {
  return text.split('\n').filter((l) => !SAY.test(l)).join('\n').trim();
}

const SENTENCE_END = /([.!?؟!…]+["»)]?)(\s+|$)|\n+/g;

/**
 * Split streamed text into whole sentences for TTS as they arrive. Returns the finished
 * sentences and the unfinished rest. Very short pieces («آره.») are joined to the next one, so
 * the voice doesn't stop and start on every word.
 */
export function takeSentences(buffer: string, final = false, min = 12): { sentences: string[]; rest: string } {
  const sentences: string[] = [];
  let last = 0;
  let carry = '';
  SENTENCE_END.lastIndex = 0;
  for (let m = SENTENCE_END.exec(buffer); m; m = SENTENCE_END.exec(buffer)) {
    const end = m.index + (m[1]?.length ?? 0);
    const piece = (carry + buffer.slice(last, end)).trim();
    last = m.index + m[0].length;
    if (!piece) continue;
    if ([...piece].length < min) { carry = `${piece} `; continue; }
    sentences.push(piece);
    carry = '';
  }
  let rest = carry + buffer.slice(last);
  if (final) {
    if (rest.trim()) sentences.push(rest.trim());
    rest = '';
  }
  return { sentences, rest };
}

/** Latin-script words (2+ letters) in a turn: the English-blocked trigger (acceptance criterion 4). */
export function englishWords(text: string): string[] {
  return text.match(/[A-Za-z][A-Za-z']+/g) ?? [];
}

/** «تموم» or "let's stop" ends the chat with a recap. */
export function isStop(text: string): boolean {
  const k = key(text).replace(/[.!؟?]/g, '').trim();
  return /^(تموم|تمام|بسه|stop|lets stop|let's stop|that's it|end)$/i.test(k) || /\bلت?س? ?استاپ\b/.test(k);
}

/** How close a repeat was to Sara's line: the share of the line's words the learner said (letters and ZWNJ ignored). */
export function repeatScore(target: string, said: string): number {
  const words = (s: string) => key(s).replace(/[.,!?؟،؛«»:]/g, ' ').split(/\s+/).filter(Boolean);
  const want = words(target);
  if (!want.length) return 0;
  const have = words(said);
  let hits = 0;
  for (const w of want) {
    const i = have.indexOf(w);
    if (i >= 0) { hits++; have.splice(i, 1); }
  }
  return hits / want.length;
}

/** Words of the target the learner left out, for the "missed" hint under a repeat. */
export function missedWords(target: string, said: string): string[] {
  const saidKeys = new Set(key(said).split(/\s+/));
  return target.replace(/[.,!?؟،؛«»:]/g, ' ').split(/\s+/).filter((w) => w && !saidKeys.has(key(w)));
}

/** Speakable text so far: «بگو:» lines cut to their Persian; an unfinished «بگو:» line is held back until it's complete. */
export function speakable(soFar: string, final: boolean): string {
  const nl = soFar.lastIndexOf('\n');
  const done = nl >= 0 ? soFar.slice(0, nl + 1) : '';
  const tail = nl >= 0 ? soFar.slice(nl + 1) : soFar;
  const holding = !final && /^\s*[-–•]?\s*(ب|بگ|بگو)/.test(tail);
  return spokenText(done) + (holding ? '' : spokenText(tail));
}

export function bestTarget(targets: Target[] | undefined, said: string): Turn['repeat'] | undefined {
  if (!targets?.length) return undefined;
  let best: Turn['repeat'];
  for (const t of targets) {
    const score = repeatScore(t.fa, said);
    if (!best || score > best.score) best = { target: t.fa, score };
  }
  return best && best.score > 0.2 ? best : undefined;
}

// ---------- requests ----------

/** The context block below the cache breakpoints: mode, scenario, today's phrases, focus, "so far". */
export function buildContext(st: Pick<SaraState, 'mode' | 'scenarioId' | 'summary' | 'mission'>, phrases: string[], focus: string[]): string {
  const sc = SCENARIOS.find((s) => s.id === st.scenarioId);
  const parts = [MODE_RULES[st.mode]];
  if (st.mode === 'roleplay' && sc) parts.push(`<scenario>You are ${sc.role}. My goal: ${sc.goal}</scenario>`);
  const m = st.mission;
  if (st.mode === 'mission' && m) {
    parts.push(`<scenario>You are ${m.role}. The situation: ${m.goal}</scenario>`);
    parts.push(`<mission_goals>\n${m.goals.join('\n')}\n</mission_goals>`);
    parts.push(`<target_structure>${m.target}: make me need it at least three times.</target_structure>`);
    if (m.twist) parts.push(hardRunRules(m.twist));
    else parts.push('This is the rehearsal: help is allowed. If I use English, give me the Persian with a بگو: line and wait for me to say it.');
  }
  parts.push(`<phrases_of_the_day>${phrases.length ? phrases.join(' / ') : '(none today)'}</phrases_of_the_day>`);
  if (focus.length) parts.push(`<learner_context>This week I'm working on: ${focus.join(', ')}.</learner_context>`);
  if (st.summary) parts.push(`<so_far>${st.summary}</so_far>`);
  return parts.join('\n');
}

/** The turns since the summary, as alternating user/assistant messages starting with a user turn. */
export function buildMessages(st: Pick<SaraState, 'turns' | 'summarisedUpTo'>): ConverseMessage[] {
  const out: ConverseMessage[] = [];
  for (const t of st.turns.slice(st.summarisedUpTo)) {
    if (t.pending) continue;
    const role = t.who === 'sara' ? 'assistant' : 'user';
    const content = t.who === 'me' ? (t.sent ?? t.text) : t.text;
    const prev = out[out.length - 1];
    if (prev?.role === role) prev.content += `\n${content}`;
    else out.push({ role, content });
  }
  if (out[0]?.role === 'assistant') out.unshift({ role: 'user', content: '(app: carry on the chat from the note.)' });
  return out;
}

/** Long chats: once there are more than `max` turns since the last note, fold all but the last `keep` into it. */
export const SUMMARY_MAX = 36;
export const SUMMARY_KEEP = 16;

export function summaryRange(st: Pick<SaraState, 'turns' | 'summarisedUpTo'>): [number, number] | undefined {
  const live = st.turns.length - st.summarisedUpTo;
  if (live <= SUMMARY_MAX) return undefined;
  let end = st.turns.length - SUMMARY_KEEP;
  while (end < st.turns.length && st.turns[end]!.who === 'sara') end++; // start the kept part on the learner's side
  return [st.summarisedUpTo, end];
}

export async function summarise(st: SaraState, settings: Settings): Promise<SaraState> {
  const range = summaryRange(st);
  if (!range) return st;
  const lines = st.turns.slice(...range).map((t) => `${t.who === 'sara' ? 'Sara' : t.who === 'app' ? 'app' : 'Learner'}: ${t.who === 'me' ? t.sent ?? t.text : t.text}`);
  const r = await parse({
    route: 'extract', tool: 'sara', system: SUMMARY_SYSTEM, schema: SummaryOut, settings,
    input: `${st.summary ? `<earlier_note>${st.summary}</earlier_note>\n` : ''}<chat>\n${lines.join('\n')}\n</chat>`,
  });
  return { ...st, summary: r.data.note, summarisedUpTo: range[1], costUsd: st.costUsd + r.costUsd };
}

/** Redact a learner turn before it leaves the device; the mapping is kept so names show again. */
export function prepareMine(text: string, settings: Settings, redactions: Redaction[]): { sent: string; redactions: Redaction[] } {
  const r = redact(text, settings.redactNames, settings.friendName);
  const merged = [...redactions];
  for (const x of r.redactions) if (!merged.some((y) => y.placeholder === x.placeholder)) merged.push(x);
  return { sent: r.text, redactions: merged };
}

export function display(text: string, redactions: Redaction[]): string {
  return restore(text, redactions);
}

// ---------- the cap ----------

export interface CapStatus { spent: number; cap: number; level: 'ok' | 'warn' | 'stop' }

export function capLevel(spent: number, cap: number): CapStatus['level'] {
  return spent >= cap ? 'stop' : spent >= cap * 0.8 ? 'warn' : 'ok';
}

export async function capStatus(settings: Settings): Promise<CapStatus> {
  const spent = await toolSpendThisCycle('sara', settings.creditCycleDay);
  return { spent, cap: settings.saraCapUsd, level: capLevel(spent, settings.saraCapUsd) };
}

// ---------- sessions ----------

export async function createSara(mode: Mode, scenarioId?: string): Promise<SessionRow> {
  const now = Date.now();
  const st: SaraState = { mode, ...(scenarioId ? { scenarioId } : {}), turns: [], summarisedUpTo: 0, redactions: [], costUsd: 0, phase: 'chat' };
  const row: SessionRow = { id: ulid(), tool: 'sara', startedAt: now, status: 'captured', mode, analysis: st, updatedAt: now };
  if (scenarioId) row.topic = scenarioId;
  await db.sessions.add(row);
  return row;
}

export function stateOf(s: SessionRow): SaraState {
  return s.analysis as SaraState;
}

export async function saveState(id: string, st: SaraState): Promise<void> {
  await db.sessions.update(id, { analysis: st, updatedAt: Date.now(), durationSec: chatSeconds(st) });
}

export async function saraSessions(): Promise<SessionRow[]> {
  return (await db.sessions.where('tool').equals('sara').toArray()).sort((a, b) => b.startedAt - a.startedAt);
}

export async function deleteSara(id: string): Promise<void> {
  await db.sessions.delete(id);
}

/** Time spent in the chat, from the first to the last turn, not counting gaps over 3 minutes. */
export function chatSeconds(st: Pick<SaraState, 'turns'>): number {
  let total = 0;
  for (let i = 1; i < st.turns.length; i++) total += Math.min(180_000, st.turns[i]!.at - st.turns[i - 1]!.at);
  return Math.round(total / 1000);
}

export function median(xs: number[]): number | undefined {
  if (!xs.length) return undefined;
  const s = [...xs].sort((a, b) => a - b);
  const m = Math.floor(s.length / 2);
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
}

// ---------- recap analysis ----------

export async function analyse(st: SaraState, settings: Settings): Promise<SaraState> {
  const lines = st.turns
    .filter((t) => !t.pending && t.who !== 'app')
    .map((t) => `${t.who === 'sara' ? 'Sara' : `Learner (${t.via ?? 'typed'})`}: ${t.who === 'me' ? t.sent ?? t.text : t.text}`);
  const known = (await db.cards.where('source.tool').equals('sara').toArray()).slice(-60).map((c) => c.fa);
  const m = st.mission;
  const r = await parse({
    route: 'correct', tool: 'sara', system: m ? `${ANALYSE_SYSTEM}\n\n${MISSION_ANALYSE}` : ANALYSE_SYSTEM, schema: m ? MissionAnalysisOut : AnalysisOut, settings,
    input: `<weekly_focus>${(await learnerFocus(settings, londonDate())).join('; ')}</weekly_focus>\n<known_phrases>${known.join(' / ')}</known_phrases>\n`
      + (m ? `<mission_goals>\n${m.goals.join('\n')}\n</mission_goals>\n<target_structure>${m.target}</target_structure>\n` : '')
      + `<chat>\n${lines.join('\n')}\n</chat>`,
  });
  const keys = await existingKeys();
  const data = r.data as SaraState['result'] & AnalysisOut;
  const result: SaraState['result'] = {
    ...data,
    errors: data.errors.map((e) => ({ ...e, severity: clampSeverity(e.severity) })),
    cards: dedupeDrafts(data.cards, keys, 8),
  };
  if (m && result) {
    // One tick per goal, whatever length came back; counts can't be negative.
    result.goals = m.goals.map((_, i) => data.goals?.[i] ?? { met: false, evidence: '' });
    result.structure = { right: Math.max(0, Math.round(data.structure?.right ?? 0)), wrong: Math.max(0, Math.round(data.structure?.wrong ?? 0)) };
  }
  return { ...st, result, phase: 'review', costUsd: st.costUsd + r.costUsd };
}

export interface SaraMetrics { minutes: number; englishPerMin: number; selfCorrectRate?: number; latencyP50?: number; textP50?: number; turns: number }

export function computeMetrics(st: SaraState): SaraMetrics {
  const mine = st.turns.filter((t) => t.who === 'me');
  const minutes = chatSeconds(st) / 60;
  const english = mine.reduce((n, t) => n + englishWords(t.text).length, 0);
  const prompted = st.result?.errors.filter((e) => e.prompted) ?? [];
  const audio = st.turns.map((t) => t.firstAudioMs).filter((x): x is number => x !== undefined);
  const text = st.turns.map((t) => t.firstTextMs).filter((x): x is number => x !== undefined);
  const out: SaraMetrics = { minutes, englishPerMin: minutes > 0 ? english / minutes : 0, turns: mine.length };
  if (prompted.length) out.selfCorrectRate = prompted.filter((e) => e.selfCorrected).length / prompted.length;
  const a = median(audio);
  const tx = median(text);
  if (a !== undefined) out.latencyP50 = a;
  if (tx !== undefined) out.textP50 = tx;
  return out;
}

/** Save accepted cards, the errors, the metrics and the habit tick. */
export async function saveStep(sessionId: string, st: SaraState, accepted: CardDraft[], settings: Settings, goalsMet?: boolean[]): Promise<SaraState> {
  if (!st.result) return st;
  const now = Date.now();
  const missionResult = st.mission ? await judgeRun(st, goalsMet ?? st.result.goals?.map((g) => g.met) ?? [], londonDate(now)) : undefined;
  const source = { tool: 'sara' as const, sessionId, at: now };
  const cards = accepted.map((d) => cardFromDraft(d, source, now));
  const errors: ErrorRow[] = st.result.errors.map((e) => ({
    id: ulid(), at: now, source, channel: 'speech', type: e.type, wrong: e.wrong, right: e.right, context: e.context,
    explanation: e.explanation, severity: clampSeverity(e.severity), selfCorrected: e.selfCorrected, friendCorrected: e.prompted && !e.selfCorrected,
    cardId: cardForError(cards, e.wrong), correctUsesSince: 0,
  }));
  const m = computeMetrics(st);
  await db.transaction('rw', [db.cards, db.errors, db.metrics, db.sessions, db.habits], async () => {
    await db.cards.bulkPut(cards);
    await db.errors.bulkPut(errors);
    const opts = { tool: 'sara' as const, sessionId, at: now };
    await recordMetric('sara.minutes', m.minutes, opts);
    await recordMetric('speech.englishPerMin', m.englishPerMin, { ...opts, tags: { source: 'sara' } });
    if (m.selfCorrectRate !== undefined) await recordMetric('sara.selfCorrectRate', m.selfCorrectRate, opts);
    if (m.latencyP50 !== undefined) await recordMetric('sara.latencyP50', m.latencyP50, opts);
    if (missionResult) {
      const tags = { week: String(missionResult.week), run: missionResult.run };
      await recordMetric('mission.goals', missionResult.goalsMet.filter(Boolean).length / Math.max(1, missionResult.goalsMet.length), { ...opts, tags });
      const uses = missionResult.right + missionResult.wrong;
      if (uses) await recordMetric('mission.structure', missionResult.right / uses, { ...opts, tags });
      if (missionResult.check?.banks) await recordMetric('mission.banked', 1, { ...opts, tags });
    }
    await setHabit(10, true, londonDate(now)); // Sara is the plan's drill block; the friend chat is 5
    await db.sessions.update(sessionId, { status: 'done', wordCount: st.turns.filter((t) => t.who === 'me').reduce((n, t) => n + t.text.split(/\s+/).length, 0) });
  });
  const lines = st.turns.filter((t) => t.who === 'me').map((t) => t.text);
  await detectAndRecord(lines, { where: 'sara', sessionId, tool: 'sara', settings }).catch(() => undefined);
  const next: SaraState = { ...st, phase: 'done', ...(missionResult ? { missionResult } : {}) };
  await saveState(sessionId, next);
  return next;
}

// ---------- family missions (build 3) ----------

/** Every finished mission run on this device (and synced ones), from the Sara sessions. */
export async function missionRuns(): Promise<MissionRun[]> {
  return (await saraSessions()).map((s) => stateOf(s).missionResult).filter((r): r is NonNullable<SaraState['missionResult']> => !!r)
    .map(({ check: _check, ...r }) => r);
}

/** The learner's checked goals plus Claude's structure count, judged against their own baseline. */
async function judgeRun(st: SaraState, goalsMet: boolean[], date: string): Promise<NonNullable<SaraState['missionResult']>> {
  const m = st.mission!;
  const runs = await missionRuns();
  const run: MissionRun = {
    week: m.week, run: m.run, date, goalsMet: m.goals.map((_, i) => !!goalsMet[i]),
    right: st.result?.structure?.right ?? 0, wrong: st.result?.structure?.wrong ?? 0, englishPerMin: computeMetrics(st).englishPerMin,
    ...(m.part ? { part: m.part } : {}),
  };
  return { ...run, check: bankCheck(run, missionBaseline(runs)) };
}

/** What the mission card shows: this week's card, where it stands, and what to do next. */
export interface MissionPlan {
  card: MissionCard;
  status: ReturnType<typeof missionStatus>;
  baseline: ReturnType<typeof missionBaseline>;
  /** A banked mission due for its rerun, or an unbanked earlier one, for the Talk round. */
  rerun?: { card: MissionCard; why: string };
}

export async function missionPlan(date = londonDate()): Promise<MissionPlan | undefined> {
  const card = missionOn(date);
  if (!card) return undefined;
  const runs = await missionRuns();
  const baseline = missionBaseline(runs);
  const due = dueRerun(date, runs, baseline);
  const dueCard = due && missionFor(due.week);
  const old = carriedOver(date, runs, baseline);
  const rerun = dueCard ? { card: dueCard, why: `Banked ${due!.bankedOn}: rerun with a new twist` } : old ? { card: old, why: 'Not banked yet: one more go' } : undefined;
  return { card, status: missionStatus(card.week, runs, baseline), baseline, ...(rerun ? { rerun } : {}) };
}

/**
 * Start a mission run as a Sara session. A run started today and not finished is reused, so opening the
 * same round twice (or coming Back) doesn't make a second chat.
 */
export async function startMission(run: RunKind, settings: Settings, date = londonDate()): Promise<SessionRow | undefined> {
  const plan = await missionPlan(date);
  if (!plan) return undefined;
  const card = run === 'rerun' ? plan.rerun?.card ?? plan.card : plan.card;
  const open = (await saraSessions()).find((s) => {
    const m = stateOf(s).mission;
    return m && m.week === card.week && m.run === run && s.status !== 'done' && londonDate(s.startedAt) === date;
  });
  if (open) return open;
  const runs = await missionRuns();
  const status = missionStatus(card.week, runs, missionBaseline(runs));
  const scene = run === 'rehearse' ? card.rehearse : card.hard;
  const part = run === 'hard' ? status.part : undefined;
  const k = runs.filter((r) => r.week === card.week && r.run !== 'rehearse').length;
  const hide = (t: string) => redact(t, settings.redactNames, settings.friendName).text;
  const mission: MissionInfo = {
    week: card.week, run, title: scene.title, fa: scene.fa, role: hide(roleFor(scene, settings.family ?? [])), goal: scene.goal,
    goals: goalsFor(card, part), target: card.target,
    ...(run === 'rehearse' ? {} : { twist: twistFor(card, k) }),
    ...(part ? { part } : {}),
  };
  const now = Date.now();
  const st: SaraState = { mode: 'mission', mission, turns: [], summarisedUpTo: 0, redactions: [], costUsd: 0, phase: 'chat' };
  const row: SessionRow = { id: ulid(), tool: 'sara', startedAt: now, status: 'captured', mode: 'mission', topic: `mission-${card.week}-${run}`, analysis: st, updatedAt: now };
  await db.sessions.add(row);
  return row;
}

/** The fixes to say three times: the latest finished chat's errors, else the learner's top recent errors. */
export async function fixesToSay(limit = 3): Promise<{ wrong: string; right: string; why: string }[]> {
  const last = (await saraSessions()).find((s) => s.status === 'done' && stateOf(s).result?.errors.length);
  const fromChat = last ? stateOf(last).result!.errors.filter((e) => !e.selfCorrected).sort((a, b) => b.severity - a.severity) : [];
  const out = fromChat.map((e) => ({ wrong: e.wrong, right: e.right, why: e.explanation }));
  if (out.length < limit) {
    const since = Date.now() - 14 * 86_400_000;
    const recent = (await db.errors.where('at').above(since).toArray()).filter((e) => !e.disputed && !e.retiredAt).sort((a, b) => b.severity - a.severity || b.at - a.at);
    for (const e of recent) if (!out.some((x) => key(x.right) === key(e.right))) out.push({ wrong: e.wrong, right: e.right, why: e.explanation ?? '' });
  }
  return out.slice(0, limit);
}



/** Rough cost of a chat this long, for the Settings estimate: measured from apiLog once there is history. */
export async function averageChatCost(): Promise<{ perChat: number; chats: number } | undefined> {
  const s = (await saraSessions()).filter((x) => x.status === 'done' || stateOf(x).turns.length > 4).slice(0, 10);
  if (!s.length) return undefined;
  return { perChat: s.reduce((n, x) => n + stateOf(x).costUsd, 0) / s.length, chats: s.length };
}
