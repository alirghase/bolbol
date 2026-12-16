/**
 * The monthly test (docs/tools/20-monthly-test.md): the six speaking tasks and one writing task of the
 * placement exam (curriculum/exam.src.html), each with a fresh sibling prompt every month. Prompt 0 is
 * the December baseline, 1–6 are 9 Jan … 9 Jun 2027. Hand-written, so a test costs nothing to set and
 * the learner can't see next month's prompt in advance.
 */

export type TaskId = 's1' | 's2' | 's3' | 's4' | 's5' | 's6' | 'w';

export interface TaskDef {
  id: TaskId;
  /** The exam level this task tests. */
  level: 'A1–A2' | 'A2' | 'B1' | 'B2' | 'C1';
  name: string;
  /** Seconds to prepare and to answer (the exam's own timers). Writing: minutes allowed, as seconds. */
  prep: number;
  talk: number;
  kind: 'speak' | 'write';
}

export interface TaskPrompt {
  /** What to do, in English (as on the exam paper). */
  task: string;
  /** Persian lines Sara says (interview questions, the three offers, the relative's question, the claim). */
  lines?: string[];
  /** Writing only: the register the answer should be in. */
  register?: 'spoken' | 'formal';
}

export const TASKS: TaskDef[] = [
  { id: 's1', level: 'A1–A2', name: 'Interview', prep: 0, talk: 120, kind: 'speak' },
  { id: 's2', level: 'A2', name: 'Describe a place', prep: 30, talk: 60, kind: 'speak' },
  { id: 's3', level: 'B1', name: 'Past story', prep: 60, talk: 120, kind: 'speak' },
  { id: 's4', level: 'B1', name: 'Taarof role-play', prep: 20, talk: 90, kind: 'speak' },
  { id: 's5', level: 'B2', name: 'Explain to an older relative', prep: 60, talk: 150, kind: 'speak' },
  { id: 's6', level: 'C1', name: 'Persuade', prep: 60, talk: 120, kind: 'speak' },
  { id: 'w', level: 'B1', name: 'Writing', prep: 0, talk: 15 * 60, kind: 'write' },
];

const INTERVIEW = 'Interview. Answer each question in 2–3 sentences.';
const STORY = ' What happened, in order? How did you feel? Use past tenses and linkers (اول، بعد، یهو، آخرش).';
const TAAROF = ' Reply to each line politely, with proper taarof.';
const EXPLAIN = ' Then answer their question.';
const PERSUADE = ' Acknowledge the strongest counter-argument, answer it, and conclude.';

export const PROMPTS: Record<TaskId, TaskPrompt[]> = {
  s1: [
    { task: INTERVIEW, lines: ['اسمت چیه و کجا بزرگ شدی؟', 'تو کارت معمولاً یه روزت چه شکلیه؟', 'با کدوم یکی از فامیلا بیشتر حرف می‌زنی؟ چرا؟', 'تعطیلات بعدی می‌خوای چی‌کار کنی؟'] },
    { task: INTERVIEW, lines: ['خودتو معرفی کن. چند سالته و کجا زندگی می‌کنی؟', 'چی شد که این کارو انتخاب کردی؟', 'پدر و مادرت اهل کجای ایرانن؟', 'عصرا بعد از کار چی‌کار می‌کنی؟'] },
    { task: INTERVIEW, lines: ['از کی تو انگلیس زندگی می‌کنی؟', 'همکارات چه جور آدمایی‌ان؟', 'یه کم از خواهر برادرات یا دخترخاله پسرخاله‌هات بگو.', 'غذای مورد علاقه‌ت چیه؟'] },
    { task: INTERVIEW, lines: ['صبحا معمولاً ساعت چند بیدار می‌شی و اول چی‌کار می‌کنی؟', 'کارتو بیشتر از خونه انجام می‌دی یا از دفتر؟', 'آخرین بار کی فامیلاتو دیدی؟', 'چه ورزشی دوست داری؟'] },
    { task: INTERVIEW, lines: ['اسمت چیه و چرا داری فارسی یاد می‌گیری؟', 'تو کارت چی از همه سخت‌تره؟', 'تو خونه‌ی شما کی آشپزی می‌کنه؟', 'آخر هفته‌ی پیش چی‌کار کردی؟'] },
    { task: INTERVIEW, lines: ['کجای لندن زندگی می‌کنی و از محله‌ت خوشت میاد؟', 'اگه کارت عوض شه، دوست داری چی‌کاره بشی؟', 'تو خانواده‌تون کی از همه بامزه‌تره؟', 'تابستونا معمولاً کجا می‌ری؟'] },
    { task: INTERVIEW, lines: ['یه کم از خودت بگو: کار، خونه، خانواده.', 'با کامپیوتر چه کارایی می‌کنی؟', 'عید نوروزو چه‌جوری جشن می‌گیرین؟', 'این روزا چه فیلم یا سریالی می‌بینی؟'] },
  ],
  s2: [
    { task: "Describe your kitchen at home: what's in it, what you cook there, and what you'd change." },
    { task: "Describe the place you work: where it is, what it's like, what you like and don't like." },
    { task: 'Describe a café or restaurant you go to often: where it is, what it looks like, why you go.' },
    { task: "Describe your parents' home or a relative's home: the rooms, the feel of it, a favourite corner." },
    { task: 'Describe your street: the shops, the people, the noise, what you like and don\'t like.' },
    { task: 'Describe the town or city where you grew up: what it was like then and what it is like now.' },
    { task: "Describe your bedroom: what's in it, what you like about it, and what you'd like to change." },
  ],
  s3: [
    { task: `Tell me about a time something went wrong on a journey.${STORY}` },
    { task: `Tell me about a family wedding, party or gathering you remember.${STORY}` },
    { task: `Tell me about your first day at a job or a school.${STORY}` },
    { task: `Tell me about a time you cooked for other people.${STORY}` },
    { task: `Tell me about the best holiday you've had.${STORY}` },
    { task: `Tell me about a day you were ill or exhausted and still had to get something done.${STORY}` },
    { task: `Tell me about the day you met a close friend for the first time.${STORY}` },
  ],
  s4: [
    { task: `Role play. You're at your aunt's house and have had two cups of tea. She offers more.${TAAROF}`, lines: ['یه چایی دیگه برات بریزم؟', 'تعارف نکن دیگه، هنوز داغه!', 'پس حداقل یه شیرینی بردار، دست‌پخت خودمه.'] },
    { task: `Role play. A shopkeeper in Tehran tells you not to pay for what you're buying.${TAAROF}`, lines: ['قابلی نداره، مهمون ما باشین.', 'نه بابا، این چه حرفیه، بفرمایین ببرین.', 'خواهش می‌کنم، دفعه‌ی بعد حساب می‌کنیم.'] },
    { task: `Role play. You're leaving a family dinner and the host wants you to stay.${TAAROF}`, lines: ['کجا؟ حالا زوده، بمون یه چایی دیگه بخور.', 'دیروقته، امشب همین‌جا بمون.', 'پس حداقل بذار برسونمت.'] },
    { task: `Role play. Dinner at your friend's mum's house. You're full and she keeps serving you.${TAAROF}`, lines: ['یه کم دیگه برنج برات بکشم؟', 'تو رو خدا تعارف نکن، هیچی نخوردی!', 'پس این ته‌دیگو بخور، مخصوص تو گذاشتم.'] },
    { task: `Role play. An older relative insists on paying for your meal at a restaurant.${TAAROF}`, lines: ['صورت‌حساب با من، تو مهمون منی.', 'نه، اصلاً حرفشم نزن!', 'باشه، دفعه‌ی بعد تو حساب کن، این دفعه با من.'] },
    { task: `Role play. You reach a door at the same time as an older family friend.${TAAROF}`, lines: ['بفرمایین، شما اول.', 'نه، خواهش می‌کنم، شما بفرمایین.', 'تعارف نکنین دیگه، بفرمایین تو.'] },
    { task: `Role play. A neighbour brings you a dish of food she cooked.${TAAROF}`, lines: ['چیزی نیست، قابل شما رو نداره.', 'ظرفشم لازم نیست پس بدین.', 'بازم خواستین بگین، زیاد درست کردم.'] },
  ],
  s5: [
    { task: `Explain to an older relative who doesn't know computers how online banking keeps money safe.${EXPLAIN}`, lines: ['یعنی اگه گوشیمو گم کنم، پولام از بین میره؟'] },
    { task: `Explain to an older relative who doesn't know computers what you actually do all day at work.${EXPLAIN}`, lines: ['خب این کارا به چه درد مردم عادی می‌خوره؟'] },
    { task: `Explain to an older relative how a video call works and why it costs nothing.${EXPLAIN}`, lines: ['پس چرا گاهی صدا قطع و وصل میشه؟'] },
    { task: `Explain to an older relative how AI chat assistants answer questions.${EXPLAIN}`, lines: ['از کجا می‌دونه چی درسته چی غلط؟'] },
    { task: `Explain to an older relative why so many young people now work from home.${EXPLAIN}`, lines: ['پس رئیسشون از کجا می‌فهمه دارن کار می‌کنن یا نه؟'] },
    { task: `Explain to an older relative how the map on a phone knows where you are.${EXPLAIN}`, lines: ['یعنی همه می‌تونن بفهمن من کجام؟'] },
    { task: `Explain to an older relative what a bank does with the money people save.${EXPLAIN}`, lines: ['پس اگه همه با هم برن پولشونو بگیرن چی میشه؟'] },
  ],
  s6: [
    { task: `Persuade me that grandparents should teach children their family history.${PERSUADE}`, lines: ['پدربزرگ و مادربزرگا باید تاریخ خانواده رو به بچه‌ها یاد بدن.'] },
    { task: `Persuade me that phones should be banned at family dinners.${PERSUADE}`, lines: ['سر سفره‌ی شام نباید گوشی دست کسی باشه.'] },
    { task: `Persuade me that everyone should learn to cook before they turn 18.${PERSUADE}`, lines: ['همه باید قبل از هجده‌سالگی آشپزی یاد بگیرن.'] },
    { task: `Persuade me that a four-day working week is better.${PERSUADE}`, lines: ['کار کردن چهار روز در هفته بهتره.'] },
    { task: `Persuade me that it's better to live near your family than to move to a big city for your career.${PERSUADE}`, lines: ['بهتره آدم نزدیک خانواده‌ش زندگی کنه تا اینکه به خاطر کار بره یه شهر بزرگ.'] },
    { task: `Persuade me that AI will create more jobs than it destroys.${PERSUADE}`, lines: ['هوش مصنوعی بیشتر از اونکه کار از بین ببره، کار درست می‌کنه.'] },
    { task: `Persuade me that every child should learn a musical instrument.${PERSUADE}`, lines: ['هر بچه‌ای باید یه ساز یاد بگیره.'] },
  ],
  w: [
    { task: 'Write a message (60–80 words) to your cousin in Tehran: you are visiting in the spring; ask what to bring and suggest two things to do together.', register: 'spoken' },
    { task: "Write a message (60–80 words) to a friend: apologise for missing their party, explain why, and suggest another day to meet.", register: 'spoken' },
    { task: 'Write a short email (80–100 words) to your Persian teacher asking to move a lesson to another day, with a reason.', register: 'formal' },
    { task: 'Write a paragraph (100–120 words): is it better to learn a language with an app or with a teacher? Give reasons.', register: 'formal' },
    { task: 'Write a formal letter (120–150 words) to a hotel in Shiraz asking about rooms, prices and breakfast for Nowruz.', register: 'formal' },
    { task: 'Write a formal email (150–180 words) to an online shop complaining about a late, damaged delivery and asking for a refund.', register: 'formal' },
    { task: 'Write a formal letter (about 200 words) to an Iranian cultural centre offering to volunteer: who you are, what you can do, when you are free.', register: 'formal' },
  ],
};

/** Which prompt a test on this date uses: 0 for Dec 2026 (the baseline), 1 for Jan 2027 … 6 for Jun 2027. */
export function promptIndex(date: Date): number {
  const months = (date.getUTCFullYear() - 2026) * 12 + date.getUTCMonth() - 11;
  if (months < 0) return 0;
  return months <= 6 ? months : months % 7;
}

export function promptFor(id: TaskId, date: Date): TaskPrompt {
  return PROMPTS[id][promptIndex(date)]!;
}

export function taskDef(id: TaskId): TaskDef {
  return TASKS.find((t) => t.id === id)!;
}
