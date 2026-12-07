// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, DEFAULT_SETTINGS, metricSeries, type Settings } from '../../core/db';
import { analyseStep, cleanupStep, computeMetrics, createSession, pickSpeaker, saveStep, transcribeStep, type Turn } from './logic';

const settings: Settings = {
  ...DEFAULT_SETTINGS,
  keys: { anthropic: 'sk-ant-test', azureSpeech: { key: 'az', region: 'uksouth' } },
  transcriber: 'azure', friendName: 'سارا', redactNames: ['مریم', 'Maryam'],
};

const AZURE = {
  durationMilliseconds: 60000,
  phrases: [
    { offsetMilliseconds: 0, durationMilliseconds: 5000, speaker: 1, text: 'سلام سارا، دیروز من می‌ره خونه‌ی مریم' },
    { offsetMilliseconds: 5000, durationMilliseconds: 5000, speaker: 2, text: 'آهان، رفتی خونه‌ی مریم؟ چه خوب' },
    { offsetMilliseconds: 10000, durationMilliseconds: 10000, speaker: 1, text: 'آره، it was really nice. Maryam گفت بیا' },
  ],
};

const CLEANUP = (consent: boolean) => ({ turns: consent ? [
  { from: 0, speaker: 'learner', clean: 'سلام [دوست]، دیروز من می‌ره خونه‌ی [P1]', english: [], uncertain: [] },
  { from: 1, speaker: 'partner', clean: 'آهان، رفتی خونه‌ی [P1]؟ چه خوب', english: [], uncertain: [] },
  { from: 2, speaker: 'learner', clean: 'آره، it was really nice. [P2] گفت بیا', english: ['it was really nice'], uncertain: [] },
] : [
  { from: 0, speaker: 'learner', clean: 'سلام [دوست]، دیروز من می‌ره خونه‌ی [P1]', english: [], uncertain: [] },
  { from: 2, speaker: 'learner', clean: 'آره، it was really nice. [P2] گفت بیا', english: ['it was really nice'], uncertain: [] },
] });

const ANALYSIS = {
  errors: [
    { type: 'verb.tense', wrong: 'من می‌ره', right: 'من رفتم', context: 'دیروز رفتم خونه‌ی [P1]', explanation: 'Past event: use the past tense, first person.', severity: 3, selfCorrected: false, partnerCorrected: true, at: 0 },
    { type: 'verb.ending', wrong: 'می‌ره', right: 'می‌رم', context: '', explanation: 'x', severity: 2, selfCorrected: true, partnerCorrected: false },
  ],
  englishFallbacks: [{ en: 'it was really nice', fa: 'خیلی خوش گذشت', at: 10 }],
  topFixes: [{ pattern: 'Past events need the past tense.', type: 'verb.tense', examples: ['من می‌ره → رفتم'] }],
  partnerPhrases: [{ fa: 'چه خوب', en: 'How nice', at: 5 }],
  markedMoments: [],
  cards: [
    { fa: 'دیروز رفتم خونه‌ی دوستم', en: 'Yesterday I went to my friend\'s', tr: 'diruz raftam khoone-ye doostam', kind: 'fix', wrong: 'من می‌ره', words: ['رفتم'], why: 'top fix' },
    { fa: 'خیلی خوش گذشت', en: 'It was really fun', tr: 'kheyli khosh gozasht', kind: 'phrase', words: ['خوش'], why: 'English fallback' },
    { fa: 'خيلي خوش گذشت', en: 'dup with Arabic letters', tr: '', kind: 'phrase', words: [], why: 'dup' },
  ],
  praise: 'You kept going in Persian after the English slip.',
};

let bodies: string[] = [];
let consent = true;

function anthropicReply(obj: unknown) {
  return new Response(JSON.stringify({
    id: 'msg_1', type: 'message', role: 'assistant', model: 'claude-opus-5-5',
    content: [{ type: 'text', text: JSON.stringify(obj) }], stop_reason: 'end_turn', stop_sequence: null,
    usage: { input_tokens: 1000, output_tokens: 500, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
  }), { status: 200, headers: { 'content-type': 'application/json' } });
}

beforeEach(async () => {
  await db.delete();
  await db.open();
  bodies = [];
  vi.stubGlobal('fetch', vi.fn(async (url: string | URL | Request, init?: RequestInit) => {
    const u = String(url instanceof Request ? url.url : url);
    const body = init?.body;
    if (typeof body === 'string') bodies.push(body);
    if (u.includes('cognitive.microsoft.com')) return new Response(JSON.stringify(AZURE), { status: 200 });
    if (u.includes('api.anthropic.com')) {
      const b = typeof body === 'string' ? body : '';
      return anthropicReply(b.includes('You clean speech-to-text') ? CLEANUP(consent) : ANALYSIS);
    }
    if (u.includes('weeks/index.json') || u.endsWith('.json')) return new Response('{}', { status: 404 });
    throw new Error('unexpected fetch ' + u);
  }));
});
afterEach(() => vi.unstubAllGlobals());

async function runAll(withConsent: boolean) {
  consent = withConsent;
  let s = await createSession(new Blob(['audio'], { type: 'audio/webm' }), { consent: withConsent, marks: [] });
  s = await transcribeStep(s, settings);
  if ((s.analysis as { error?: string }).error) throw new Error((s.analysis as { error: string }).error);
  if (!withConsent) s = await pickSpeaker(s, 'S1');
  s = await cleanupStep(s, settings);
  s = await analyseStep(s, settings);
  return s;
}

describe('debrief pipeline', () => {
  it('never sends redacted names to Claude (acceptance 5)', async () => {
    const s = await runAll(true);
    expect((s.analysis as { stage: string }).stage).toBe('analysed');
    expect(bodies.length).toBe(2);
    for (const b of bodies) expect(b).not.toMatch(/سارا|مریم|Maryam/);
  });

  it('drops partner lines before any Claude call when the friend did not agree', async () => {
    await runAll(false);
    expect(bodies[0]).not.toContain('رفتی خونه');
    expect(bodies[0]).toContain('learner');
  });

  it('dedupes and caps cards, keeps Persian letters, and saves errors, cards and metrics', async () => {
    let s = await runAll(true);
    const st = s.analysis as { result: { cards: { fa: string }[] } };
    expect(st.result.cards.map((c) => c.fa)).toEqual(['دیروز رفتم خونه‌ی دوستم', 'خیلی خوش گذشت']);
    s = await saveStep(s, st.result.cards as never);
    expect(await db.cards.count()).toBe(2);
    expect(await db.errors.count()).toBe(2);
    expect((await db.errors.toArray()).some((e) => /[يك]/.test(e.right + e.context))).toBe(false);
    for (const m of ['speech.errorsPer100', 'speech.englishPerMin', 'speech.talkShare', 'speech.wpm']) {
      expect((await metricSeries(m)).length).toBe(1);
    }
    expect(s.status).toBe('done');
  });

  it('can resume: a failed step keeps earlier work and does not repeat it', async () => {
    let s = await createSession(new Blob(['a']), { consent: true, marks: [] });
    s = await transcribeStep(s, settings);
    const asrCalls = (fetch as unknown as { mock: { calls: unknown[][] } }).mock.calls.length;
    s = await cleanupStep(s, { ...settings, keys: { ...settings.keys, anthropic: undefined } });
    expect((s.analysis as { error?: string }).error).toMatch(/Anthropic key/);
    expect(s.transcriptId).toBeTruthy();
    s = await cleanupStep(s, settings);
    expect((fetch as unknown as { mock: { calls: { 0: unknown }[] } }).mock.calls.filter((c) => String(c[0]).includes('microsoft')).length).toBe(1);
    expect(asrCalls).toBeGreaterThan(0);
  });
});

describe('metrics', () => {
  const turns: Turn[] = [
    { i: 0, start: 0, end: 30, speaker: 'learner', clean: 'من دیروز رفتم خونه so nice', english: [], uncertain: [] },
    { i: 1, start: 30, end: 60, speaker: 'partner', clean: 'چه خوب', english: [], uncertain: [] },
  ];
  it('excludes self-corrected and severity-1 errors from errorsPer100', () => {
    const m = computeMetrics(turns, {
      errors: [
        { type: 'verb.tense', wrong: '', right: '', context: '', explanation: '', severity: 2, selfCorrected: false, partnerCorrected: false },
        { type: 'verb.tense', wrong: '', right: '', context: '', explanation: '', severity: 3, selfCorrected: true, partnerCorrected: false },
        { type: 'verb.tense', wrong: '', right: '', context: '', explanation: '', severity: 1, selfCorrected: false, partnerCorrected: false },
      ],
      englishFallbacks: [],
    });
    expect(m.learnerWords).toBe(6);
    expect(m.errorsPer100).toBeCloseTo(100 / 6);
    expect(m.talkShare).toBe(0.5);
    expect(m.englishPerMin).toBe(4);
    expect(m.wpm).toBe(12);
  });
});
