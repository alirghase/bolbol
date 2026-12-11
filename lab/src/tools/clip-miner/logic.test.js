import { beforeEach, describe, expect, it, vi } from 'vitest';
import { db, DEFAULT_SETTINGS } from '../../core/db';
import { key } from '../../core/fa';
import { applyExtract, buildCards, clipInput, createClip, pickTranscriber, timedWords, unknownForms } from './logic';
// happy-dom can't read audio metadata.
vi.mock('../../core/speech/duration', () => ({ audioDuration: async () => 1800 }));
const fake = (id, words) => ({
    id, label: id, caps: { words, diarise: false, maxMb: 25 }, transcribe: async () => ({ provider: id, model: 'm', text: '', segments: [] }),
});
describe('pickTranscriber', () => {
    const s = { ...DEFAULT_SETTINGS, transcriber: 'openai' };
    it('prefers one with word times over the chosen one without', () => {
        expect(pickTranscriber(s, [fake('openai', false), fake('azure', true)]).id).toBe('azure');
    });
    it('keeps the chosen one when it has word times', () => {
        expect(pickTranscriber({ ...s, transcriber: 'bridge' }, [fake('azure', true), fake('bridge', true)]).id).toBe('bridge');
    });
    it('falls back to what there is', () => {
        expect(pickTranscriber(s, [fake('openai', false)]).id).toBe('openai');
        expect(pickTranscriber(s, [])).toBeUndefined();
    });
});
describe('timedWords', () => {
    it('uses word times when the provider gives them, normalised', () => {
        const t = { provider: 'azure', model: 'm', text: '', segments: [{ text: '', words: [{ w: 'كتاب', start: 1, end: 1.4 }] }] };
        expect(timedWords(t, 90)).toEqual({ words: [{ w: 'کتاب', start: 1, end: 1.4 }], approx: false });
    });
    it('spreads text over the window when there are none', () => {
        const t = { provider: 'openai', model: 'm', text: 'سلام خوبی', segments: [{ text: 'سلام خوبی' }] };
        const r = timedWords(t, 10);
        expect(r.approx).toBe(true);
        expect(r.words.map((w) => w.w)).toEqual(['سلام', 'خوبی']);
        expect(r.words.at(-1).end).toBeLessThanOrEqual(10);
    });
});
describe('Claude input and merge', () => {
    it('numbers segments and lists words to gloss', () => {
        expect(clipInput([{ raw: 'سلام' }, { raw: 'چطوری' }], ['پاساژ'])).toBe('<segments>\n0. سلام\n1. چطوری\n</segments>\n<gloss_words>پاساژ</gloss_words>');
    });
    it('only asks to gloss words the learner may not know', () => {
        const forms = unknownForms('من می‌رم پاساژ، پاساژ قشنگه', new Set(['قشنگ'].map(key)));
        expect(forms).toEqual(['پاساژ']);
    });
    it('keeps local times, takes Claude lines by number, restores names, keeps raw text for a missing line', () => {
        const segs = [{ start: 0, end: 6, raw: 'میخوام برم پیش [دوست]' }, { start: 6, end: 13, raw: 'باشه' }];
        const r = applyExtract(segs, {
            segments: [{ i: 0, fa: 'می‌خوام برم پیش [دوست]', en: 'I want to go to [دوست]' }],
            glosses: [{ form: 'پيش', gloss: 'to (someone)', tr: 'pish' }, { form: 'پیش', gloss: 'dup', tr: '' }],
            reduced: [{ form: 'برم', full: 'بروم' }],
        }, (x) => x.replace('[دوست]', 'سارا'));
        expect(r.segments).toEqual([
            { start: 0, end: 6, raw: 'میخوام برم پیش سارا', fa: 'می‌خوام برم پیش سارا', en: 'I want to go to سارا' },
            { start: 6, end: 13, raw: 'باشه', fa: 'باشه', en: '' },
        ]);
        expect(r.glosses).toEqual([{ form: 'پیش', key: key('پیش'), gloss: 'to (someone)', tr: 'pish' }]);
        expect(r.reduced).toEqual([{ form: 'برم', full: 'بروم' }]);
    });
});
describe('cards from starred segments (acceptance 5)', () => {
    it('make a sentence card that plays exactly its slice of the window', () => {
        const st = {
            stage: 'drill', title: 'Channel B 12', url: 'https://example.com/ep12', series: 'Channel B',
            original: { path: 'clips/a.mp3', mime: 'audio/mpeg', bytes: 1 }, window: { start: 120, length: 90, path: 'clips/a-w120.wav', seconds: 90 },
            segments: [
                { start: 0.4, end: 7.2, raw: '', fa: 'رفتیم پاساژ', en: 'We went to the mall' },
                { start: 7.2, end: 15, raw: '', fa: 'خیلی شلوغ بود', en: 'It was very busy' },
            ],
            glosses: [{ form: 'پاساژ', key: key('پاساژ'), gloss: 'shopping arcade', tr: 'pāsāzh' }], reduced: [],
            results: [{ i: 0, mode: 'typed', s: 0, d: 1, ins: 0, n: 2, misses: [], starred: true }, { i: 1, mode: 'quick', quick: 'got', s: 0, d: 0, ins: 0, n: 0, misses: [], starred: false }],
            cardIds: [], costUsd: 0,
        };
        const cards = buildCards(st, 's1', 1000);
        expect(cards).toHaveLength(1);
        expect(cards[0].clip).toEqual({ src: 'opfs', path: 'clips/a-w120.wav', start: 0.4, end: 7.2 });
        expect(cards[0].source).toMatchObject({ tool: 'clip-miner', url: 'https://example.com/ep12' });
        expect(cards[0].note).toBe('پاساژ = shopping arcade');
        expect(cards[0].words).toEqual([key('پاساژ')]);
        expect(cards[0].tags).toContain('series:Channel B');
    });
});
describe('createClip', () => {
    beforeEach(async () => { await db.delete(); await db.open(); });
    it('keeps the file on this device and links content and session', async () => {
        const s = await createClip({ file: new File([new Uint8Array(10)], 'voice note.opus', { type: 'audio/ogg' }), series: 'Sara notes' });
        const st = s.analysis;
        expect(st.stage).toBe('window');
        expect(st.title).toBe('voice note');
        expect(st.original.durationSec).toBe(1800);
        expect((await db.content.get(s.id)).series).toBe('Sara notes');
        expect(st.original.path).toBe(`idb:${s.id}`); // no OPFS in tests: IndexedDB fallback
        expect(await db.audio.get(s.id)).toBeTruthy();
    });
});
