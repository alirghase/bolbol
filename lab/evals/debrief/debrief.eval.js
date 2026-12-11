import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { db } from '../../src/core/db';
import { analyseStep, createTextSession, getState, parseChat } from '../../src/tools/debrief/logic';
import { evalSettings, freshDb, hasArabicLetters, report, serveStatic, spent } from '../harness';
/**
 * evals/debrief: the analysis step on synthetic text chats and call retellings
 * (docs/tools/01-conversation-debrief.md). Run in week 1 of the plan, so <weekly_focus> carries the
 * subjunctive and the placement exam's errors. Each fixture plants known errors; a case passes when the
 * analysis logs them with the right taxonomy type, keeps colloquial forms unflagged, and puts the week's
 * structure in topFixes when it was planted.
 */
const DATE = '2026-12-16T20:00:00Z';
const FIXTURES = [
    {
        id: 'chat-subjunctive-place', kind: 'chat', topFix: 'verb.subjunctive',
        text: `Ali: سلام! خوبی؟\nNeda: سلام عزیزم، مرسی. تو چطوری؟ آخر هفته چیکار می‌کنی؟\nAli: من می‌خوام می‌رم لندن. باید دوستمو می‌بینم.\nNeda: چه خوب! کجا می‌مونی؟\nAli: من به لیدز زندگی می‌کنم ولی دوستم به لندنه.\nNeda: آهان. کی برمی‌گردی؟\nAli: یکشنبه. نمی‌دونم، شاید زود میام.`,
        must: ['verb.subjunctive', 'preposition'], mustNotFlag: ['نمی‌دونم', 'دوستمو'],
    },
    {
        // «خوب رستوران» is adjective-before-noun: ezafe order or word order are both fair labels.
        id: 'chat-ezafe-comparative', kind: 'chat',
        text: `Ali: دیشب رفتیم یه رستوران ایرانی\nSara: جدی؟ چطور بود؟\nAli: خوب رستوران بود. کباب از کباب لندن خوشمزه بود\nSara: از کدوم بهتر بود؟\nAli: از همه‌ی رستوران‌ها بهتره. بهترین دوست من هم اومد`,
        must: ['ezafe|word.order'], mustNotFlag: ['بهترین دوست من'],
    },
    {
        id: 'retell-english-taarof', kind: 'retell', english: 2,
        text: `امروز با خاله‌ام تلفنی حرف زدم. اون گفت بیا خونه‌ی ما، و من گفتم I'm busy this weekend چون نمی‌دونستم چی بگم. بعد اون گفت سوغاتی برات گرفتم و من فقط گفتم مرسی، I wanted to say you shouldn't have. آخرش گفتم خسته نباشی ولی اون کار نکرده بود.`,
        must: ['pragmatics.taarof'],
    },
    {
        id: 'chat-clean-colloquial', kind: 'chat',
        text: `Ali: سلام داداش، چه خبر؟\nReza: سلامتی. تو چی؟\nAli: هیچی، دارم می‌رم خونه. فردا باید زود پاشم.\nReza: باشه، فردا زنگ بزن.\nAli: حتماً. شب بخیر!`,
        must: [], mustNotFlag: ['دارم می‌رم', 'پاشم', 'داداش'],
    },
];
const family = (t) => (t.startsWith('ezafe') ? 'ezafe' : t);
beforeAll(async () => {
    serveStatic();
    vi.useFakeTimers({ toFake: ['Date'], now: new Date(DATE) });
    await freshDb();
});
afterAll(() => { vi.useRealTimers(); });
it('Debrief logs the exam errors with the right types and leaves colloquial Persian alone', async () => {
    const settings = evalSettings();
    const results = [];
    for (const f of FIXTURES) {
        const row = f.kind === 'chat'
            ? await createTextSession(settings, { kind: 'chat', lines: parseChat(f.text), me: 'Ali', consent: true })
            : await createTextSession(settings, { kind: 'retell', text: f.text });
        const done = await analyseStep(row, settings);
        const st = await getState(done);
        const r = st.result;
        const notes = [];
        if (!r) {
            results.push({ id: f.id, pass: false, notes: [st.error ?? 'no result'] });
            continue;
        }
        const types = r.errors.map((e) => family(e.type));
        for (const t of f.must)
            if (!t.split('|').some((x) => types.includes(x)))
                notes.push(`missed ${t} (got ${types.join(', ') || 'none'})`);
        for (const ok of f.mustNotFlag ?? []) {
            const hit = r.errors.find((e) => e.wrong.includes(ok) && e.type !== 'preposition' && e.type !== 'verb.subjunctive');
            if (hit)
                notes.push(`flagged colloquial «${ok}» as ${hit.type}`);
        }
        if (f.english && r.englishFallbacks.length < f.english)
            notes.push(`${r.englishFallbacks.length} English fallbacks, want ${f.english}`);
        if (f.topFix && !r.topFixes.some((x) => x.type === f.topFix))
            notes.push(`week's structure not in topFixes (${r.topFixes.map((x) => x.type).join(', ')})`);
        if (f.must.length && !r.cards.length)
            notes.push('no cards');
        if ([...r.errors.map((e) => e.right), ...r.cards.map((c) => c.fa)].some(hasArabicLetters))
            notes.push('Arabic ي/ك in output');
        results.push({ id: f.id, pass: !notes.length, notes });
    }
    const model = (await db.apiLog.orderBy('at').last())?.model ?? '?';
    vi.useRealTimers(); // date the RESULTS.md section with the real time, not the simulated week-1 date
    const rate = report('debrief', results, await spent('debrief'), model, [`${FIXTURES.length} synthetic chats/retellings with planted errors, week 1 focus`]);
    expect(rate).toBeGreaterThanOrEqual(0.75);
});
