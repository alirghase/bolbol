/**
 * The learner's personal plan from the placement exam (11 Dec 2026) to the re-sit on 9 Jun 2027:
 * 26 weeks, Monday to Sunday. Each week fixes one structure the exam showed was weak, with a tutor
 * drill, seven friend-chat topics (one a day), a listening and a writing task, and a Bolbol tool.
 * Resources are linked, never copied. Written by hand from the exam results; no network calls.
 */

export type Skill = 'Speaking' | 'Listening' | 'Reading' | 'Writing';

export interface SkillResult { skill: Skill; now: string; target: string; note: string }

/** Placement exam, marked 11 Dec 2026. Speaking is from the live re-test in chat (the in-app recording failed). */
export const PLACEMENT = {
  date: '2026-12-11',
  examUrl: 'https://claude.ai/artifact/8SbNzx22juBhH3uYzanu8b',
  results: [
    { skill: 'Speaking', now: 'A2', target: 'B2', note: 'Live re-test: A1–A2 tasks pass; B1 opinion partial, taarof and B2–C1 not yet.' },
    { skill: 'Listening', now: 'B1', target: 'B2+', note: 'All 20 multiple-choice right; B2 and C1 details missed (4/6 each).' },
    { skill: 'Reading', now: 'B1', target: 'B1+', note: 'Formal grammar and paraphrase are the gap (B2 5/12).' },
    { skill: 'Writing', now: 'A2 (not secure)', target: 'B1', note: 'Word order, calques from English, half-spaces and spelling.' },
  ] satisfies SkillResult[],
};

export interface Drill { what: string; spoken: string; formal: string; tr: string }
export interface Link { label: string; href: string }

export interface PlanWeek {
  n: number;
  /** Monday, YYYY-MM-DD (London). */
  start: string;
  phase: 1 | 2 | 3 | 4;
  title: string;
  drill: Drill;
  /** Seven friend-chat topics, Monday first. Use the week's structure at least three times. */
  topics: string[];
  listen: string;
  write: string;
  /** Bolbol tool slug for the week's main practice. */
  tool: string;
  resource?: Link;
  /** A self-test or event this week. */
  event?: string;
}

export const PHASES = [
  { n: 1, name: 'Fix the big three', weeks: '1–4', aim: 'Subjunctive, ezafe order and conditionals right in speech; Persian keyboard with half-spaces.' },
  { n: 2, name: 'Speak in paragraphs', weeks: '5–12', aim: 'Tell past stories with linkers; B1 messages that pass; listening detail at full speed.' },
  { n: 3, name: 'Opinions and formal Persian', weeks: '13–20', aim: 'Argue a point; read BBC Persian; write a formal letter; switch spoken ↔ formal.' },
  { n: 4, name: 'Exam conditions', weeks: '21–26', aim: '30-minute conversations, a 3-minute family story, a phone call, the full re-sit.' },
] as const;

export interface Block { mins: number; what: string; how: string; /** Counts as speaking output. */ speak?: boolean }

/**
 * The missions plan (adopted 11 Dec 2026 after the tutor tournament, D-40;
 * doc https://claude.ai/artifact/V3C6YX57PXJnRgrdRL3RPo). Blocks run in order of value: stop anywhere
 * and the most valuable part is done. 2 hours = all blocks; 1 hour = the first three (LIGHT); 30 minutes =
 * Daily Three plus a shorter mission; 10 minutes = the Daily Three alone. Block names start with the kind
 * dayFor() matches (Daily Three, Mission, Memorise, Listen, Talk, Write).
 */
export const INTENSIVE: Block[] = [
  { mins: 8, what: 'Daily Three', how: 'Story ladder: one story in 1 sentence, then 3, then 6, then told freely for 3 minutes along 4 parts with linking words. Read how a Tehrani would tell it and your 2–3 fixes, then tell it again. Your score: words a minute, errors a minute, linking words.', speak: true },
  { mins: 29, what: 'Mission', how: 'Sara role-play: rehearse this week\'s mission (help allowed, 12 min), say each of Sara\'s fixes 3 times (5 min), then the hard run: a sibling scene with a surprise, no English (12 min).', speak: true },
  { mins: 23, what: 'Memorise', how: 'Verb Coach on your #1 error (8 min), then the Phrase deck: due cards plus 10 new core phrases, out loud (15 min).' },
  { mins: 20, what: 'Listen', how: 'This week\'s dialogue: no text first, answer the detail questions, then shadow 4 lines.' },
  { mins: 30, what: 'Talk', how: 'Persian only; stuck? ask "yani chi?". After a friend call, a 3-minute spoken retell in Debrief. No friend: rerun an old mission with Sara (10 min), then free chat with Sara.', speak: true },
  { mins: 10, what: 'Write', how: 'Daftar: the mission as a WhatsApp message (a formal email from April).' },
];

/** Weekly and monthly fixtures. */
export const WEEKLY: { what: string; how: string; link?: Link }[] = [
  { what: 'Sunday, 45 min', how: 'A Daily Three on a topic you haven\'t seen, one Majid episode at normal speed with no subtitles plus a 2-minute spoken retell, and next week\'s mission card.' },
  { what: 'The 9th of each month, 60 min', how: 'Daily Three on an unseen topic, an unseen "boss" mission, one B2 listening with detail questions, a Daftar task, and Then vs Now: your 12 Dec recording next to today\'s. Fail one: a 7-day repair week and a retest on the 16th.' },
  { what: 'Friend days', how: 'Once a week she can play the hard run from a role card (a Live star). Calls are never recorded; retell them in Debrief. Nothing waits for a human.' },
];

/** The 1-hour day: the first three blocks of the 2-hour day. */
export const LIGHT: Block[] = INTENSIVE.slice(0, 3);

/** Ramp (missions plan): minutes a day by plan week, moving up only after 5 of 7 days on target. */
export const RAMP = [
  { fromWeek: 1, mins: 60 },
  { fromWeek: 2, mins: 90 },
  { fromWeek: 3, mins: 120, note: '120 on 5 days, 60 on 2' },
] as const;

export const RAMP_RULES = [
  'Move up only after 5 of 7 days on target.',
  'Missed a day: the next day is 30 minutes. Never make up lost time.',
  'Missed two in a row: drop one level for the rest of the week.',
  'Christmas Eve to Boxing Day: 30-minute days.',
  'Month 1 is graded on the habit: 20 of 27 days logged and 120 minutes reached once by 9 Jan.',
] as const;

/** This week's mission: rehearse the first scene, then the hard run is a sibling scene with a surprise. */
export interface Mission { rehearse: string; hard: string; sara: [string, string] }

/** Missions for the weeks before build 3 adds the Family Map; Sara scenario ids in `sara`. */
export const MISSIONS: Record<number, Mission> = {
  1: { rehearse: 'Call your aunt', hard: 'Call Grandma', sara: ['aunt', 'grandma'] },
  2: { rehearse: 'A family gathering', hard: 'Describe your Yalda table to an older relative', sara: ['relatives', 'eid'] },
  3: { rehearse: 'Order at a restaurant for three', hard: 'Haggle in the bazaar', sara: ['restaurant', 'bazaar'] },
  4: { rehearse: 'Taarof at a mehmooni', hard: 'A Nowruz visit to an older relative', sara: ['mehmooni', 'eid'] },
};

export const total = (b: Block[]): number => b.reduce((a, x) => a + x.mins, 0);
export const speakShare = (b: Block[]): number => b.filter((x) => x.speak).reduce((a, x) => a + x.mins, 0) / total(b);

const R = {
  majid: { label: "Majid's Persian Learning", href: 'https://www.youtube.com/results?search_query=persian+learning+majid' },
  chai: { label: 'Chai and Conversation', href: 'https://podcasts.apple.com/gb/podcast/id409050115' },
  podgap: { label: 'Learn Persian with Podgap', href: 'https://podcasts.apple.com/gb/podcast/id1463336328' },
  podpersian: { label: 'Pod Persian', href: 'https://podcasts.apple.com/gb/podcast/id1498974559' },
  plateau: { label: 'Farsi Plateau (A2–B2 monologues)', href: 'https://www.iheart.com/podcast/269-farsi-plateau-271385850/' },
  bbc: { label: 'BBC Persian', href: 'https://www.bbc.com/persian' },
  ganjoor: { label: 'Ganjoor (poems with audio)', href: 'https://ganjoor.net' },
  vajehyab: { label: 'Vajehyab dictionary', href: 'https://vajehyab.com' },
  easy: { label: 'Easy Persian street interviews', href: 'https://www.youtube.com/results?search_query=easy+persian+street+interview' },
} satisfies Record<string, Link>;

export const WEEKS: PlanWeek[] = [
  { n: 1, start: '2026-12-14', phase: 1, title: 'Subjunctive after می‌خوام، می‌تونم، باید',
    drill: { what: 'After want / can / must, the next verb is subjunctive (ب-), never می-.', spoken: 'می‌خوام برم خونه. باید بهش زنگ بزنم.', formal: 'می‌خواهم به خانه بروم. باید به او زنگ بزنم.', tr: 'mikham beram khoone. bayad behesh zang bezanam.' },
    topics: ['What you want to do this weekend', 'Something you can\'t do yet but want to', 'Chores you have to do this week', 'Where you\'d like to travel', 'What you have to buy for Yalda', 'A skill you want to learn', 'Plans for next week'],
    listen: 'Graded Listening: one A2 dialogue a day; note every ب- verb you hear.', write: 'Five sentences: three things you want to do, two you have to do.',
    tool: 'verb-ladder', resource: R.majid },
  { n: 2, start: '2026-12-21', phase: 1, title: 'Ezafe order: noun first, then describer, then owner',
    drill: { what: 'Noun + ـِ + adjective + ـِ + owner. «بهترین دوستم» is fine; «دوستِ خوبم» not «خوب دوستم».', spoken: 'دوستِ صمیمیِ من. ماهیِ سالمونِ کبابی.', formal: 'دوستِ صمیمیِ من. ماهیِ سالمونِ کبابی.', tr: 'doost-e samimi-ye man. mahi-ye salmoon-e kababi.' },
    topics: ['Yalda night: who, what food, what you did (21 Dec)', 'Describe your best friend', 'Your favourite Persian dish, in detail', 'Your flat: rooms and things in them', 'Your family members and their jobs', 'Taarof at Yalda: offer, refuse, دستتون درد نکنه', 'Your city: places you like'],
    listen: 'Chai and Conversation: one episode; write down five ezafe phrases you hear.', write: 'Describe your room in 6 sentences using ezafe chains.',
    tool: 'daftar', resource: R.chai, event: 'Yalda night, Mon 21 Dec: read a Hafez fortune (فال حافظ) with family, and use the taarof set phrases: بفرمایید، دستتون درد نکنه، قابلی نداره، خسته نباشین (to someone who has worked).' },
  { n: 3, start: '2026-12-28', phase: 1, title: 'Conditionals: real and unreal',
    drill: { what: 'Real: اگه + subjunctive, present. Unreal: اگه + past continuous, past continuous.', spoken: 'اگه وقت داشته باشم، میام. اگه می‌دونستم، بهت می‌گفتم.', formal: 'اگر وقت داشته باشم، می‌آیم. اگر می‌دانستم، به تو می‌گفتم.', tr: 'age vaght dashte basham, miyam. age midoonestam, behet migoftam.' },
    topics: ['If you won the lottery', 'If you lived in Tehran', 'New Year plans: if the weather is good…', 'If you had learned Persian as a child', 'If you could meet any Iranian, past or present', 'If you didn\'t work in tech', 'Resolutions for 2027'],
    listen: 'Pod Persian: an episode on conditional sentences.', write: 'Six "if" sentences: three real, three unreal.',
    tool: 'sara', resource: R.podpersian },
  { n: 4, start: '2027-01-04', phase: 1, title: 'Review week: where you live (تو) vs where you go (به), numbers',
    drill: { what: 'Where you are takes تو (not به): تو لیدز زندگی می‌کنم. Where you go needs no به in speech: می‌رم لیدز. Singular noun after numbers.', spoken: 'تو لیدز زندگی می‌کنم. فردا می‌رم لندن. دو تا شهر دیدم.', formal: 'در لیدز زندگی می‌کنم. فردا به لندن می‌روم. دو شهر دیدم.', tr: 'too leeds zendegi mikonam. farda miram london. do ta shahr didam.' },
    topics: ['Where everyone in your family lives (تو…)', 'Prices of things in London', 'What you did before and after work today', 'How many cousins, aunts, uncles you have', 'A recipe with quantities', 'Mini-test prep: your intro in 2 minutes', 'How the first month went'],
    listen: 'Re-listen to weeks 1–3 dialogues at full speed, no text.', write: 'A 60-word reply to a friend making plans (exam Task 1 again).',
    tool: 'phrases', resource: R.easy, event: 'Mini-test 1, Sat 9 Jan.' },
  { n: 5, start: '2027-01-11', phase: 2, title: 'Telling a story: simple past vs past continuous',
    drill: { what: 'داشتم + past continuous for "was doing" when something happened.', spoken: 'داشتم می‌رفتم خونه که بارون گرفت.', formal: 'داشتم به خانه می‌رفتم که باران گرفت.', tr: 'dashtam miraftam khoone ke baroon gereft.' },
    topics: ['Your last weekend, step by step', 'A time you got lost', 'How you met your friend', 'Your first day at your job', 'A funny thing that happened at work', 'A childhood memory', 'The last film you watched: the plot'],
    listen: 'Farsi Plateau: one monologue; retell it in 3 sentences.', write: 'Retell the exam\'s Task 2 story (the girl) correctly in 80 words.',
    tool: 'mirror', resource: R.plateau },
  { n: 6, start: '2027-01-18', phase: 2, title: 'Past perfect with وقتی',
    drill: { what: 'Past perfect (رفته بود) for what had already happened.', spoken: 'وقتی رسیدم ایستگاه، قطار رفته بود.', formal: 'وقتی به ایستگاه رسیدم، قطار رفته بود.', tr: 'vaghti residam istgah, ghatar rafte bood.' },
    topics: ['A time you arrived too late', 'Something you had never done before age 20', 'Your parents\' move to the UK', 'A trip that went wrong', 'What had changed when you visited a place again', 'A surprise party', 'News you heard this week'],
    listen: 'Podgap: one episode, then Clip Miner on a 1-minute section.', write: 'Six sentences with وقتی + past perfect.',
    tool: 'clip-miner', resource: R.podgap },
  { n: 7, start: '2027-01-25', phase: 2, title: 'رو and pronoun suffixes: دیدمش، بهش گفتم',
    drill: { what: 'Definite objects take رو; "him/her/it" is a suffix on the verb or preposition.', spoken: 'فیلمو دیدی؟ آره، دیروز دیدمش. بهش گفتم.', formal: 'فیلم را دیدی؟ بله، دیروز آن را دیدم. به او گفتم.', tr: 'filmo didi? are, diruz didamesh. behesh goftam.' },
    topics: ['Gifts you gave and got recently', 'Who you called this week and what you told them', 'Things you lost and found', 'A book you read: did you like it?', 'Recommending a series to your friend', 'What you cooked and who ate it', 'Messages you sent today'],
    listen: 'Easy Persian: one street interview; catch every رو.', write: 'A chat message recommending a film, 60 words.',
    tool: 'use-it', resource: R.easy },
  { n: 8, start: '2027-02-01', phase: 2, title: 'Experiences and "probably": تا حالا… رفتی؟ / رسیده باشه',
    drill: { what: 'Present perfect for ever/never; perfect subjunctive for "must have / probably has".', spoken: 'تا حالا ایران رفتی؟ فکر کنم تا الان رسیده باشه.', formal: 'تاکنون به ایران رفته‌ای؟ احتمالاً تا کنون رسیده است.', tr: 'ta hala iran rafti? fekr konam ta alan reside bashe.' },
    topics: ['Have you ever been to Iran? Where would you go?', 'Foods you\'ve never tried', 'The most beautiful place you\'ve been', 'Things you\'ve done for the first time this year', 'Guessing what your friend did today', 'Famous Iranians you\'ve heard of', 'Your Persian so far: what\'s changed'],
    listen: 'Graded Listening: one B1 story a day, no text first.', write: 'Eight sentences: four "have you ever", four "I think he has probably…".',
    tool: 'listening', resource: R.chai },
  { n: 9, start: '2027-02-08', phase: 2, title: 'Compound verbs: کردن vs شدن',
    drill: { what: 'کردن = you do it to something; شدن = it happens. بیدار شدم (I woke) vs بیدارش کردم (I woke him).', spoken: 'ساعت هفت بیدار شدم و بچه رو بیدار کردم.', formal: 'ساعت هفت بیدار شدم و بچه را بیدار کردم.', tr: 'saat-e haft bidar shodam o bachche ro bidar kardam.' },
    topics: ['Your morning: from waking up to work', 'Something that broke and how you fixed it', 'When you got angry or tired this week', 'Things that changed in your life', 'Getting ready for an event', 'A time you got sick', 'Mini-test reflections'],
    listen: 'Majid: one lesson at 1x speed, no subtitles.', write: 'Your morning routine with five شدن/کردن pairs.',
    tool: 'verb-ladder', resource: R.majid, event: 'Mini-test 2, Tue 9 Feb.' },
  { n: 10, start: '2027-02-15', phase: 2, title: 'Linkers for a one-minute opinion',
    drill: { what: 'Chain reasons: با اینکه… ولی، چون، برای اینکه، در عوض، به خاطر همین.', spoken: 'با اینکه خسته بودم، رفتم باشگاه، چون حالم بهتر میشه.', formal: 'با اینکه خسته بودم، به باشگاه رفتم، زیرا حالم بهتر می‌شود.', tr: 'ba inke khaste boodam, raftam bashgah, chon halam behtar mishe.' },
    topics: ['London or Tehran: which is better to live in?', 'Is social media good for friendships?', 'Should children learn their parents\' language?', 'Working from home: for and against', 'Best season of the year and why', 'Cats or dogs', 'Is AI going to take jobs?'],
    listen: 'Graded Listening B1–B2 dialogue: list each side\'s reasons.', write: 'A 100-word opinion message to your friend.',
    tool: 'mirror', resource: R.plateau },
  { n: 11, start: '2027-02-22', phase: 2, title: 'Taarof and polite requests',
    drill: { what: 'Requests with میشه + short infinitive; taarof replies.', spoken: 'میشه یه لیوان آب بدین؟ — قابلی نداره. — خواهش می‌کنم، دستتون درد نکنه.', formal: 'ممکن است یک لیوان آب بدهید؟ — قابلی ندارد.', tr: 'mishe ye livan ab bedin? — ghabeli nadare. — dastetoon dard nakone.' },
    topics: ['Role play: guest at an Iranian aunt\'s house', 'Paying in a shop when the seller says «قابلی نداره»', 'Refusing food politely three times', 'Asking a favour from a neighbour', 'Thanking someone for a gift', 'Inviting your friend to dinner', 'Taarof stories from your family'],
    listen: 'Chai and Conversation: an episode on taarof.', write: 'A thank-you message to a relative, 80 words, polite register.',
    tool: 'sara', resource: R.chai },
  { n: 12, start: '2027-03-01', phase: 2, title: 'Plans and the future: قراره، می‌خوام، فردا میرم',
    drill: { what: 'Spoken Persian uses present for future, قراره for arrangements.', spoken: 'قراره برای عید بریم خونه‌ی مامان‌بزرگم.', formal: 'قرار است برای نوروز به خانه‌ی مادربزرگم برویم.', tr: 'gharare baraye eyd berim khoone-ye maman-bozorgam.' },
    topics: ['Nowruz plans', 'Haft-sin: what goes on it and why', 'Chaharshanbe Suri (Tue 16 Mar)', 'Spring cleaning (خونه‌تکونی)', 'Who you\'ll visit for عید دیدنی', 'Plans for the summer', 'A trip you\'re planning'],
    listen: 'Easy Persian: Nowruz street interviews.', write: 'A 100-word message telling your friend your Nowruz plans.',
    tool: 'daftar', resource: R.easy },
  { n: 13, start: '2027-03-08', phase: 3, title: 'Spoken ↔ formal: the switch',
    drill: { what: 'Formal restores full forms: می‌خوام → می‌خواهم، اینو → این را، میگه → می‌گوید.', spoken: 'نمی‌دونم کی میاد.', formal: 'نمی‌دانم چه زمانی خواهد آمد.', tr: 'nemidoonam key miyad.' },
    topics: ['Read a BBC headline aloud, then say it spoken', 'Your job, formally (as if to a manager)', 'Your job, to your friend', 'A news story you read today', 'How Iranians speak vs write', 'Mini-test reflections', 'Weekend plans'],
    listen: 'BBC Persian: one short video report a day.', write: 'Rewrite your last three Daftar entries in formal Persian.',
    tool: 'register', resource: R.bbc, event: 'Mini-test 3, Tue 9 Mar.' },
  { n: 14, start: '2027-03-15', phase: 3, title: 'Nowruz: greetings, wishes and a phone call',
    drill: { what: 'Wishes use the subjunctive: ایشالا + subjunctive; set greetings.', spoken: 'عیدتون مبارک! ایشالا سال خوبی داشته باشین.', formal: 'نوروزتان خجسته باد! امیدوارم سال خوبی داشته باشید.', tr: 'eydetoon mobarak! ishalla sal-e khoobi dashte bashin.' },
    topics: ['Nowruz eve (sal tahvil, Sat 20 Mar night)', 'Call an older relative to wish happy Nowruz', 'Food at Nowruz: سبزی‌پلو با ماهی', 'Sizdah Bedar picnic plans', 'Nowruz when your parents were children', 'Gifts and عیدی', 'Your wishes for 1406'],
    listen: 'Majid: a Nowruz lesson; Ganjoor: a Hafez ghazal with audio.', write: 'A Nowruz card for your family, 60 words, polite.',
    tool: 'debrief', resource: R.ganjoor, event: 'Goal: phone call with an older relative.' },
  { n: 15, start: '2027-03-22', phase: 3, title: 'Subjunctive conjunctions',
    drill: { what: 'قبل از اینکه، بدون اینکه، مگه اینکه، تا، برای اینکه + subjunctive.', spoken: 'بدون اینکه بهم بگه رفت. تا نیای، شروع نمی‌کنیم.', formal: 'بی‌آنکه به من بگوید رفت. تا نیایی، شروع نمی‌کنیم.', tr: 'bedoon-e inke behem beghe raft. ta nayay, shoroo nemikonim.' },
    topics: ['Sizdah Bedar (Fri 2 Apr)', 'Things you never do without…', 'Conditions you set for a holiday', 'Advice for someone moving to London', 'Before you go to sleep…', 'Rules in your family growing up', 'Your goals and what they depend on'],
    listen: 'Pod Persian: an episode on the subjunctive.', write: 'Eight sentences, one per conjunction.',
    tool: 'verb-ladder', resource: R.podpersian },
  { n: 16, start: '2027-03-29', phase: 3, title: 'Causatives: خوابوندن، رسوندن، خندوندن',
    drill: { what: 'Add -ون- (spoken) / -ان- (formal) to make someone do it.', spoken: 'بچه رو خوابوندم. می‌رسونمت خونه.', formal: 'بچه را خواباندم. تو را به خانه می‌رسانم.', tr: 'bachche ro khabundam. mirasoonamet khoone.' },
    topics: ['Someone who always makes you laugh', 'Giving someone a lift', 'Putting children to bed', 'Things that make you angry', 'A teacher who taught you a lot', 'Feeding guests', 'Burning the rice (تهدیگ)'],
    listen: 'Graded Listening B2 dialogue; Clip Miner on any line with a causative.', write: 'A funny story, 100 words, with three causatives.',
    tool: 'listening', resource: R.podgap },
  { n: 17, start: '2027-04-05', phase: 3, title: 'News language: passive and report verbs',
    drill: { what: 'Formal news: یافت، شد، اعلام کرد، به گفته‌ی. «اندکی کاهش یافت» = fell slightly.', spoken: 'بیکاری یه کم کم شده.', formal: 'نرخ بیکاری اندکی کاهش یافته است.', tr: 'bikari ye kam kam shode.' },
    topics: ['Explain today\'s BBC Persian headline in spoken Persian', 'Prices in Iran vs the UK', 'Air pollution in Tehran', 'A science story', 'Football news', 'Mini-test reflections', 'Weather this week'],
    listen: 'BBC Persian: one radio bulletin; note five report verbs.', write: 'Summarise one news story in 5 spoken sentences, then 5 formal.',
    tool: 'popup-reader', resource: R.bbc, event: 'Mini-test 4, Fri 9 Apr.' },
  { n: 18, start: '2027-04-12', phase: 3, title: 'Formal connectors',
    drill: { what: 'از آنجا که، با این حال، در حالی که، بنابراین، به عبارت دیگر.', spoken: 'چون هوا آلوده بود، مدرسه‌ها تعطیل شدن.', formal: 'از آنجا که هوا آلوده بود، مدارس تعطیل شدند.', tr: 'chon hava aloode bood, madrese-ha ta\'til shodan.' },
    topics: ['Pros and cons of your job', 'Should London ban cars from the centre?', 'Remote work: yes or no', 'Why Iranians abroad keep Persian', 'Tech and privacy', 'City or countryside', 'What makes a good teacher'],
    listen: 'BBC Persian: one feature report; retell it.', write: 'A 150-word formal paragraph using four connectors.',
    tool: 'reader', resource: R.bbc },
  { n: 19, start: '2027-04-19', phase: 3, title: 'The formal letter',
    drill: { what: 'Openings and closings; اینجانب، احتراماً، خواهشمندم، با سپاس.', spoken: 'سلام، می‌خواستم بدونم کلاس تابستونی دارین یا نه.', formal: 'احتراماً، خواهشمندم در خصوص دوره‌ی تابستانی اطلاعات لازم را ارسال فرمایید.', tr: 'salam, mikhastam bedoonam kelas-e tabestooni darin ya na.' },
    topics: ['Phone a (pretend) institute about a course', 'Complaining about a delivery', 'Asking your landlord to fix something', 'A job interview: tell me about yourself', 'Booking a hotel in Isfahan', 'Asking a professor a question', 'Writing to a relative you\'ve never met'],
    listen: 'Graded Listening: formal announcements.', write: 'Redo exam Task 3: the formal email to the institute, 150 words. Aim: 20/25.',
    tool: 'register', resource: R.vajehyab },
  { n: 20, start: '2027-04-26', phase: 3, title: 'Agreeing, disagreeing and hedging',
    drill: { what: 'Soften and push back: به نظرم، فکر نکنم، شاید حق با تو باشه، ولی…', spoken: 'شاید حق با تو باشه، ولی من یه جور دیگه فکر می‌کنم.', formal: 'شاید حق با شما باشد، اما من نظر دیگری دارم.', tr: 'shayad hagh ba to bashe, vali man ye jur-e dige fekr mikonam.' },
    topics: ['Debate: AI makes learning easier vs lazier', 'Debate: kids abroad must learn Persian', 'Best Iranian food (argue!)', 'Football: who\'s the best player', 'Is London too expensive?', 'Should taarof disappear?', 'Your friend picks a topic'],
    listen: 'Podgap: one discussion episode; list each opinion.', write: 'Exam Task 4 essay (AI and laziness), 200 words, formal.',
    tool: 'sara', resource: R.podgap },
  { n: 21, start: '2027-05-03', phase: 4, title: 'Idioms and slang',
    drill: { what: 'Ten a week: ضایع شد، پایه‌ای؟، دمت گرم، حوصله‌م سر رفت، کار از محکم‌کاری عیب نمی‌کنه.', spoken: 'پایه‌ای بریم کوه؟ دمت گرم!', formal: 'مایلی به کوه برویم؟ بسیار سپاسگزارم!', tr: 'paye-i berim kooh? damet garm!' },
    topics: ['An embarrassing moment (ضایع!)', 'Things you\'re up for this summer', 'What bores you', 'Your friend\'s favourite slang', 'Idioms your parents use', 'Mini-test reflections', 'Teach your friend an English idiom in Persian'],
    listen: 'Easy Persian: street interviews; catch slang.', write: 'A chat story using five idioms.',
    tool: 'mine', resource: R.easy, event: 'Mini-test 5, Sun 9 May.' },
  { n: 22, start: '2027-05-10', phase: 4, title: 'Poetry: Sa\'di and Hafez by heart',
    drill: { what: 'Learn «بنی‌آدم اعضای یک پیکرند…» and 5 Hafez lines; explain each in spoken Persian.', spoken: 'یعنی همه‌ی آدما مثل اعضای یه بدنن.', formal: 'یعنی همه‌ی انسان‌ها اعضای یک پیکرند.', tr: 'yani hame-ye adama mesl-e a\'zaye ye badanan.' },
    topics: ['Recite the Sa\'di poem to your friend', 'Your favourite Hafez line and why', 'Poetry in your family', 'What «گویی» and old words mean', 'Persian music you like', 'A poem in English you love, explained in Persian', 'Culture you want to pass on'],
    listen: 'Ganjoor: listen to the poems read aloud, shadow them.', write: 'Explain the Sa\'di poem in 100 formal words.',
    tool: 'reader', resource: R.ganjoor, event: 'Goal: recite Sa\'di + 5 Hafez lines.' },
  { n: 23, start: '2027-05-17', phase: 4, title: 'The 3-minute family story',
    drill: { what: 'Tell your family story (Ilam, moving to the UK) in 3 minutes: past tenses, linkers, ezafe.', spoken: 'بابام اهل ایلامه. وقتی جوون بود، اومد انگلیس.', formal: 'پدرم اهل ایلام است. در جوانی به انگلستان آمد.', tr: 'babam ahl-e ilame. vaghti javoon bood, oomad engelis.' },
    topics: ['Your grandparents\' lives', 'How your parents came to the UK', 'Ilam: what you know about it', 'A family tradition', 'Tell the 3-minute story, record it', 'Your friend\'s family story', 'What you want your children to know'],
    listen: 'Graded Listening C1 report; Majid at 1x, no subtitles.', write: 'Write the family story, 200 words, spoken register.',
    tool: 'mirror', resource: R.majid, event: 'Goal: 3-minute family story.' },
  { n: 24, start: '2027-05-24', phase: 4, title: 'Explaining your work (B2 speaking)',
    drill: { what: 'Explain AI and your job to an older relative, simply, and answer their worry.', spoken: 'کارم اینه که به کامپیوترها یاد بدم با آدما حرف بزنن.', formal: 'کار من آموزش دادن به رایانه‌ها برای گفت‌وگو با انسان‌هاست.', tr: 'karam ine ke be computer-ha yad bedam ba adama harf bezanan.' },
    topics: ['Explain your job to your friend\'s parents', 'Will AI take jobs? Answer the worry', 'A project you\'re proud of', 'How Bolbol works', 'Tech in Iran', 'Your 5-year plan', 'A 30-minute conversation, all in Persian'],
    listen: 'BBC Persian: a tech report.', write: 'A 200-word formal essay: AI and work.',
    tool: 'debrief', resource: R.bbc, event: 'Goal: a 30-minute conversation in Persian.' },
  { n: 25, start: '2027-05-31', phase: 4, title: 'Mock exam week',
    drill: { what: 'Sit last December\'s papers again under exam conditions; fix every miss.', spoken: 'امروز امتحان آزمایشی دارم.', formal: 'امروز آزمون آزمایشی دارم.', tr: 'emruz emtehan-e azmayeshi daram.' },
    topics: ['Mock speaking: interview questions', 'Mock: last weekend story', 'Mock: 1-minute opinion', 'Mock: taarof role play', 'Mock: explain your work', 'Mock: persuade me', 'What still feels hard'],
    listen: 'Listening paper from December, with answers written in full.', write: 'All four writing tasks, timed.',
    tool: 'sara', resource: R.chai },
  { n: 26, start: '2027-06-07', phase: 4, title: 'The re-sit, Wed 9 June',
    drill: { what: 'Light review only: your top 20 errors from Debrief, then rest.', spoken: 'آماده‌ام. بریم!', formal: 'آماده‌ام. برویم!', tr: 'amade-am. berim!' },
    topics: ['How you feel before the exam', 'What changed since December', 'Re-sit day: tell your friend how it went', 'What you\'re proud of', 'Next goals: French?', 'Celebrate: a dinner in Persian only', 'Plan the next 6 months'],
    listen: 'Anything you enjoy, for fun.', write: 'A letter to yourself from December, answered.',
    tool: 'phrases', event: 'Full placement re-sit, Wed 9 Jun.' },
];

/** Days between two YYYY-MM-DD dates (UTC-safe). */
function days(a: string, b: string): number {
  return Math.round((Date.parse(`${b}T00:00:00Z`) - Date.parse(`${a}T00:00:00Z`)) / 86_400_000);
}

/** The week for a London date, with today's topic. Before week 1 it returns week 1 (upcoming); after the plan, null. */
export function weekFor(date: string): { week: PlanWeek; day: number; upcoming: boolean } | null {
  const d = days(WEEKS[0]!.start, date);
  if (d < 0) return { week: WEEKS[0]!, day: 0, upcoming: true };
  const i = Math.floor(d / 7);
  const week = WEEKS[i];
  return week ? { week, day: d % 7, upcoming: false } : null;
}

/** Which daily list to follow: the intensive track, or the light hour on a short day. */
export type Track = 'intensive' | 'light';

/**
 * One block of the day, stored as a habit number so tools can tick it (no migration: `done` is keyed by number).
 * 2 memorise, 4 shadow/monologue (Fluency Mirror), 5 friend chat (Debrief), 6 listen, 7 write, 9 debrief, 10 drill (Sara, Verb Coach).
 */
export interface DayBlock {
  habit: 2 | 4 | 5 | 6 | 7 | 9 | 10;
  mins: number;
  what: string;
  /** This week's version of the block: today's topic, the week's listening or writing task. */
  detail: string;
  /** Tool slug the Start button opens. */
  tool: string;
  speak?: boolean;
}

const SPEAK_TOOLS = ['sara', 'mirror', 'verb-ladder'];
const LISTEN_TOOLS = ['listening', 'clip-miner'];

/** The block kinds, matched by the start of each block's name so the lists in this file can be reworded. */
const KINDS: { re: RegExp; habit: DayBlock['habit'] }[] = [
  { re: /^Memorise/, habit: 2 },
  { re: /^(Shadow|Daily Three)/, habit: 4 },
  { re: /^(Friend chat|Converse|Talk)/, habit: 5 },
  { re: /^Debrief/, habit: 9 },
  { re: /^(Drill|Mission)/, habit: 10 },
  { re: /^Listen/, habit: 6 },
  { re: /^Write/, habit: 7 },
];

/**
 * The day's blocks for a London date, filled in from this week (today's friend topic, the week's listening,
 * writing and tool). Before week 1 and after week 26 the generic lines stay.
 */
export function dayFor(date: string, track: Track = 'intensive'): DayBlock[] {
  const w = weekFor(date);
  const live = w && !w.upcoming ? w : null;
  const week = live?.week;
  return (track === 'light' ? LIGHT : INTENSIVE).map((b) => {
    const habit = KINDS.find((k) => k.re.test(b.what))?.habit;
    if (!habit) throw new Error(`No habit for block "${b.what}"`);
    const base = { habit, mins: b.mins, what: b.what, speak: b.speak };
    switch (habit) {
      case 2: return { ...base, tool: 'phrases', detail: b.how };
      case 4: return { ...base, tool: 'mirror', detail: b.how };
      // The friend is a bonus, not a dependency: Sara stands in when they can't talk.
      case 5: return { ...base, tool: 'debrief', detail: `${live ? `Today: ${week!.topics[live.day]}. ${b.how.replace(/^Today's topic\. /, '')}` : b.how}${/Sara/.test(b.how) ? '' : ' Friend not free? Do it with Sara.'}` };
      case 9: return { ...base, tool: 'debrief', detail: b.how };
      case 10: {
        const m = week ? MISSIONS[week.n] : undefined;
        if (/^Mission/.test(b.what)) return { ...base, tool: 'sara', detail: `${m ? `This week: ${m.rehearse}, then the hard run: ${m.hard}. ` : ''}${week ? `Press on: ${week.drill.what} ` : ''}${b.how}` };
        return { ...base, tool: week && SPEAK_TOOLS.includes(week.tool) ? week.tool : 'sara', detail: week ? `${week.drill.what} ${b.how}` : b.how };
      }
      case 6: return { ...base, tool: week && LISTEN_TOOLS.includes(week.tool) ? week.tool : 'listening', detail: week ? week.listen : b.how };
      case 7: return { ...base, tool: week?.tool === 'register' ? 'register' : 'daftar', detail: week ? week.write : b.how };
    }
  });
}
