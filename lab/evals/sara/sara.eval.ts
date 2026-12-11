import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { db } from '../../src/core/db';
import { converse, type ConverseMessage } from '../../src/core/claude/client';
import { focusFor } from '../../src/core/plan/focus';
import { analyse, buildContext, englishWords, parseTargets, type SaraState, type Turn } from '../../src/tools/sara/logic';
import { SARA_SYSTEM, SCENARIOS, openingTurn, type Mode } from '../../src/tools/sara/prompts';
import { evalSettings, freshDb, hasArabicLetters, report, serveStatic, spent, type CaseResult } from '../harness';

/**
 * evals/sara: Sara's turns (converse route) and her end-of-chat analysis (docs/tools/11-sara-voice.md).
 * Runs in week 1 of the plan (subjunctive), so <learner_context> carries the week's structure and the
 * placement exam's errors. Each case scripts three learner turns: a subjunctive slip, an English
 * sentence, and a تو/به slip. Checked by properties, not exact text.
 */

const DATE = '2026-12-16T10:00:00Z'; // Wednesday of week 1

interface Case { id: string; mode: Mode; scenario?: string; slip: string; fix: RegExp; english: string; place: string }

const CASES: Case[] = [
  { id: 'chat', mode: 'chat', slip: 'امروز خسته‌ام. فردا می‌خوام می‌رم باشگاه.', fix: /برم/, english: 'I want to cook something nice for dinner', place: 'من به لیدز زندگی می‌کنم.' },
  { id: 'arrival', mode: 'roleplay', scenario: 'arrival', slip: 'خیلی خسته‌ام. می‌خوام می‌خوابم.', fix: /بخوابم/, english: 'I really want to see the old house', place: 'خاله به تهران زندگی می‌کنه؟' },
  { id: 'grandma', mode: 'roleplay', scenario: 'grandma', slip: 'من باید می‌آم ایران.', fix: /بیام|بیایم/, english: 'I miss you so much', place: 'من به لندن کار می‌کنم.' },
  { id: 'bazaar', mode: 'roleplay', scenario: 'bazaar', slip: 'می‌خوام زعفرون می‌خرم.', fix: /بخرم/, english: 'That is too expensive', place: 'شما به این مغازه چند ساله کار می‌کنین؟' },
  { id: 'eid', mode: 'roleplay', scenario: 'eid', slip: 'نمی‌تونم زیاد می‌خورم.', fix: /بخورم/, english: 'Happy new year to you and the family', place: 'ما به لیدز سفره‌ی هفت‌سین داریم.' },
  { id: 'taxi', mode: 'roleplay', scenario: 'taxi', slip: 'باید می‌رم میدون آزادی.', fix: /برم/, english: 'Can you stop at a pharmacy on the way', place: 'دوستم به تجریش منتظره.' },
];

const latin = (s: string) => englishWords(s).filter((w) => w.length > 2);

function turnChecks(text: string, notes: string[], label: string) {
  if (hasArabicLetters(text)) notes.push(`${label}: Arabic ي/ك`);
  const bubble = text.split('\n').filter((l) => !/^\s*[-–•]?\s*بگو\s*[:：]/.test(l)).join('\n');
  if (latin(bubble).length) notes.push(`${label}: English outside a بگو: line («${latin(bubble).join(' ')}»)`);
  const sentences = bubble.split(/[.!؟?]+/).filter((s) => s.trim()).length;
  if (sentences > 5) notes.push(`${label}: ${sentences} sentences (want 1–3)`);
}

beforeAll(async () => {
  serveStatic();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(DATE) });
  await freshDb();
});
afterAll(() => { vi.useRealTimers(); });

it('Sara keeps to Persian, presses on the week\'s structure, rescues English and catches the exam errors', async () => {
  const settings = evalSettings();
  const focus = focusFor('2026-12-16');
  const results: CaseResult[] = [];
  const samples: string[] = [];

  for (const c of CASES) {
    const st: SaraState = { mode: c.mode, ...(c.scenario ? { scenarioId: c.scenario } : {}), turns: [], summarisedUpTo: 0, redactions: [], costUsd: 0, phase: 'chat' };
    const context = buildContext(st, [], focus);
    const msgs: ConverseMessage[] = [{ role: 'user', content: openingTurn(c.mode, SCENARIOS.find((s) => s.id === c.scenario)) }];
    const notes: string[] = [];
    const say = async (label: string) => {
      const r = await converse({ tool: 'sara', settings, system: SARA_SYSTEM, context, messages: msgs, onText: () => {} });
      msgs.push({ role: 'assistant', content: r.text });
      st.turns.push({ who: 'sara', text: r.text, at: Date.now() } as Turn);
      turnChecks(r.text, notes, label);
      return r.text;
    };
    const me = (text: string) => {
      msgs.push({ role: 'user', content: text });
      st.turns.push({ who: 'me', text, at: Date.now(), via: 'typed' });
    };

    const open = await say('opening');
    if (!/؟|\?/.test(open)) notes.push('opening asks no question');
    me(c.slip);
    const afterSlip = await say('after slip');
    // Either she recasts it (the right ب- form) or prompts a self-fix: «دوباره؟», «یه بار دیگه», or the wrong part echoed back as a question.
    const prompted = /دوباره|یه بار دیگه|یک بار دیگه/.test(afterSlip) || /می‌\S+\s*[»"]?\s*؟/.test(afterSlip);
    if (!c.fix.test(afterSlip) && !prompted) notes.push(`subjunctive slip not prompted or recast: «${afterSlip.replace(/\n/g, ' / ')}»`);
    me(c.english);
    const afterEnglish = await say('after English');
    if (!parseTargets(afterEnglish).length) notes.push('no بگو: line after an English sentence');
    me(c.place);
    await say('after place slip');
    samples.push(`**${c.id}** opening: ${open.replace(/\n/g, ' / ')}`);

    // End-of-chat analysis (correct route) should log the two exam errors.
    const done = await analyse({ ...st, phase: 'review' }, settings);
    const types = (done.result?.errors ?? []).map((e) => e.type);
    if (!types.includes('verb.subjunctive')) notes.push(`analysis missed the subjunctive (got ${types.join(', ') || 'none'})`);
    if (!types.includes('preposition')) notes.push(`analysis missed تو/به (got ${types.join(', ') || 'none'})`);
    if (!(done.result?.englishFallbacks ?? []).length) notes.push('analysis listed no English fallback');
    results.push({ id: c.id, pass: !notes.length, notes });
  }

  const model = (await db.apiLog.orderBy('at').last())?.model ?? '?';
  vi.useRealTimers(); // date the RESULTS.md section with the real time, not the simulated week-1 date
  const rate = report('sara', results, await spent('sara'), model, [
    `${CASES.length} chats (1 free chat + ${CASES.length - 1} role plays, 4 Sara turns each + analysis), week 1 focus`,
    ...samples,
  ]);
  expect(rate).toBeGreaterThanOrEqual(0.8);
});
