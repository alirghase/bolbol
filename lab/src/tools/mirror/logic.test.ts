// @vitest-environment node
import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, DEFAULT_SETTINGS, habitDay, metricSeries, type Settings } from '../../core/db';
import {
  analyseStep, analysisInput, audioKey, createMirror, createRetell, storyStats, deleteMirror, errorsPerMin, nextRound, saveRound, saveStep, saveTypedText, topicFor, transcribeStep, NO_KEY_NOTE,
  type MirrorState,
} from './logic';
import { SELF_TEST, STORIES } from './topics';
import { PASS_MARKS, passes, phaseOn } from './passmarks';
import type { MirrorOut } from './schema';

const settings: Settings = {
  ...DEFAULT_SETTINGS, transcriber: 'azure', redactNames: ['سارا'],
  keys: { anthropic: 'sk-ant-test', azureSpeech: { key: 'az', region: 'uksouth' } },
};

/** An Azure reply: words 0.3 s long, 0.1 s apart, one 2.5 s pause before «میوه». */
function azure(words: string[]) {
  let t = 0;
  const ws = words.map((w) => {
    if (w === 'میوه') t += 2.4;
    const x = { text: w, offsetMilliseconds: Math.round(t * 1000), durationMilliseconds: 300 };
    t += 0.4;
    return x;
  });
  return { durationMilliseconds: t * 1000, combinedPhrases: [{ text: words.join(' ') }], phrases: [{ offsetMilliseconds: 0, durationMilliseconds: t * 1000, text: words.join(' '), words: ws }] };
}

const OUT: MirrorOut = {
  fixes: [1, 2, 3, 4].map((n) => ({ what: `fix ${n}`, why: 'because', examples: [{ said: 'من رفتم بازار', better: 'رفتم بازار' }] })),
  errors: [
    { type: 'verb.ending', wrong: 'رفتیم', right: 'رفتم', context: 'رفتم بازار', explanation: 'x', severity: 2, selfCorrected: false },
    { type: 'verb.ending', wrong: 'خریدیم', right: 'خریدم', context: 'میوه خریدم', explanation: 'x', severity: 3, selfCorrected: true },
  ],
  rewrite: 'دیروز رفتم بازار، یه کم میوه خریدم.',
  cards: [{ fa: 'یه کم میوه خریدم', en: 'I bought a bit of fruit', tr: 'ye kam mive kharidam', kind: 'phrase', words: ['میوه'], why: 'long pause' }],
  praise: 'Round 3 was much smoother.',
};

let bodies: string[] = [];
beforeEach(async () => {
  await db.delete();
  await db.open();
  bodies = [];
  vi.stubGlobal('fetch', vi.fn(async (u: unknown, init?: RequestInit) => {
    const url = String(u);
    if (url.includes('cognitive.microsoft.com')) {
      return new Response(JSON.stringify(azure(['دیروز', 'با', 'سارا', 'رفتم', 'بازار', 'یه', 'کم', 'اِم', 'میوه', 'خریدم'])), { status: 200, headers: { 'content-type': 'application/json' } });
    }
    if (typeof init?.body === 'string') bodies.push(init.body);
    return new Response(JSON.stringify({
      id: 'm', type: 'message', role: 'assistant', model: 'claude-opus-5-5', content: [{ type: 'text', text: JSON.stringify(OUT) }],
      stop_reason: 'end_turn', stop_sequence: null, usage: { input_tokens: 100, output_tokens: 100, cache_read_input_tokens: 0, cache_creation_input_tokens: 0 },
    }), { status: 200, headers: { 'content-type': 'application/json' } });
  }));
});

const blob = () => new Blob([new Uint8Array(100)], { type: 'audio/webm' });
const st = (s: { analysis?: unknown }) => s.analysis as MirrorState;

describe('Fluency Mirror', () => {
  it('draws topics deterministically per date; the self-test never repeats the last test', () => {
    expect(topicFor('432', '2026-12-07')).toEqual(topicFor('432', '2026-12-07'));
    expect(topicFor('432', '2026-12-07', 1)).not.toEqual(topicFor('432', '2026-12-07', 0));
    const t = topicFor('self-test', '2027-01-02');
    expect(SELF_TEST).toContainEqual(t);
    expect(topicFor('self-test', '2027-01-02', 0, t.en).en).not.toBe(t.en);
  });

  it('4-3-2 records three rounds and keeps each on the device', async () => {
    let s = await createMirror('432', topicFor('432', '2026-12-07'));
    expect(st(s).rounds.map((r) => r.limitSec)).toEqual([240, 180, 120]);
    s = await saveRound(s, 0, blob(), 240);
    expect(nextRound(st(s))).toBe(1);
    s = await saveRound(s, 1, blob(), 185);
    s = await saveRound(s, 2, blob(), 100);
    expect(st(s).stage).toBe('recorded');
    expect(st(s).rounds[1]!.overTime).toBe(true);
    expect(await db.audio.get(audioKey(s.id, 2))).toBeTruthy();
    await deleteMirror(s);
    expect(await db.audio.get(audioKey(s.id, 0))).toBeUndefined();
  });

  it('transcribes with word times, redacts names, and measures pauses on the phone', async () => {
    let s = await createMirror('benchmark', topicFor('benchmark', '2026-12-07'));
    s = await saveRound(s, 0, blob(), 120);
    s = await transcribeStep(s, settings);
    const r = st(s).rounds[0]!;
    expect(st(s).stage).toBe('transcribed');
    expect(r.text).not.toContain('سارا');
    expect(st(s).redactions[0]!.original).toBe('سارا');
    expect(r.fluency!.maxPauseSec).toBeCloseTo(2.5);
    expect(r.fluency!.filled).toBe(1);
    expect(r.fluency!.longPauses[0]!.after).toContain('میوه');
  });

  it('with no transcription key, uses what the browser heard live, never an error', async () => {
    const none: Settings = { ...settings, keys: { anthropic: 'sk-ant-test' } };
    let s = await createMirror('benchmark', topicFor('benchmark', '2026-12-07'));
    s = await saveRound(s, 0, blob(), 60, 'دیروز با سارا رفتم بازار');
    s = await transcribeStep(s, none);
    expect(st(s).error).toBeUndefined();
    expect(st(s).stage).toBe('transcribed');
    expect(st(s).note).toBe(NO_KEY_NOTE);
    expect(st(s).rounds[0]!.heardBy).toBe('browser');
    expect(st(s).rounds[0]!.text).not.toContain('سارا');
    expect(st(s).rounds[0]!.rough).toBeGreaterThan(3);
  });

  it('with no key and nothing heard, asks the learner to type it, then measures', async () => {
    const none: Settings = { ...settings, keys: {} };
    let s = await createMirror('432', topicFor('432', '2026-12-07'));
    for (const i of [0, 1, 2]) s = await saveRound(s, i, blob(), 60, i === 1 ? 'یه چیزی گفتم' : undefined);
    s = await transcribeStep(s, none);
    expect(st(s).error).toBeUndefined();
    expect(st(s).needsText).toBe(true);
    expect(st(s).stage).toBe('recorded');
    s = await saveTypedText(s, ['رفتم بازار', '', 'میوه خریدم'], none);
    expect(st(s).stage).toBe('transcribed');
    expect(st(s).rounds.map((r) => r.heardBy)).toEqual(['typed', 'browser', 'typed']);
    expect(st(s).rounds[0]!.rough).toBeCloseTo(2);
  });

  it('when the transcriber fails, falls back to the live caption with a gentle note', async () => {
    vi.stubGlobal('fetch', vi.fn(async () => new Response('bad key', { status: 401 })));
    let s = await createMirror('benchmark', topicFor('benchmark', '2026-12-07'));
    s = await saveRound(s, 0, blob(), 60, 'رفتم بازار');
    s = await transcribeStep(s, settings);
    expect(st(s).error).toBeUndefined();
    expect(st(s).stage).toBe('transcribed');
    expect(st(s).note).toMatch(/didn't work/);
  });

  it('sends rounds, metrics and long pauses (no word times) to one Opus call and caps the fixes', async () => {
    let s = await createMirror('benchmark', topicFor('benchmark', '2026-12-07'));
    s = await saveRound(s, 0, blob(), 120);
    s = await transcribeStep(s, settings);
    const input = analysisInput(st(s), [], []);
    expect(input).toContain('<long_pauses>');
    expect(input).toContain('2.5 s');
    expect(input).not.toContain('سارا');
    s = await analyseStep(s, settings);
    expect(bodies).toHaveLength(1);
    expect(JSON.parse(bodies[0]!).model).toBe('claude-opus-5-5');
    expect(st(s).result!.fixes).toHaveLength(3);
    expect(st(s).stage).toBe('analysed');
  });

  it('saves cards, speech errors, per-round metrics and habit 4', async () => {
    let s = await createMirror('benchmark', topicFor('benchmark', '2026-12-07'));
    s = await saveRound(s, 0, blob(), 120);
    s = await transcribeStep(s, settings);
    s = await analyseStep(s, settings);
    // 1 counted error (the self-corrected one isn't), over the speaking time.
    expect(errorsPerMin(st(s))).toBeCloseTo(1 / (st(s).rounds[0]!.fluency!.speakingSec / 60));
    s = await saveStep(s, OUT.cards, settings);
    expect(s.status).toBe('done');
    expect(await db.cards.where('source.tool').equals('mirror').count()).toBe(1);
    const errs = await db.errors.toArray();
    expect(errs).toHaveLength(2);
    expect(errs.every((e) => e.channel === 'speech')).toBe(true);
    const wpm = await metricSeries('speech.wpm');
    expect(wpm.at(-1)!.tags).toEqual({ mode: 'benchmark', round: '1' });
    expect((await metricSeries('speech.maxPauseSec')).at(-1)!.value).toBeCloseTo(2.5);
    expect((await habitDay()).done[4]).toBeDefined();
  });

  it('pass marks follow the plan by phase', () => {
    expect(phaseOn('2026-12-12')).toBe(1);
    expect(phaseOn('2027-02-13')).toBe(2);
    expect(phaseOn('2027-01-10')).toBe(2);
    expect(phaseOn('2027-03-10')).toBe(3);
    expect(phaseOn('2027-06-05')).toBe(4);
    const p1 = PASS_MARKS[0]!;
    expect(passes(p1, { wpm: 30, maxPauseSec: 4.9 })).toBe(true);
    expect(passes(p1, { wpm: 90, maxPauseSec: 6 })).toBe(false);
    expect(passes(PASS_MARKS[1]!, { wpm: 65, errorsPerMin: 3, maxPauseSec: 9 })).toBe(true);
    expect(passes(PASS_MARKS[1]!, { wpm: 65, errorsPerMin: 4, maxPauseSec: 0 })).toBe(false);
  });

  it('story ladder: 4 steps (1, 3, 6 sentences, then 3 minutes), story topics, story prompt, then a retell with the fixes', async () => {
    const none: Settings = { ...settings, keys: { anthropic: 'sk-ant-test' } };
    const topic = topicFor('story', '2026-12-13');
    expect(STORIES).toContainEqual(topic);
    expect(topicFor('story', '2026-12-13')).toEqual(topic);
    let s = await createMirror('story', topic);
    expect(st(s).rounds.map((r) => r.limitSec)).toEqual([20, 45, 90, 180]);
    const said = ['دیروز گم شدم.', 'اول رفتم ایستگاه. بعدش قطار نیومد.', 'ولی یه نفر کمکم کرد چون خیلی مهربون بود.', 'دیروز اول رفتم ایستگاه، بعدش قطار نیومد، ولی یه خانمی کمکم کرد. آخرش رسیدم خونه.'];
    for (const i of [0, 1, 2, 3]) s = await saveRound(s, i, blob(), [10, 30, 60, 150][i]!, said[i]);
    s = await transcribeStep(s, none);
    expect(st(s).stage).toBe('transcribed');
    expect(storyStats(st(s).rounds[3]!)).toEqual({ words: 15, links: 4 });
    s = await analyseStep(s, none);
    expect(st(s).stage).toBe('analysed');
    const sent = JSON.parse(bodies.at(-1)!);
    expect(JSON.stringify(sent.system)).toContain('This session is a story');
    expect(sent.messages[0].content).toContain('<ladder>');

    s = await saveStep(s, []);
    expect((await metricSeries('speech.wpm')).map((m) => m.tags?.round)).toEqual(['4']);
    const r = await createRetell(s);
    expect(st(r).mode).toBe('retell');
    expect(st(r).topic).toEqual(topic);
    expect(st(r).rounds.map((x) => x.limitSec)).toEqual([180]);
    expect(st(r).retell).toMatchObject({ of: s.id, links: 4, words: 15, rewrite: OUT.rewrite, fixes: ['fix 1', 'fix 2', 'fix 3'] });
    const input = analysisInput(st(r), [], []);
    expect(input).toContain('<first_telling>');
    expect(input).toContain('fix 2');
    expect(input).not.toContain('<ladder>');
  });
});
