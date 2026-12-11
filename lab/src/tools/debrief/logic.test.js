// @vitest-environment node
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';
import { db, DEFAULT_SETTINGS, metricSeries } from '../../core/db';
import { analyseStep, chatSpeakers, cleanupStep, computeMetrics, createSession, createTextSession, parseChat, pickSpeaker, saveStep, transcribeStep } from './logic';
const settings = {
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
const CLEANUP = (consent) => ({ turns: consent ? [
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
let bodies = [];
let consent = true;
function anthropicReply(obj) {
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
    vi.stubGlobal('fetch', vi.fn(async (url, init) => {
        const u = String(url instanceof Request ? url.url : url);
        const body = init?.body;
        if (typeof body === 'string')
            bodies.push(body);
        if (u.includes('cognitive.microsoft.com'))
            return new Response(JSON.stringify(AZURE), { status: 200 });
        if (u.includes('api.anthropic.com')) {
            const b = typeof body === 'string' ? body : '';
            return anthropicReply(b.includes('You clean speech-to-text') ? CLEANUP(consent) : ANALYSIS);
        }
        if (u.includes('weeks/index.json') || u.endsWith('.json'))
            return new Response('{}', { status: 404 });
        throw new Error('unexpected fetch ' + u);
    }));
});
afterEach(() => vi.unstubAllGlobals());
async function runAll(withConsent) {
    consent = withConsent;
    let s = await createSession(new Blob(['audio'], { type: 'audio/webm' }), { consent: withConsent, marks: [] });
    s = await transcribeStep(s, settings);
    if (s.analysis.error)
        throw new Error(s.analysis.error);
    if (!withConsent)
        s = await pickSpeaker(s, 'S1');
    s = await cleanupStep(s, settings);
    s = await analyseStep(s, settings);
    return s;
}
describe('debrief pipeline', () => {
    it('never sends redacted names to Claude (acceptance 5)', async () => {
        const s = await runAll(true);
        expect(s.analysis.stage).toBe('analysed');
        expect(bodies.length).toBe(2);
        for (const b of bodies)
            expect(b).not.toMatch(/سارا|مریم|Maryam/);
    });
    it('drops partner lines before any Claude call when the friend did not agree', async () => {
        await runAll(false);
        expect(bodies[0]).not.toContain('رفتی خونه');
        expect(bodies[0]).toContain('learner');
    });
    it('dedupes and caps cards, keeps Persian letters, and saves errors, cards and metrics', async () => {
        let s = await runAll(true);
        const st = s.analysis;
        expect(st.result.cards.map((c) => c.fa)).toEqual(['دیروز رفتم خونه‌ی دوستم', 'خیلی خوش گذشت']);
        s = await saveStep(s, st.result.cards);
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
        const asrCalls = fetch.mock.calls.length;
        s = await cleanupStep(s, { ...settings, keys: { ...settings.keys, anthropic: undefined } });
        expect(s.analysis.error).toMatch(/Anthropic key/);
        expect(s.transcriptId).toBeTruthy();
        s = await cleanupStep(s, settings);
        expect(fetch.mock.calls.filter((c) => String(c[0]).includes('microsoft')).length).toBe(1);
        expect(asrCalls).toBeGreaterThan(0);
    });
});
describe('metrics', () => {
    const turns = [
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
describe('text chats (no recording)', () => {
    const CHAT = [
        '07/12/2026, 21:15 - Sara: سلام! خوبی؟ دیروز با مریم بودی؟',
        '07/12/2026, 21:16 - Me: آره، من می‌ره خونه‌ی مریم',
        'it was really nice',
        '07/12/2026, 21:16 - Sara: <Media omitted>',
        '[07/12/2026, 21:17:03] Me: فردا می‌خوام برم بازار',
    ].join('\n');
    it('parses WhatsApp exports, joins continuation lines and drops media', () => {
        const lines = parseChat(CHAT);
        expect(lines).toHaveLength(3);
        expect(lines[1]).toEqual({ who: 'Me', text: 'آره، من می‌ره خونه‌ی مریم\nit was really nice' });
        expect(chatSpeakers(lines)).toEqual(['Me', 'Sara']); // most messages first
        expect(parseChat('Ali: سلام\nMe: سلام عزیزم')).toHaveLength(2);
    });
    it('without consent sends only my messages, with names hidden, and saves written metrics', async () => {
        const s = await createTextSession(settings, { kind: 'chat', lines: parseChat(CHAT), me: 'Me', consent: false });
        const st = s.analysis;
        expect(st.stage).toBe('cleaned');
        expect(st.turns?.every((t) => t.speaker === 'learner')).toBe(true);
        const a = await analyseStep(s, settings);
        const sent = bodies.join('\n');
        expect(sent).toContain('text chat');
        expect(sent).not.toContain('مریم');
        expect(sent).not.toContain('خوبی؟ دیروز');
        expect(a.analysis.result?.partnerPhrases).toEqual([]);
        await saveStep(a, []);
        expect((await metricSeries('chat.errorsPer100')).length).toBe(1);
        expect((await metricSeries('speech.errorsPer100')).length).toBe(0);
        expect((await db.errors.toArray())[0]?.channel).toBe('writing');
    });
    it('a typed retelling goes straight to analysis as the learner', async () => {
        const s = await createTextSession(settings, { kind: 'retell', text: 'امروز با سارا حرف زدیم. I wanted to say I miss Iran' });
        const st = s.analysis;
        expect(st.turns).toHaveLength(1);
        expect(st.turns?.[0]?.clean).toContain('[دوست]');
        await analyseStep(s, settings);
        expect(bodies.join('\n')).toContain('retelling of a call');
    });
    it('a spoken retelling is transcribed without diarisation and never asks who is who', async () => {
        const s = await createSession(new Blob(['x'], { type: 'audio/webm' }), { consent: true, marks: [], kind: 'retell' });
        expect(s.analysis.consent).toBe(false);
        const t = await transcribeStep(s, settings);
        const st = t.analysis;
        expect(st.stage).toBe('transcribed');
        expect(st.learnerLabel).toBe('learner');
    });
});
