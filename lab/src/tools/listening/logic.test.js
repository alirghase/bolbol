import { beforeEach, describe, expect, it } from 'vitest';
import { db, metricSeries } from '../../core/db';
import { key, wordCount } from '../../core/fa';
import { VOICES } from '../../core/speech/tts';
import { answer, buildCards, dialogueCoverage, dialogueInput, layout, packPick, renderChars, tidy, voiceOf, } from './logic';
/** A synthetic Tehrani dialogue, written for these tests. */
const LINES = [
    [0, 'سلام علی، چطوری؟ دیشب اون فیلمه رو دیدی بالاخره؟'],
    [1, 'آره دیدم. راستش یه کم حوصله‌م سر رفت، خیلی طولانی بود.'],
    [0, 'جدی؟ من که عاشقش شدم! بازیگرش فوق‌العاده بود.'],
    [1, 'بازیگرش خوب بود، قبول دارم. ولی داستانش یه جوری بود، آخرش رو نفهمیدم.'],
    [0, 'خب آخرش یعنی اینکه برگشت پیش خانواده‌ش دیگه. خیلی قشنگ بود.'],
    [1, 'آهان، پس اینطوریه. من فکر کردم رفت خارج.'],
    [0, 'نه بابا! تو حتماً اون موقع خواب بودی.'],
    [1, 'شاید! راستی، این هفته بریم سینما؟ یه فیلم کمدی اومده.'],
    [0, 'آره بریم، فقط پنجشنبه نه، چون خونه‌ی مامانم مهمونیه.'],
    [1, 'باشه، جمعه عصر خوبه؟ بعدش هم یه چیزی بخوریم.'],
    [0, 'عالیه. من بلیط‌ها رو می‌گیرم، تو شام مهمون من نیستی‌ها!'],
    [1, 'نه دیگه، این دفعه نوبت منه. تعارف نکن.'],
];
const turns = (n) => Array.from({ length: n }, (_, i) => ({ s: LINES[i % LINES.length][0], fa: LINES[i % LINES.length][1], en: '' }));
describe('rendering budget (acceptance 2)', () => {
    it('a 2-minute dialogue (~280 words) uses under 3,000 Azure characters', () => {
        const t = turns(30);
        const words = t.reduce((n, x) => n + wordCount(x.fa), 0);
        expect(words).toBeGreaterThanOrEqual(270); // 2 minutes at ~2.3 words per second
        expect(renderChars(t)).toBeLessThan(3000);
        expect(renderChars(t)).toBeGreaterThan(1200); // sanity: it's the real text
    });
    it('alternates the two voices by speaker (acceptance 1)', () => {
        expect(turns(4).map((t) => voiceOf(t.s))).toEqual([VOICES.female, VOICES.male, VOICES.female, VOICES.male]);
    });
});
describe('layout (acceptance 3)', () => {
    it('puts 300 ms between turns and keeps each turn exactly its own length', () => {
        const spans = layout([2.5, 1.2, 3.0]);
        expect(spans).toEqual([{ start: 0, end: 2.5 }, { start: 2.8, end: 4 }, { start: 4.3, end: 7.3 }]);
    });
});
describe('tidy', () => {
    const out = {
        title: 'Film night', speakers: ['سارا', 'علی', 'extra'],
        turns: [...LINES.slice(0, 4).map(([s, fa]) => ({ s, fa, en: 'x' })), { s: 7, fa: 'باشه', en: 'ok' }, { s: 0, fa: '  ', en: '' }],
        questions: [
            { q: 'علی فیلم رو دوست داشت؟', options: ['آره', 'نه زیاد', 'ندیده', 'چهارمی'], answer: 1 },
            { q: 'کی می‌رن سینما؟', options: ['جمعه', 'پنجشنبه', 'شنبه'], answer: 0 },
            { q: 'بد', options: ['یه'], answer: 0 },
            { q: 'چرا پنجشنبه نه؟', options: ['کار داره', 'مهمونی', 'خسته‌ست'], answer: 1 },
        ],
        targets: [{ word: 'حوصله', gloss: 'patience', tr: 'hosele' }, { word: 'حوصله', gloss: 'dup', tr: '' }],
    };
    it('keeps two speakers, 3 questions of 3 options, and drops empty lines and duplicate targets', () => {
        const d = tidy(out);
        expect(d.speakers).toEqual(['سارا', 'علی']);
        expect(d.turns).toHaveLength(5);
        expect(d.turns[4].s).toBe(0);
        expect(d.questions).toHaveLength(3);
        expect(d.questions.every((q) => q.options.length === 3)).toBe(true);
        expect(d.questions[2].q).toBe('چرا پنجشنبه نه؟');
        expect(d.targets).toEqual([{ word: 'حوصله', key: key('حوصله'), gloss: 'patience', tr: 'hosele' }]);
    });
    it('refuses a dialogue that is too short', () => {
        expect(() => tidy({ ...out, turns: out.turns.slice(0, 2) })).toThrow(/too short/);
    });
});
describe('coverage (acceptance 1)', () => {
    it('counts the targets as known and lists what is still hard', () => {
        const t = [{ s: 0, fa: 'من حوصله ندارم، بریم پاساژ', en: '' }];
        const known = new Set(['من', 'نداشتن', 'ندارم', 'بریم', 'رفتن'].map(key));
        const c = dialogueCoverage(t, [{ word: 'حوصله', key: key('حوصله'), gloss: '', tr: '' }], known);
        expect(c.hard).toEqual(['پاساژ']);
        expect(c.share).toBeCloseTo(4 / 5);
    });
});
describe('dialogueInput', () => {
    it('asks for the learning words and to choose the rest of the budget', () => {
        expect(dialogueInput({ theme: 'film', seconds: 120, budget: 5, targets: [{ form: 'حوصله', gloss: 'patience' }] }))
            .toBe("<theme>film</theme>\n<seconds>120</seconds>\n<targets>Use these words I'm learning: حوصله (patience). Choose 4 new words for me.</targets>");
    });
});
describe('passive pack', () => {
    it('adds dialogues until about the minutes asked for', () => {
        const rows = Array.from({ length: 15 }, (_, i) => ({ id: String(i), seconds: 120 }));
        expect(packPick(rows, 20)).toHaveLength(10);
        expect(packPick(rows.slice(0, 3), 20)).toHaveLength(3);
    });
});
const state = (extra = {}) => ({
    stage: 'listen', title: 'Film', theme: 'film', seconds: 60, rate: 1, speakers: ['سارا', 'علی'],
    turns: [{ s: 0, fa: 'من حوصله ندارم', en: "I can't be bothered", start: 0, end: 1.8 }, { s: 1, fa: 'چرا؟', en: 'Why?', start: 2.1, end: 2.7 }],
    questions: [{ q: 'الف', options: ['۱', '۲', '۳'], answer: 0 }, { q: 'ب', options: ['۱', '۲', '۳'], answer: 2 }, { q: 'ج', options: ['۱', '۲', '۳'], answer: 1 }],
    targets: [{ word: 'حوصله', key: key('حوصله'), gloss: 'patience', tr: 'hosele' }], coverage: 0.97, hard: [], revised: false,
    audioPath: 'clips/dlg-1.wav', answers: [-1, -1, -1], results: [], cardIds: [], costUsd: 0, ...extra,
});
describe('cards from starred turns', () => {
    it('play exactly the turn in the dialogue audio and note the target words', () => {
        const cards = buildCards(state({ results: [{ i: 0, mode: 'quick', quick: 'partly', s: 0, d: 0, ins: 0, n: 0, misses: [], starred: true }] }), 's', 5);
        expect(cards).toHaveLength(1);
        expect(cards[0].clip).toEqual({ src: 'opfs', path: 'clips/dlg-1.wav', start: 0, end: 1.8 });
        expect(cards[0].note).toBe('حوصله = patience');
        expect(cards[0].source.tool).toBe('listening');
    });
});
describe('gist questions', () => {
    beforeEach(async () => { await db.delete(); await db.open(); });
    it('score the first answer to each and record listen.comprehension', async () => {
        let s = { id: 'd1', tool: 'listening', startedAt: 0, status: 'analysed', analysis: state(), updatedAt: 0 };
        await db.sessions.put(s);
        await db.content.put({ id: 'd1', kind: 'dialogue', title: 'Film', register: 'spoken', status: 'new' });
        s = await answer(s, 0, 0);
        s = await answer(s, 0, 1); // a second try doesn't count
        s = await answer(s, 1, 0);
        s = await answer(s, 2, 1);
        expect(s.analysis.answers).toEqual([0, 0, 1]);
        expect(s.analysis.comprehension).toBe(67);
        expect((await metricSeries('listen.comprehension')).map((m) => m.value)).toEqual([67]);
        expect((await db.habits.toArray())[0].done[6]).toBeTruthy();
    });
});
