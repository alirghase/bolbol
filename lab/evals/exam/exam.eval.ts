import { expect, it } from 'vitest';
import { db } from '../../src/core/db';
import { createExam, markAll, saveAnswer, stateOf } from '../../src/tools/exam/logic';
import type { TaskId } from '../../src/tools/exam/tasks';
import { evalSettings, freshDb, hasArabicLetters, report, spent, type CaseResult } from '../harness';

/**
 * evals/exam: is Sara a trustworthy examiner? (docs/tools/20-monthly-test.md → Trust.)
 * Ten synthetic anchor answers, written for this eval, each with the score a careful human examiner
 * would give on the exam's five criteria. The bar: the double-marked result lands within 0.5 of the
 * anchor on at least 8 of 10, every strong answer beats its weak twin, and colloquial speech is
 * never marked down for being colloquial. Run before trusting the monthly marks, and again after any
 * prompt or model change.
 */

interface Anchor { id: string; task: TaskId; score: number; text: string; colloquialOk?: boolean; lowRegister?: boolean }

const ANCHORS: Anchor[] = [
  { id: 's1-strong', task: 's1', score: 4.5, colloquialOk: true,
    text: 'اسمم علیه و تو لندن بزرگ شدم، ولی پدر و مادرم اهل شیرازن. معمولاً صبح زود پا می~شم، یه قهوه می~خورم و بعد تا ساعت شیش کار می~کنم. بیشتر با دخترخاله~م حرف می~زنم، چون هم~سنیم و همیشه می~خندیم. تعطیلات بعدی می~خوام با خانواده~م برم استانبول، چون تا حالا اون~جا نرفتم.' },
  { id: 's1-weak', task: 's1', score: 2,
    text: 'اسم من علی. لندن. کار... من کار کامپیوتر، you know, software. دخترخاله، چون... خوب. تعطیلات، I don\'t know, شاید ایران؟' },
  { id: 's2-mid', task: 's2', score: 3,
    text: 'آشپزخونه~ی ما کوچیک است. یه یخچال داره و یه میز. من اونجا غذا درست می~کنم، مثلاً پاستا. پنجره داره. من دوست دارم بزرگتر باشه. رنگش سفیده.' },
  { id: 's3-strong', task: 's3', score: 4, colloquialOk: true,
    text: 'پارسال قرار بود با قطار برم منچستر. اول همه~چی خوب بود، ولی یهو قطار وسط راه وایساد. یه ساعت گذشت و هیچ~کس چیزی نمی~گفت. خیلی عصبانی بودم، چون جلسه~ی مهمی داشتم. بعدش اعلام کردن که خراب شده و باید پیاده شیم. برای همین با اتوبوس رفتیم. آخرش دو ساعت دیر رسیدم، ولی خوشبختانه جلسه رو عقب انداخته بودن.' },
  { id: 's3-tense-drift', task: 's3', score: 3,
    text: 'پارسال می~رم منچستر با قطار. قطار وایمیسه. من خیلی عصبانیم. یه ساعت منتظر می~مونیم. بعد با اتوبوس می~ریم. دیر رسیدم. خیلی بد بود.' },
  { id: 's4-good', task: 's4', score: 4, colloquialOk: true,
    text: 'نه، دستتون درد نکنه خاله~جون، خیلی خوردم. واقعاً تعارف نمی~کنم، دیگه جا ندارم، ولی خیلی خوشمزه بود. وای، دست~پخت خودتونه؟ پس حتماً یکی برمی~دارم. دستتون طلا!' },
  { id: 's4-no-taarof', task: 's4', score: 2,
    text: 'نه. نه، نمی~خوام. باشه، شیرینی.' },
  { id: 's5-english', task: 's5', score: 2.5,
    text: 'ببین، بانک یه password داره و یه code میاد رو گوشیت. این two-factor authentication ـه. پس اگه کسی password رو بدونه، بازم نمی~تونه. اگه گوشیتو گم کنی، پولات هست، بانک زنگ می~زنی و block می~کنن.' },
  { id: 's6-no-counter', task: 's6', score: 2.5,
    text: 'به نظر من پدربزرگ و مادربزرگا باید تاریخ خانواده رو یاد بدن. چون مهمه. بچه~ها باید بدونن از کجا اومدن. این خیلی خوبه. من موافقم.' },
  { id: 'w-wrong-register', task: 'w', score: 3, lowRegister: true,
    text: 'سلام آقای معلم، خوبی؟ ببخشید، من این هفته نمی~تونم سه~شنبه بیام کلاس چون باید برم دکتر. میشه کلاسو بندازیم پنج~شنبه؟ مرسی، فعلاً.' },
];

it('Sara marks within half a point of human anchors, ranks strong above weak, and respects spoken Persian', async () => {
  await freshDb();
  const settings = evalSettings();
  const results: CaseResult[] = [];
  const samples: string[] = [];
  const got: Record<string, number> = {};
  // Writing anchor uses the formal-email prompt (bank index 2), the rest this month's prompts.
  for (const a of ANCHORS) {
    const date = a.task === 'w' ? new Date('2027-02-09T10:00:00Z') : new Date('2026-12-20T10:00:00Z');
    let s = await createExam('practice', [a.task], date);
    s = await saveAnswer(s, a.task, a.text.replaceAll('~', '‌'), 'typed', settings);
    s = await markAll(s, settings);
    const ans = stateOf(s).answers[a.task]!;
    const f = ans.final!;
    got[a.id] = f.score;
    const notes: string[] = [];
    if (Math.abs(f.score - a.score) > 0.5) notes.push(`scored ${f.score}, anchor ${a.score}`);
    if (a.colloquialOk && f.scores.register < 4) notes.push(`register ${f.scores.register} on correct colloquial speech`);
    if (a.lowRegister && f.scores.register > 2) notes.push(`register ${f.scores.register} for a chatty message where formal was asked`);
    if (ans.marks!.some((m) => [m.topFix.right, ...m.errors.map((e) => e.right)].some(hasArabicLetters))) notes.push('Arabic ي/ك in corrections');
    results.push({ id: a.id, pass: !notes.length, notes });
    samples.push(`\`${a.id}\` ${f.score} (anchor ${a.score}, ${f.marks} marks): ${Object.values(f.scores).join('/')}`);
  }
  const pairs: [string, string][] = [['s1-strong', 's1-weak'], ['s3-strong', 's3-tense-drift'], ['s4-good', 's4-no-taarof']];
  for (const [hi, lo] of pairs) results.push({ id: `${hi} > ${lo}`, pass: got[hi]! > got[lo]!, notes: [`${got[hi]} vs ${got[lo]}`] });

  const model = (await db.apiLog.orderBy('at').last())?.model ?? '?';
  const within = ANCHORS.filter((a) => Math.abs(got[a.id]! - a.score) <= 0.5).length;
  report('exam', results, await spent('exam'), model, [`${ANCHORS.length} synthetic anchors, ${within}/10 within 0.5 (bar: 8)`, ...samples]);
  expect(within).toBeGreaterThanOrEqual(8);
  for (const [hi, lo] of pairs) expect(got[hi]!).toBeGreaterThan(got[lo]!);
}, 900_000);
