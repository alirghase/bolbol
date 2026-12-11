import { describe, expect, it } from 'vitest';
import { bestTarget, bubbleText, buildContext, buildMessages, capLevel, chatSeconds, computeMetrics, englishWords, isStop, median, missedWords, parseTargets, prepareMine, repeatScore, speakable, spokenText, summaryRange, takeSentences, SUMMARY_KEEP, SUMMARY_MAX, } from './logic';
import { DEFAULT_SETTINGS } from '../../core/db';
import { MODE_RULES, SARA_SYSTEM } from './prompts';
const ZW = '‌';
const SAY = `آهان، می‌خوای بگی خسته‌ای.\nبگو: امروز خیلی خسته‌ام | emrooz kheyli khasteam | I'm really tired today`;
describe('repeat lines («بگو:»)', () => {
    it('parses Persian, Finglish and English', () => {
        expect(parseTargets(SAY)).toEqual([{ fa: `امروز خیلی خسته${ZW}ام`, tr: 'emrooz kheyli khasteam', en: "I'm really tired today" }]);
    });
    it('takes two options and tolerates a missing part or a dash', () => {
        const t = parseTargets('فارسی بگو!\n- بگو: می‌خوام برم | mikham beram\nبگو: باید برم');
        expect(t.map((x) => x.fa)).toEqual([`می${ZW}خوام برم`, 'باید برم']);
        expect(t[1].en).toBeUndefined();
    });
    it("doesn't mistake «بگو» inside a sentence for a repeat line", () => {
        expect(parseTargets('خب بگو ببینم چی شد؟')).toEqual([]);
    });
    it('speaks only the Persian of a repeat line and hides it from the bubble', () => {
        expect(spokenText(SAY)).toBe(`آهان، می‌خوای بگی خسته‌ای.\nامروز خیلی خسته‌ام`);
        expect(bubbleText(SAY)).toBe('آهان، می‌خوای بگی خسته‌ای.');
    });
    it('holds back an unfinished repeat line while streaming, so English is never read aloud', () => {
        expect(speakable('آهان.\nبگو: امروز خیلی', false)).toBe('آهان.\n');
        expect(speakable('آهان.\nبگو: امروز | emrooz | today', true)).toBe('آهان.\nامروز');
        expect(speakable('سلام! خوبی', false)).toBe('سلام! خوبی');
    });
});
describe('repeat scoring', () => {
    const target = `امروز خیلی خسته${ZW}ام`;
    it('scores a good repeat high, ignoring ZWNJ and Arabic letters', () => {
        expect(repeatScore(target, 'امروز خیلی خستهام')).toBe(1);
        expect(repeatScore('یک کتاب', 'يک کتاب')).toBe(1);
    });
    it('scores a partial repeat and lists what was missed', () => {
        expect(repeatScore(target, 'امروز خسته‌ام')).toBeCloseTo(2 / 3);
        expect(missedWords(target, 'امروز خسته‌ام')).toEqual(['خیلی']);
    });
    it('picks the closest of two options, and ignores replies that are not a repeat', () => {
        const ts = [{ fa: 'می‌خوام برم' }, { fa: 'باید برم خونه' }];
        expect(bestTarget(ts, 'باید برم خونه')).toEqual({ target: 'باید برم خونه', score: 1 });
        expect(bestTarget(ts, 'سلام')).toBeUndefined();
        expect(bestTarget(undefined, 'سلام')).toBeUndefined();
    });
});
describe('sentence-by-sentence TTS', () => {
    it('releases whole sentences as they stream and keeps the rest', () => {
        const a = takeSentences('سلام عزیزم! امروز چطور بود؟ من');
        expect(a.sentences).toEqual(['سلام عزیزم! امروز چطور بود؟']);
        expect(a.rest).toBe('من');
    });
    it('splits long sentences on Persian and Latin punctuation', () => {
        const a = takeSentences('امروز رفتم بازار و نون خریدم. بعدش رفتم خونه‌ی مامانم؟ ');
        expect(a.sentences).toEqual(['امروز رفتم بازار و نون خریدم.', 'بعدش رفتم خونه‌ی مامانم؟']);
    });
    it('joins very short pieces to the next sentence so the voice flows', () => {
        const a = takeSentences('آره! منم همینطور فکر می‌کنم. ');
        expect(a.sentences).toEqual(['آره! منم همینطور فکر می‌کنم.']);
    });
    it('flushes the unfinished rest at the end', () => {
        expect(takeSentences('خب بعدش', true)).toEqual({ sentences: ['خب بعدش'], rest: '' });
    });
    it('gives the same sentences whether text arrives at once or in pieces', () => {
        const full = 'سلام عزیزم! امروز چطور بود؟ من رفتم پارک و خیلی خوش گذشت.';
        let consumed = 0;
        const got = [];
        for (let i = 1; i <= full.length; i += 3) {
            const r = takeSentences(full.slice(0, i).slice(consumed));
            consumed = full.slice(0, i).length - r.rest.length;
            got.push(...r.sentences);
        }
        got.push(...takeSentences(full.slice(consumed), true).sentences);
        expect(got).toEqual(takeSentences(full, true).sentences);
    });
});
describe('English and stopping', () => {
    it('finds Latin-script words (English-blocked trigger)', () => {
        expect(englishWords('من رفتم shopping با dad')).toEqual(['shopping', 'dad']);
        expect(englishWords('من رفتم بازار')).toEqual([]);
    });
    it('ends the chat on «تموم» or "let\'s stop"', () => {
        for (const t of ['تموم', 'تموم!', "let's stop", 'Stop', 'بسه'])
            expect(isStop(t), t).toBe(true);
        expect(isStop('کارم تموم شد')).toBe(false);
    });
});
const turn = (who, text, at = 0, extra = {}) => ({ who, text, at, ...extra });
describe('requests', () => {
    it('builds alternating messages from the opening, sending the redacted learner text', () => {
        const st = { summarisedUpTo: 0, turns: [
                turn('app', '(app: start)'), turn('sara', 'سلام!'), turn('me', 'سلام سارا', 0, { sent: 'سلام [P1]' }),
                turn('app', '(app: stuck)'), turn('sara', 'بگو: خوبم'),
            ] };
        expect(buildMessages(st)).toEqual([
            { role: 'user', content: '(app: start)' }, { role: 'assistant', content: 'سلام!' },
            { role: 'user', content: 'سلام [P1]\n(app: stuck)' }, { role: 'assistant', content: 'بگو: خوبم' },
        ]);
    });
    it('skips turns waiting for the network and starts on a user turn after a summary', () => {
        const st = { summarisedUpTo: 1, turns: [turn('me', 'a'), turn('sara', 'b'), turn('me', 'c', 0, { pending: true })] };
        const m = buildMessages(st);
        expect(m[0].role).toBe('user');
        expect(m.map((x) => x.content)).toEqual(['(app: carry on the chat from the note.)', 'b']);
    });
    it('folds old turns into a note only when the chat is long, keeping the newest turns', () => {
        const many = Array.from({ length: SUMMARY_MAX + 4 }, (_, i) => turn(i % 2 ? 'sara' : 'me', String(i)));
        expect(summaryRange({ turns: many.slice(0, SUMMARY_MAX), summarisedUpTo: 0 })).toBeUndefined();
        const r = summaryRange({ turns: many, summarisedUpTo: 0 });
        expect(r[0]).toBe(0);
        expect(many.length - r[1]).toBeLessThanOrEqual(SUMMARY_KEEP);
        expect(many[r[1]].who).toBe('me');
    });
    it('puts mode, scenario, phrases, focus and the note in the context block', () => {
        const c = buildContext({ mode: 'roleplay', scenarioId: 'bakery', summary: 'We talked about bread.' }, ['دمت گرم'], ['verb.ending']);
        expect(c).toContain(MODE_RULES.roleplay);
        expect(c).toContain('<scenario>You are the baker');
        expect(c).toContain('<phrases_of_the_day>دمت گرم</phrases_of_the_day>');
        expect(c).toContain('verb.ending');
        expect(c).toContain('<so_far>We talked about bread.</so_far>');
    });
    it('keeps dates and IDs out of the cached persona', () => {
        expect(SARA_SYSTEM).not.toMatch(/\d{4}-\d{2}|session|ulid/i);
    });
    it('redacts names before sending and keeps the mapping', () => {
        const r = prepareMine('دیروز با مریم رفتم', { ...DEFAULT_SETTINGS, redactNames: ['مریم'] }, []);
        expect(r.sent).toBe('دیروز با [P1] رفتم');
        expect(r.redactions).toEqual([{ placeholder: '[P1]', original: 'مریم' }]);
    });
});
describe('cap and metrics', () => {
    it('warns at 80% and stops at the cap', () => {
        expect(capLevel(5, 20)).toBe('ok');
        expect(capLevel(16, 20)).toBe('warn');
        expect(capLevel(20, 20)).toBe('stop');
        expect(capLevel(0, 0)).toBe('stop');
    });
    it('counts chat time without long gaps', () => {
        expect(chatSeconds({ turns: [turn('me', 'a', 0), turn('sara', 'b', 10_000), turn('me', 'c', 10_000 + 3_600_000)] })).toBe(190);
    });
    it('computes minutes, English per minute, self-correction and median latency', () => {
        const st = {
            mode: 'chat', summarisedUpTo: 0, redactions: [], costUsd: 0, phase: 'review',
            turns: [
                turn('me', 'سلام', 0), turn('sara', 'سلام!', 30_000, { firstAudioMs: 2000, firstTextMs: 900 }),
                turn('me', 'من رفتم shopping', 60_000), turn('sara', 'دوباره؟', 90_000, { firstAudioMs: 3000, firstTextMs: 1100 }),
                turn('me', 'من رفتم خرید', 120_000), turn('sara', 'آفرین', 120_000, { firstAudioMs: 4000 }),
            ],
            result: {
                praise: '', cards: [], englishFallbacks: [],
                errors: [
                    { type: 'lexical.english-fallback', wrong: 'shopping', right: 'خرید', context: '', explanation: '', severity: 2, selfCorrected: true, prompted: true },
                    { type: 'verb.ending', wrong: 'x', right: 'y', context: '', explanation: '', severity: 2, selfCorrected: false, prompted: true },
                    { type: 'verb.ending', wrong: 'x', right: 'y', context: '', explanation: '', severity: 1, selfCorrected: false, prompted: false },
                ],
            },
        };
        const m = computeMetrics(st);
        expect(m.minutes).toBe(2);
        expect(m.englishPerMin).toBe(0.5);
        expect(m.selfCorrectRate).toBe(0.5);
        expect(m.latencyP50).toBe(3000);
        expect(m.textP50).toBe(1000);
        expect(median([])).toBeUndefined();
    });
});
