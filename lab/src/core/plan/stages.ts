/**
 * The six stages of the tutor plan (17 Dec 2026) to the 9 Jun 2027 re-sit. The official stage test
 * is the tutor's sealed paper in the project chat (speaking, listening, quiz, writing). The prompts
 * here are a practice run, marked by Sara as examiner (tools/exam). The plan moves on by date: a
 * missed test doesn't hold you back, its weak parts go into the weekly checks (tutor plan, Tests).
 */

export type StageTask = 's1' | 's2' | 's3' | 's4' | 's5' | 's6' | 'w';
export interface StagePrompt { task: string; lines?: string[]; register?: 'spoken' | 'formal' }

export interface Stage {
  n: 1 | 2 | 3 | 4 | 5 | 6;
  name: string;
  fa: string;
  topics: string[];
  /** The planned test day (London date). */
  testDate: string;
  /** The tasks of the stage test and their prompts, in order. */
  prompts: Partial<Record<StageTask, StagePrompt>>;
}

/** Pass bar: speaking average at least this, and no task below FLOOR (tutor plan, Tests). */
export const PASS_SPEAKING = 3.5;
export const FLOOR = 3;

const INTERVIEW = 'Interview. Answer each question in 2–3 sentences.';
const STORY = ' What happened, in order? How did you feel? Use past tenses and linkers (اول، بعد، یهو، آخرش).';

export const STAGES: Stage[] = [
  {
    n: 1, name: 'Me', fa: 'خودم', testDate: '2027-01-16',
    topics: ['Introduce yourself', 'My day', 'Hobbies and the gym', 'Home and numbers', 'Feelings'],
    prompts: {
      s1: { task: INTERVIEW, lines: ['یه کم خودتو معرفی کن: اسمت، کارت، کجا زندگی می‌کنی.', 'یه روز معمولیت چه شکلیه؟ از صبح تا شب بگو.', 'تو وقت آزادت چی‌کار می‌کنی؟', 'خونه‌تون چند تا اتاق داره و کدومشو بیشتر دوست داری؟', 'این هفته کی خوشحال بودی و کی خسته؟ چرا؟'] },
      s3: { task: `Tell me about last weekend: what you did, who you saw, and how you felt.${STORY}` },
      w: { task: 'Write a message (60–80 words) to a cousin you have never met: introduce yourself, your work, your week and what you like doing.', register: 'spoken' },
    },
  },
  {
    n: 2, name: 'Family and visits', fa: 'خانواده و مهمونی', testDate: '2027-02-09',
    topics: ['My family', 'Visiting and taarof', 'Food and cooking'],
    prompts: {
      s1: { task: INTERVIEW, lines: ['خانواده‌تون چند نفرن؟ یه کم ازشون بگو.', 'با کدوم یکی از فامیلا بیشتر صمیمی هستی؟ چرا؟', 'آخرین مهمونی خانوادگی کی بود و چی شد؟', 'غذای مورد علاقه‌ت چیه و کی درستش می‌کنه؟'] },
      s4: { task: 'Role play. You are visiting your aunt for the first time in years. Reply to each line politely, with proper taarof.', lines: ['وای، چقدر بزرگ شدی! بیا تو، خوش اومدی.', 'بشین، یه چایی برات بیارم. تعارف نکن!', 'شام بمون دیگه، قورمه‌سبزی درست کردم.'] },
      w: { task: 'Write a message (60–80 words) to your aunt: thank her for dinner, say what you liked most, and invite her to visit you.', register: 'spoken' },
    },
  },
  {
    n: 3, name: 'Past and places', fa: 'گذشته و سفر', testDate: '2027-03-09',
    topics: ['Childhood', 'Travel', 'Iran and "if I went…"', 'Traditions'],
    prompts: {
      s3: { task: `Tell me about a memory from your childhood: a place, a person, or a day you still remember.${STORY}` },
      s1: { task: INTERVIEW, lines: ['بهترین سفری که رفتی کجا بود؟', 'اگه یه ماه بری ایران، کجاها رو می‌خوای ببینی؟', 'تو خانواده‌تون یلدا یا نوروزو چه‌جوری جشن می‌گیرین؟', 'بچه که بودی چه بازی‌هایی می‌کردی؟'] },
      w: { task: 'Write a paragraph (100–120 words): a trip you would like to take in Iran, where you would go, and why.', register: 'spoken' },
    },
  },
  {
    n: 4, name: 'Work and ideas', fa: 'کار و فکر', testDate: '2027-04-09',
    topics: ['Work', 'Nowruz', 'Technology and AI', 'Education and languages', 'Formal writing'],
    prompts: {
      s1: { task: INTERVIEW, lines: ['دقیقاً تو کارت چی‌کار می‌کنی؟', 'چی شد که این کارو انتخاب کردی؟', 'به نظرت یاد گرفتن یه زبان جدید با بزرگ شدن سخت‌تر می‌شه؟', 'امسال نوروز چی‌کار کردی؟'] },
      s5: { task: 'Explain to an older relative who doesn\'t know computers what an AI assistant is and what you use it for. Then answer their question.', lines: ['یعنی این ماشین خودش فکر می‌کنه؟ از کجا این‌همه چیز می‌دونه؟'] },
      w: { task: 'Write a formal email (100–120 words) to a Persian language school asking about evening classes: levels, times and price.', register: 'formal' },
    },
  },
  {
    n: 5, name: 'Society', fa: 'جامعه', testDate: '2027-05-09',
    topics: ['News', 'Government', 'Politics, migration and the diaspora', 'Religion'],
    prompts: {
      s1: { task: INTERVIEW, lines: ['اخبارو از کجا دنبال می‌کنی؟', 'به نظرت زندگی ایرانی‌های خارج از کشور با پدر و مادراشون چه فرقی داره؟', 'چرا این‌همه جوون از کشورشون مهاجرت می‌کنن؟', 'دین تو خانواده‌ی شما چه نقشی داره؟'] },
      s6: { task: 'Persuade me that children of immigrants should learn their parents\' language. Acknowledge the strongest counter-argument, answer it, and conclude.', lines: ['بچه‌های مهاجرا لازم نیست زبان پدر و مادرشونو یاد بگیرن.'] },
      w: { task: 'Write a formal paragraph (150 words): the good and the bad of growing up between two cultures.', register: 'formal' },
    },
  },
  {
    n: 6, name: 'Big questions', fa: 'سؤال‌های بزرگ', testDate: '2027-06-09',
    topics: ['Philosophy', 'Ethics', 'Poetry'],
    prompts: {
      s6: { task: 'Persuade me that it is sometimes right to break a rule. Acknowledge the strongest counter-argument, answer it, and conclude.', lines: ['قانون قانونه، هیچ‌وقت نباید زیر پاش گذاشت.'] },
      s5: { task: 'Explain to an older relative why you think AI will or won\'t change what it means to be human. Then answer their question.', lines: ['پس دیگه آدم به چه دردی می‌خوره؟'] },
      w: { task: 'Write a formal piece (about 200 words): what makes a good life? Use one line of Hafez or Rumi you like and say what it means to you.', register: 'formal' },
    },
  },
];

export function stageByN(n: number): Stage | undefined {
  return STAGES.find((s) => s.n === n);
}

/** The stage the calendar is in: the first whose test day is today or later (after the re-sit, the last). */
export function stageForDate(date: string): Stage {
  return STAGES.find((s) => s.testDate >= date) ?? STAGES[STAGES.length - 1]!;
}

/**
 * The stage you're on: the calendar's stage, or the one after the highest passed if you're ahead.
 * Without a date, only passes count.
 */
export function currentStage(passed: number[], date?: string): Stage {
  const top = Math.max(0, ...passed);
  const byPass = Math.min(top + 1, STAGES.length);
  return stageByN(Math.max(byPass, date ? stageForDate(date).n : 1))!;
}

/** Pass if the speaking average reaches the bar and no task is below the floor. */
export function stagePassed(speaking: number | undefined, scores: number[]): boolean {
  return speaking !== undefined && speaking >= PASS_SPEAKING && scores.length > 0 && scores.every((x) => x >= FLOOR);
}

/** Whole days from one London date to another. */
export function daysUntil(from: string, to: string): number {
  return Math.round((Date.parse(`${to}T12:00:00Z`) - Date.parse(`${from}T12:00:00Z`)) / 864e5);
}
