/**
 * Monologue topics (docs/tools/05-fluency-mirror.md). Kept in code rather than public/data:
 * small, typed, and loaded only with the tool. Written for this app.
 */
export interface Topic { en: string; fa: string }

/** Phase 1 and 2: daily life and stories you can tell without preparing. */
export const DAILY: Topic[] = [
  { en: 'What you did yesterday, from morning to night', fa: 'دیروز از صبح تا شب چی‌کار کردی؟' },
  { en: 'Your plans for this weekend', fa: 'برای آخر هفته چه برنامه‌ای داری؟' },
  { en: 'Your favourite food and how it is made', fa: 'غذای مورد علاقه‌ت چیه و چطوری درستش می‌کنن؟' },
  { en: 'Your home: describe it room by room', fa: 'خونه‌ت رو اتاق به اتاق توصیف کن.' },
  { en: 'A typical day at work', fa: 'یه روز معمولی سر کار چطوریه؟' },
  { en: 'Your best friend and how you met', fa: 'بهترین دوستت کیه و چطوری با هم آشنا شدین؟' },
  { en: 'The last film or series you watched', fa: 'آخرین فیلم یا سریالی که دیدی چی بود؟' },
  { en: 'A trip you remember well', fa: 'یه سفری که خوب یادته رو تعریف کن.' },
  { en: 'Your family: who is who', fa: 'خانواده‌ت رو معرفی کن.' },
  { en: 'What you like and dislike about London', fa: 'از لندن چی خوشت میاد و چی خوشت نمیاد؟' },
  { en: 'How you learned to cook (or why you don\'t)', fa: 'آشپزی رو چطوری یاد گرفتی؟ یا چرا آشپزی نمی‌کنی؟' },
  { en: 'Your morning routine', fa: 'صبح‌ها از وقتی بیدار می‌شی چی‌کار می‌کنی؟' },
  { en: 'A time something went wrong and how you fixed it', fa: 'یه بار که یه چیزی خراب شد و درستش کردی رو تعریف کن.' },
  { en: 'Shopping: where you go and what you buy', fa: 'معمولاً کجا خرید می‌کنی و چی می‌خری؟' },
  { en: 'The weather this week and how it changes your plans', fa: 'هوای این هفته چطوره و رو برنامه‌هات چه تأثیری داره؟' },
  { en: 'A childhood memory', fa: 'یه خاطره از بچگیت تعریف کن.' },
  { en: 'Why you are learning Persian', fa: 'چرا داری فارسی یاد می‌گیری؟' },
  { en: 'Your favourite place to relax', fa: 'کجا بیشتر از همه حالت خوب می‌شه؟' },
  { en: 'A Persian celebration: Nowruz, Yalda or another', fa: 'یه جشن ایرانی مثل نوروز یا یلدا رو توصیف کن.' },
  { en: 'Sport and exercise in your life', fa: 'ورزش تو زندگیت چه جایی داره؟' },
  { en: 'Your phone: which apps you use and why', fa: 'با گوشیت بیشتر چی‌کار می‌کنی؟' },
  { en: 'A good meal you had recently', fa: 'اخیراً یه غذای خوب کجا خوردی؟' },
  { en: 'What you would do with a free week', fa: 'اگه یه هفته وقت آزاد داشتی چی‌کار می‌کردی؟' },
  { en: 'Something new you learned this month', fa: 'این ماه چه چیز تازه‌ای یاد گرفتی؟' },
];

/** The monthly self-test's fixed list of 20 (the plan): a 3-minute monologue on one, drawn by date. */
export const SELF_TEST: Topic[] = [
  { en: 'Introduce yourself and your life in the UK', fa: 'خودت و زندگیت تو انگلیس رو معرفی کن.' },
  { en: 'Your work and what you like about it', fa: 'از کارت بگو و اینکه چیش رو دوست داری.' },
  { en: 'Your family and where they live', fa: 'از خانواده‌ت بگو و اینکه کجا زندگی می‌کنن.' },
  { en: 'Your last holiday', fa: 'آخرین تعطیلاتت رو تعریف کن.' },
  { en: 'A typical weekend', fa: 'یه آخر هفته‌ی معمولی چطوری می‌گذره؟' },
  { en: 'Persian food you love', fa: 'از غذاهای ایرانی که دوست داری بگو.' },
  { en: 'A person who influenced you', fa: 'از کسی بگو که روت تأثیر گذاشته.' },
  { en: 'Your plans for next year', fa: 'برای سال بعد چه برنامه‌هایی داری؟' },
  { en: 'Technology in your life', fa: 'تکنولوژی تو زندگیت چه نقشی داره؟' },
  { en: 'A difficult decision you made', fa: 'از یه تصمیم سخت که گرفتی بگو.' },
  { en: 'Your neighbourhood', fa: 'محله‌ت رو توصیف کن.' },
  { en: 'A book, film or song that matters to you', fa: 'یه کتاب، فیلم یا آهنگ که برات مهمه رو معرفی کن.' },
  { en: 'Growing up between two cultures', fa: 'بزرگ شدن بین دو تا فرهنگ چطوری بود؟' },
  { en: 'Your health and daily habits', fa: 'از سلامتی و عادت‌های روزانه‌ت بگو.' },
  { en: 'A memorable celebration', fa: 'یه جشن به‌یادموندنی رو تعریف کن.' },
  { en: 'What makes a good friend', fa: 'به نظرت یه دوست خوب چه ویژگی‌هایی داره؟' },
  { en: 'Learning languages: what works for you', fa: 'یاد گرفتن زبان: چی برای تو جواب می‌ده؟' },
  { en: 'Your dream trip to Iran', fa: 'سفر رؤیاییت به ایران چه شکلیه؟' },
  { en: 'Life in a big city versus a small town', fa: 'زندگی تو شهر بزرگ بهتره یا شهر کوچیک؟' },
  { en: 'Something you are proud of', fa: 'از یه چیزی که بهش افتخار می‌کنی بگو.' },
];

/** A number from a string (same string → same number), for deterministic draws. */
function hash(s: string): number {
  let h = 2166136261;
  for (const c of s) h = Math.imul(h ^ c.charCodeAt(0), 16777619);
  return h >>> 0;
}

/** Draw a topic for a seed (a date, plus a counter for "another one"), never the one to avoid. */
export function drawTopic(list: Topic[], seed: string, avoid?: string): Topic {
  const pool = list.filter((t) => t.en !== avoid);
  return pool[hash(seed) % pool.length]!;
}
