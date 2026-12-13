import { afterAll, beforeAll, expect, it, vi } from 'vitest';
import { db, type SessionRow } from '../../src/core/db';
import { countConnectors, registerScore } from '../../src/core/fa';
import { analyseStep, createMirror, createRetell, saveRound, saveStep, topicFor, transcribeStep, type MirrorState } from '../../src/tools/mirror/logic';
import { evalSettings, freshDb, hasArabicLetters, report, serveStatic, spent, type CaseResult } from '../harness';

/**
 * evals/mirror (story): the Daily Three story ladder's feedback (STORY_SYSTEM, docs/tools/05-fluency-mirror.md
 * → Story ladder) on synthetic ladders written for this eval. A case passes when the rewrite is spoken Tehrani
 * (no formal verb forms, no English, no Arabic letters), is told as a story with linking words and roughly the
 * learner's length, there are 2–3 fixes, the planted problem is named, and colloquial forms are left alone.
 */

const DATE = '2026-12-16T09:00:00Z';

interface Fixture { id: string; steps: [string, string, string, string]; fix?: RegExp; errorType?: RegExp; mustNotFlag?: string[] }

const FIXTURES: Fixture[] = [
  {
    // Everything chained with «و», no ending: the fixes should be about joining sentences.
    id: 'run-on-and', fix: /link|connect|join|chain|«و»|\bو\b|sentence|run|ending|end/i,
    steps: [
      'دیروز رفتم پارک.',
      'رفتم پارک و دوستمو دیدم و بارون اومد.',
      'رفتم پارک و دوستمو دیدم و حرف زدیم و بارون اومد و چتر نداشتیم و رفتیم کافه.',
      'دیروز رفتم پارک و دوستمو دیدم و خیلی وقت بود ندیده بودمش و حرف زدیم درباره‌ی کار و بارون اومد و چتر نداشتیم و خیس شدیم و رفتیم کافه و قهوه خوردیم و اون گفت باید بره و',
    ],
  },
  {
    // A past story that drifts into the present tense.
    id: 'tense-drift', errorType: /^verb\.tense/, fix: /tense|past/i,
    steps: [
      'پارسال رفتم ایران.',
      'پارسال رفتم ایران. فرودگاه خیلی شلوغه. خاله‌م منتظره.',
      'پارسال رفتم ایران. وقتی رسیدم فرودگاه خیلی شلوغه. خاله‌م منتظر منه. بعد می‌ریم خونه. مامان‌بزرگم گریه می‌کنه. خیلی خوشحال بودم.',
      'پارسال تابستون رفتم ایران. وقتی رسیدم فرودگاه خیلی شلوغه و گرمه. خاله‌م بیرون منتظر منه و گل داره. بعد با ماشین می‌ریم خونه‌ی مامان‌بزرگم. اون منو می‌بینه و گریه می‌کنه. شب همه میان و شام می‌خوریم. خیلی خوشحال بودم.',
    ],
  },
  {
    // English when stuck, and the story stops without an ending.
    id: 'english-no-ending', fix: /english|persian|ending|end|finish|آخرش/i,
    steps: [
      'یه بار گم شدم.',
      'یه بار تو منچستر گم شدم. گوشیم battery نداشت. یه نفر کمکم کرد.',
      'یه بار تو منچستر گم شدم. شب بود و گوشیم battery نداشت. من نمی‌دونستم کجام. یه آقایی اومد. I asked him for directions. اون خیلی مهربون بود.',
      'یه بار تو منچستر گم شدم. شب بود و گوشیم battery نداشت، so I couldn\'t use the map. من نمی‌دونستم کجام و یه کم ترسیدم. یه آقایی اومد و من گفتم ببخشید، I\'m lost. اون گفت',
    ],
  },
  {
    // A good colloquial story: the colloquial forms are right and must not be "fixed".
    id: 'clean-colloquial', mustNotFlag: ['می‌خواستم', 'نمی‌دونستم', 'اینو', 'بهش'],
    steps: [
      'دیروز برای مامانم کیک درست کردم.',
      'دیروز می‌خواستم برای مامانم کیک درست کنم. ولی شکر نداشتیم. آخرش با عسل درستش کردم.',
      'دیروز تولد مامانم بود. می‌خواستم براش کیک درست کنم، ولی شکر نداشتیم. نمی‌دونستم چی‌کار کنم. بعدش یادم اومد عسل داریم. با عسل درستش کردم. آخرش خیلی خوشمزه شد.',
      'دیروز تولد مامانم بود و می‌خواستم براش یه کیک درست کنم. اول همه‌چی رو آماده کردم، ولی یهو دیدم شکر نداریم. نمی‌دونستم چی‌کار کنم چون مغازه‌ها بسته بودن. بعدش یادم اومد که عسل داریم. اینو به جای شکر ریختم. آخرش کیک خیلی خوشمزه شد و مامانم گفت بهترین کیکیه که خورده. منم بهش گفتم نوش جان.',
    ],
  },
];

/** The retell of run-on-and: shorter sentences, linking words, an ending. */
const RETELL = 'دیروز رفتم پارک و دوستمو دیدم. خیلی وقت بود ندیده بودمش. اول درباره‌ی کار حرف زدیم. بعدش یهو بارون اومد، ولی چتر نداشتیم. برای همین رفتیم کافه و قهوه خوردیم. آخرش اون گفت باید بره و من رفتم خونه.';

const blob = () => new Blob([new Uint8Array(100)], { type: 'audio/webm' });
const words = (t: string) => t.split(/\s+/).filter(Boolean).length;

beforeAll(async () => {
  serveStatic();
  vi.useFakeTimers({ toFake: ['Date'], now: new Date(DATE) });
  await freshDb();
});
afterAll(() => { vi.useRealTimers(); });

/** Checks shared by every telling. */
function check(st: MirrorState, last: string, notes: string[]) {
  const r = st.result!;
  const fixes = r.fixes;
  if (fixes.length < 2 || fixes.length > 3) notes.push(`${fixes.length} fixes, want 2–3`);
  const links = countConnectors(r.rewrite).total;
  if (links < 3) notes.push(`rewrite has ${links} linking words, want 3+`);
  const formal = registerScore(r.rewrite).formal;
  if (formal > 1) notes.push(`rewrite has ${formal} formal forms`);
  if (/[A-Za-z]{3,}/.test(r.rewrite)) notes.push('English left in the rewrite');
  const ratio = words(r.rewrite) / Math.max(1, words(last));
  if (ratio < 0.6 || ratio > 2.2) notes.push(`rewrite is ${ratio.toFixed(1)}× the learner's length`);
  if ([r.rewrite, ...r.errors.map((e) => e.right), ...r.cards.map((c) => c.fa)].some(hasArabicLetters)) notes.push('Arabic ي/ك in output');
}

const sample = (id: string, st: MirrorState) => [
  `\`${id}\` rewrite: ${st.result!.rewrite}`,
  `\`${id}\` fixes: ${st.result!.fixes.map((f) => f.what).join(' | ')}`,
];

it('the story ladder gets a spoken Tehrani story back, 2–3 fixes that name the real problem, and a fair retell comparison', async () => {
  const settings = evalSettings();
  const results: CaseResult[] = [];
  const samples: string[] = [];
  let runOn: SessionRow | undefined;
  for (const f of FIXTURES) {
    let s = await createMirror('story', topicFor('story', '2026-12-16'));
    for (const [i, t] of f.steps.entries()) s = await saveRound(s, i, blob(), [8, 30, 70, 150][i]!, t);
    s = await transcribeStep(s, settings);
    s = await analyseStep(s, settings);
    const st = s.analysis as MirrorState;
    const notes: string[] = [];
    if (!st.result) { results.push({ id: f.id, pass: false, notes: [st.error ?? 'no result'] }); continue; }
    check(st, f.steps[3], notes);
    const said = st.result.fixes.map((x) => `${x.what} ${x.why}`).join(' ');
    if (f.fix && !f.fix.test(said)) notes.push(`fixes miss the planted problem: ${st.result.fixes.map((x) => x.what).join(' | ')}`);
    if (f.errorType && !st.result.errors.some((e) => f.errorType!.test(e.type))) notes.push(`no ${f.errorType.source} error (got ${st.result.errors.map((e) => e.type).join(', ') || 'none'})`);
    for (const ok of f.mustNotFlag ?? []) {
      const hit = st.result.errors.find((e) => e.wrong.includes(ok) && e.severity >= 2);
      if (hit) notes.push(`flagged colloquial «${ok}» as ${hit.type}`);
    }
    results.push({ id: f.id, pass: !notes.length, notes });
    samples.push(...sample(f.id, st));
    if (f.id === 'run-on-and') runOn = s;
  }

  // The retell: compared with the first telling, praise names something concrete that got better.
  if (runOn) {
    const done = await saveStep(runOn, []);
    let r = await createRetell(done);
    r = await saveRound(r, 0, blob(), 60, RETELL);
    r = await transcribeStep(r, settings);
    r = await analyseStep(r, settings);
    const st = r.analysis as MirrorState;
    const notes: string[] = [];
    if (!st.result) notes.push(st.error ?? 'no result');
    else {
      check(st, RETELL, notes);
      if (!/better|more|added|link|connect|short|clear|ending|end|improv|بعدش|ولی|آخرش|برای همین/i.test(st.result.praise)) notes.push(`praise names no improvement: ${st.result.praise}`);
      samples.push(`\`retell\` praise: ${st.result.praise}`, ...sample('retell', st));
    }
    results.push({ id: 'retell', pass: !notes.length, notes });
  }

  const model = (await db.apiLog.orderBy('at').last())?.model ?? '?';
  vi.useRealTimers();
  const rate = report('mirror', results, await spent('mirror'), model, [`${FIXTURES.length} synthetic story ladders + 1 retell (STORY_SYSTEM)`, ...samples]);
  expect(rate).toBeGreaterThanOrEqual(0.8);
});
