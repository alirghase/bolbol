/**
 * The weekly family mission cards (missions plan, build 3). Data only, no imports, so plan.ts and
 * missions.ts can both read it. See missions.ts for how runs are judged.
 */

export type Relation = 'grandma' | 'grandpa' | 'khaleh' | 'amme' | 'daei' | 'amoo' | 'cousin' | 'mum' | 'dad' | 'sibling' | 'family-friend';

export const RELATIONS: Record<Relation, { en: string; fa: string }> = {
  grandma: { en: 'Grandma', fa: 'مامان‌بزرگ' },
  grandpa: { en: 'Grandpa', fa: 'بابابزرگ' },
  khaleh: { en: "Aunt, mum's side (khaleh)", fa: 'خاله' },
  amme: { en: "Aunt, dad's side (ameh)", fa: 'عمه' },
  daei: { en: "Uncle, mum's side (dayi)", fa: 'دایی' },
  amoo: { en: "Uncle, dad's side (amoo)", fa: 'عمو' },
  cousin: { en: 'Cousin', fa: 'پسرخاله / دخترعمو' },
  mum: { en: 'Mum', fa: 'مامان' },
  dad: { en: 'Dad', fa: 'بابا' },
  sibling: { en: 'Brother or sister', fa: 'خواهر / برادر' },
  'family-friend': { en: 'Family friend', fa: 'دوست خانوادگی' },
};

/** One row of the Family Map. No names: `facts` are short notes like "retired teacher", "loves gardening". */
export interface FamilyMember {
  id: string;
  relation: Relation;
  city?: string;
  age?: 'young' | 'middle' | 'older';
  /** How they talk to you, and how you should talk to them. */
  address: 'shoma' | 'to';
  speed: 'slow' | 'normal' | 'fast';
  facts: string[];
}

export interface Scene { title: string; fa: string; relation: Relation; role: string; goal: string }

export interface MissionCard {
  week: number;
  title: string;
  /** The week's structure (from the grammar spine in plan.ts). */
  target: string;
  rehearse: Scene;
  hard: Scene;
  /** Five things to get done. Banking needs 4 of 5. */
  goals: [string, string, string, string, string];
  /** This mission's own surprises; the shared ones follow (TWISTS). */
  twists: [string, string];
}

/** Surprises any family scene can take, after the mission's own two. */
export const TWISTS = [
  'Pretend the line is bad: ask me to repeat my last sentence, and once mishear a word so I have to explain it.',
  'Ask me an unexpected personal question (my salary, when I will marry, why I never call) and wait for a real answer.',
  'Someone else in the room takes the phone for a few turns: greet me as them and ask how I am.',
  'Bring up a family plan I did not know about and ask me to commit to a date.',
];

const s = (title: string, fa: string, relation: Relation, role: string, goal: string): Scene => ({ title, fa, relation, role, goal });

/** One mission per plan week, Monday to Sunday (weeks 1–26). */
export const MISSIONS: MissionCard[] = [
  { week: 1, title: 'Phone family', target: 'subjunctive after می‌خوام، می‌تونم، باید',
    rehearse: s('Call your aunt', 'زنگ به خاله', 'khaleh', 'my khaleh in Tehran on the phone, warm and full of questions', "Say hello, ask after everyone, and tell her what you want to do this winter."),
    hard: s('Call Grandma', 'زنگ به مامان‌بزرگ', 'grandma', 'my grandmother on the phone; she speaks politely, uses شما, and sometimes asks me to repeat', 'Greet her respectfully, tell her about your life and plans, and promise to visit.'),
    goals: ['Greet and ask after the family', 'Say two things you want to do (می‌خوام + بـ verb)', 'Say one thing you have to do (باید)', "Say something you can or can't do yet (می‌تونم)", 'Promise to call or visit and say goodbye warmly'],
    twists: ['Say you are not feeling well and ask me to bring something from London.', 'Ask why I want to learn Persian now, after all these years.'] },
  { week: 2, title: 'A family gathering', target: 'ezafe order: noun, then describer, then owner',
    rehearse: s('Meeting relatives', 'دورهمی فامیلی', 'amoo', "my uncle at a family gathering, curious about my life abroad", 'Introduce yourself, describe your best friend and your flat, and ask about his family.'),
    hard: s('Your Yalda table', 'شب یلدا', 'grandpa', 'my grandfather on a video call on Yalda night, proud and old-fashioned', 'Describe your Yalda table, the food and who came, and thank him for his wishes.'),
    goals: ['Introduce yourself', 'Describe a person with an ezafe chain (دوستِ صمیمیِ من)', 'Describe a dish or a room with two describers', 'Ask about their family or home', 'Thank them with taarof (دستتون درد نکنه)'],
    twists: ['Ask me to describe what I am wearing tonight.', 'Say the pomegranates in London must taste of nothing, and ask me to describe them.'] },
  { week: 3, title: 'Out for food', target: 'conditionals: اگه + subjunctive, and unreal اگه',
    rehearse: s('Restaurant for three', 'رستوران', 'cousin', 'a waiter at a kebab restaurant; I am ordering for my cousin, my aunt and me', 'Order for three, ask what he recommends, ask for doogh, then the bill.'),
    hard: s('Haggle in the bazaar', 'بازار', 'family-friend', "a saffron seller in Tehran's bazaar, an old friend of the family, who first says «قابلی نداره»", 'Ask the price, see through the taarof, haggle with an "if" offer, and buy.'),
    goals: ['Order or ask for three things with numbers (سه تا…)', 'Ask for a recommendation', 'Make a real "if" offer (اگه… بدین، …)', 'Agree a price or the bill', 'Thank and leave politely'],
    twists: ['Say what I asked for has run out and offer something else.', 'Add a charge I did not expect and wait for me to query it.'] },
  { week: 4, title: 'Taarof at a mehmooni', target: 'where you live (تو) vs where you go (no به), numbers',
    rehearse: s('Mehmooni with taarof', 'مهمونی', 'khaleh', 'my khaleh hosting a mehmooni, who keeps offering more food (taarof)', 'Greet the host, accept tea, refuse seconds twice, then accept, and compliment the food.'),
    hard: s('A Nowruz visit', 'عید دیدنی', 'grandma', 'my grandmother at Nowruz, offering sweets and tea and asking about my year', 'Give Nowruz wishes, accept sweets with taarof, say where everyone lives, and leave politely.'),
    goals: ['Greet with the right set phrase', 'Accept tea or sweets with taarof', 'Refuse more twice, then accept', 'Say where family members live (تو…)', 'Leave politely (زحمت کشیدین، خداحافظ)'],
    twists: ['Insist I stay for dinner and sleep over.', 'Ask how many cousins I have and their ages.'] },
  { week: 5, title: 'The Ilam story', target: 'simple past vs past continuous (داشتم… که)',
    rehearse: s("Dad's family story", 'قصه‌ی خانواده', 'cousin', 'my cousin who never heard how our family left Ilam', 'Tell how the family left Ilam and came to the UK, in order.'),
    hard: s('Grandpa checks the story', 'بابابزرگ و قصه', 'grandpa', 'my grandfather, who was there and gently corrects details', 'Tell him the story as you know it and take his corrections.'),
    goals: ['Set the scene: when and where', 'Use داشتم… که once ("we were … when …")', 'Tell three events in order (اول، بعد، آخرش)', 'Say how people felt', 'Finish the story and ask a question back'],
    twists: ['Say one detail is wrong and ask me to tell that part again.', 'Ask what I would have done in their place.'] },
  { week: 6, title: 'A trip that went wrong', target: 'past perfect with وقتی (رفته بود)',
    rehearse: s('Missed train', 'قطار رفته بود', 'daei', 'my dayi, who loves a good travel disaster story', 'Tell him about a trip where you arrived too late.'),
    hard: s('Missed the party', 'مهمونی رو از دست دادم', 'amme', 'my ameh, a little hurt that I missed her party', 'Explain why you missed it, what had already happened, and make it up to her.'),
    goals: ['Say what went wrong', 'Use the past perfect twice (رفته بود)', 'Say what you did next', 'Apologise or laugh about it', 'Suggest a plan to make up for it'],
    twists: ['Say my excuse sounds made up and ask for details.', 'Mention that a cousin saw me online that night.'] },
  { week: 7, title: 'Gifts and messages', target: 'رو and pronoun suffixes (دیدمش، بهش گفتم)',
    rehearse: s('Gifts for the family', 'سوغاتی', 'cousin', 'my cousin helping me plan gifts for the family', 'Say who you are giving what, and what you told each person.'),
    hard: s("Grandma's parcel", 'بسته‌ی مامان‌بزرگ', 'grandma', 'my grandmother asking if I got her parcel and her message', 'Say you got it, what you did with each thing, and thank her.'),
    goals: ['Say what you bought for whom (براش خریدم)', 'Use رو with a definite object twice', 'Use a pronoun suffix on a verb (دیدمش)', 'Report what someone said (بهش گفتم)', 'Thank and send love to the family'],
    twists: ['Say the parcel had a ring in it and ask where it is.', 'Ask me to read her message back to her.'] },
  { week: 8, title: 'Have you ever…?', target: 'present perfect (تا حالا… رفتی؟) and "probably" (رسیده باشه)',
    rehearse: s('Iran trip plans', 'سفر ایران', 'amoo', 'my amoo asking whether I have ever been to Iran and where I would go', 'Say what you have and haven\'t done, and plan a trip together.'),
    hard: s('Food quiz', 'غذاهای ایرانی', 'daei', 'my dayi quizzing me on Iranian foods and places I have tried', 'Answer what you have tried, guess about the rest, and ask him back.'),
    goals: ['Say two things you have done (رفتم / خوردم as experience)', "Say one thing you've never done", 'Ask "have you ever…?"', 'Guess with "probably" (فکر کنم… باشه)', 'Agree a plan'],
    twists: ['Ask about a dish I have probably never heard of.', 'Say a cousin has already booked tickets for me.'] },
  { week: 9, title: 'A rough week', target: 'compound verbs: کردن vs شدن',
    rehearse: s('Your week', 'هفته‌ی من', 'khaleh', 'my khaleh asking about my week', 'Tell her about your mornings, when you got tired, and what changed.'),
    hard: s('Got ill abroad', 'مریض شدم', 'mum', 'my mum, worried after hearing I got ill on a trip', 'Explain what happened, how it got fixed, and calm her down.'),
    goals: ['Say when you woke up and got ready (بیدار شدم، آماده شدم)', 'Use one کردن/شدن pair (بیدارش کردم / بیدار شدم)', 'Say when you got tired or ill', 'Say how it was fixed', 'Reassure them'],
    twists: ['Say you should come home and stay with family for a while.', 'Ask whether I am eating properly and what I cooked.'] },
  { week: 10, title: 'Take a side', target: 'linkers: با اینکه… ولی، چون، به خاطر همین',
    rehearse: s('London or Tehran?', 'لندن یا تهران؟', 'cousin', 'my cousin who thinks Tehran is better than London', 'Give your view with two reasons and answer back.'),
    hard: s('Persian for the kids', 'فارسی بچه‌ها', 'grandpa', 'my grandfather, who says children abroad don\'t need Persian', 'Persuade him they do, with reasons, politely.'),
    goals: ['State your opinion (به نظرم)', 'Give two reasons with چون / برای اینکه', 'Use با اینکه… ولی once', 'Answer one of their points', 'End with a conclusion (به خاطر همین…)'],
    twists: ['Agree suddenly, then ask what I will do about it.', 'Bring up a counter-example from the family.'] },
  { week: 11, title: 'Guest at a relative\'s house', target: 'polite requests (میشه…) and taarof',
    rehearse: s("At your aunt's", 'خونه‌ی عمه', 'amme', 'my ameh hosting me as a guest, overly generous', 'Ask for two things politely, accept and refuse with taarof, and thank her.'),
    hard: s('The sleepover', 'شب بمون', 'grandma', 'my grandmother insisting I stay the night', 'Refuse kindly, then accept something smaller, and leave on good terms.'),
    goals: ['Make two polite requests (میشه… بدین؟)', 'Refuse something with taarof', 'Accept with a set phrase (دستتون درد نکنه)', 'Compliment the home or food', 'Leave with the right goodbye'],
    twists: ['Offer me a gift I must refuse three times.', 'Ask me to help in the kitchen.'] },
  { week: 12, title: 'Nowruz plans', target: 'the future: قراره، present for future',
    rehearse: s('Planning Nowruz', 'برنامه‌ی عید', 'khaleh', 'my khaleh planning Nowruz visits', 'Say your Nowruz plans, who you will visit, and what you will bring.'),
    hard: s('Come for Nowruz', 'بیا ایران', 'grandma', 'my grandmother asking me to come to Iran for Nowruz', 'Negotiate dates and what is possible, kindly.'),
    goals: ['Use قراره for an arrangement', 'Say two future plans with the present tense', 'Name a Nowruz custom (هفت‌سین، عیدی)', 'Negotiate a date', 'Make a promise'],
    twists: ['Say flights are cheap only in the first week.', 'Ask who I will bring with me.'] },
  { week: 13, title: 'Formal and casual', target: 'switching spoken ↔ formal',
    rehearse: s('A professor friend', 'دوست استاد', 'family-friend', 'a family friend who is a university professor and uses formal Persian', 'Explain your job formally (شما) and answer his questions.'),
    hard: s('Now tell your cousin', 'حالا به پسرخاله', 'cousin', 'my cousin, who teases me if I sound like a newsreader', 'Tell the same news casually.'),
    goals: ['Use شما forms throughout with the professor', 'Use two full formal forms (می‌خواهم، این را)', 'Switch to spoken forms with the cousin', 'Explain one thing two ways', 'Close each correctly'],
    twists: ['Ask a follow-up about my employer in formal words.', 'Laugh at a bookish word I used and ask me to say it normally.'] },
  { week: 14, title: 'The Nowruz call', target: 'wishes with the subjunctive (ایشالا… داشته باشین)',
    rehearse: s('Nowruz call', 'تبریک عید', 'grandpa', 'my grandfather on Nowruz, delighted I called', 'Wish him a happy Nowruz, ask about the family, and share your news.'),
    hard: s('Pass the phone', 'گوشی رو بده', 'khaleh', 'my khaleh on a family video call, passing the phone to others', 'Wish each person well, answer questions, and close warmly.'),
    goals: ['Give a Nowruz greeting', 'Make two wishes with the subjunctive', 'Ask after health and family', 'Share one piece of news', 'Close with a set phrase'],
    twists: ['Pass the phone to a little child who asks simple questions.', 'Ask what my wish for the new year is.'] },
  { week: 15, title: 'Advice and conditions', target: 'subjunctive conjunctions: قبل از اینکه، بدون اینکه، تا',
    rehearse: s('Moving to London', 'مهاجرت', 'cousin', 'my cousin who is thinking of moving to London', 'Give advice with conditions.'),
    hard: s('Holiday rules', 'سفر خانوادگی', 'daei', 'my dayi planning a family holiday with strict ideas', 'Agree conditions for the trip.'),
    goals: ['Use قبل از اینکه + subjunctive', 'Use بدون اینکه or مگه اینکه', 'Give one piece of advice (بهتره…)', 'Set a condition (تا… نیای)', 'Agree a plan'],
    twists: ['Say my visa might not arrive in time.', 'Ask me to convince another relative.'] },
  { week: 16, title: 'Funny family stories', target: 'causatives (خندوندن، رسوندن، خوابوندن)',
    rehearse: s('A funny story', 'خاطره‌ی خنده‌دار', 'amoo', 'my amoo, who loves to laugh', 'Tell a story where someone made everyone laugh.'),
    hard: s('Babysitting', 'بچه‌داری', 'cousin', "my cousin, whose kids I looked after last night", 'Tell how you fed them and put them to bed.'),
    goals: ['Use two causatives', 'Tell events in order', 'Say how people reacted', 'Use one past continuous', 'Ask a question back'],
    twists: ['Say one child told a different version of the night.', 'Ask me to babysit again tonight.'] },
  { week: 17, title: 'Explaining the news', target: 'news words: passive and report verbs',
    rehearse: s('A headline', 'خبر امروز', 'grandpa', 'my grandfather who watches the news and wants my view', 'Explain a headline simply and give your view.'),
    hard: s('He heard otherwise', 'یه چیز دیگه شنیده', 'grandpa', 'my grandfather, who heard a different story on TV', 'Explain the difference and keep it friendly.'),
    goals: ['Use one report verb (گفته، اعلام کرد)', 'Use one passive (کم شده، بسته شد)', 'Summarise in three sentences', 'Give your view', 'Disagree politely'],
    twists: ['Ask where I read it and whether it is reliable.', 'Get a number wrong on purpose and wait for me to correct it.'] },
  { week: 18, title: 'Your job: pros and cons', target: 'formal connectors (از آنجا که، با این حال)',
    rehearse: s('Work talk', 'کار', 'amme', "my ameh's husband, curious about remote work", 'Explain pros and cons of your job.'),
    hard: s('He disagrees', 'مخالفه', 'amoo', 'my amoo, who thinks remote work is lazy', 'Defend your view with connectors.'),
    goals: ['Give a pro and a con', 'Use two connectors', 'Give an example from your week', 'Answer his challenge', 'Conclude'],
    twists: ['Ask how much I earn.', 'Say a cousin lost a job to remote workers.'] },
  { week: 19, title: 'A formal phone call', target: 'formal requests (خواهشمندم، اینجانب)',
    rehearse: s('Course enquiry', 'تماس با مؤسسه', 'family-friend', 'a receptionist at a language institute, formal', 'Ask about a summer course politely.'),
    hard: s('A complaint', 'شکایت', 'family-friend', 'a customer-service agent about a late delivery for my aunt', 'Complain politely and get a solution.'),
    goals: ['Open formally', 'Explain the request or problem', 'Ask two questions', 'Agree the next step', 'Close formally'],
    twists: ['Transfer me to a colleague who asks me to explain again.', 'Ask for an order number I do not have.'] },
  { week: 20, title: 'Family debate', target: 'agreeing, disagreeing, hedging',
    rehearse: s('Should taarof go?', 'تعارف', 'cousin', 'my cousin, who thinks taarof should disappear', 'Debate it.'),
    hard: s('Grandma takes it personally', 'مامان‌بزرگ ناراحت شد', 'grandma', 'my grandmother, who is offended by the idea', 'Calm her and keep your view gently.'),
    goals: ['Agree partly (شاید حق با تو باشه، ولی…)', 'Disagree politely', 'Give a reason', 'Hedge once (فکر نکنم…)', 'Find common ground'],
    twists: ['Bring up something I did that was rude.', 'Ask me to apologise to someone.'] },
  { week: 21, title: 'Slang with cousins', target: 'idioms and slang',
    rehearse: s('Young cousin', 'پسرعموی جوون', 'cousin', 'my young cousin who speaks in slang', 'Plan a night out using slang.'),
    hard: s('Their friends join', 'دوستاش', 'cousin', "my cousin's friends who talk fast", 'Keep up and join the plan.'),
    goals: ['Use two slang words (پایه‌ای؟، دمت گرم)', 'Ask what a slang word means', 'Make a plan', 'React naturally', 'Close the plan'],
    twists: ['Use a slang word I won\'t know and see if I ask.', 'Tease me about my accent.'] },
  { week: 22, title: 'Poetry by heart', target: "Sa'di and Hafez explained in spoken Persian",
    rehearse: s("Sa'di for Grandma", 'سعدی', 'grandma', 'my grandmother, who loves poetry', "Recite «بنی‌آدم…» and explain it."),
    hard: s('Your Hafez line', 'حافظ', 'grandpa', 'my grandfather asking my favourite Hafez line', 'Say it, explain it, and ask his.'),
    goals: ['Recite a line', 'Explain it in spoken Persian (یعنی…)', 'Say why you like it', 'Ask their favourite', 'React to theirs'],
    twists: ['Ask what one old word in the line means.', 'Recite the next line and ask me to continue.'] },
  { week: 23, title: 'The family story', target: 'past tenses, linkers and ezafe in a 3-minute story',
    rehearse: s('Tell your story', 'قصه‌ی ما', 'cousin', 'my cousin hearing our full family story', 'Tell it for 3 minutes.'),
    hard: s('Grandma asks for details', 'جزئیات', 'grandma', 'my grandmother asking for details as I tell it', 'Tell it and answer her questions.'),
    goals: ['Beginning, middle and end', 'Three linkers', 'Two ezafe chains', 'One past perfect', 'Answer a question'],
    twists: ['Ask about a relative I never met.', 'Get emotional and wait for comfort.'] },
  { week: 24, title: 'Your AI job, explained', target: 'explaining simply (B2)',
    rehearse: s('To an uncle', 'به عمو', 'amoo', 'my amoo who does not understand AI', 'Explain your work simply.'),
    hard: s('The worry', 'نگرانی', 'daei', 'my dayi, worried AI will take jobs', 'Answer the worry kindly.'),
    goals: ['Explain your job in two sentences', 'Give an everyday example', 'Answer a question', 'Answer the worry', 'Say what you are proud of'],
    twists: ['Ask if AI could replace me.', 'Ask me to help his son get a job.'] },
  { week: 25, title: 'The long call', target: 'everything so far',
    rehearse: s('30-minute call', 'تماس طولانی', 'khaleh', 'my khaleh, on a long catch-up call', 'Talk for as long as you can about everything.'),
    hard: s('Surprise call', 'تماس غیرمنتظره', 'grandpa', 'my grandfather, calling unexpectedly with a problem', 'Help him and keep the call going.'),
    goals: ['Greet and catch up', 'Tell a story', 'Give an opinion', 'Make a plan', 'Close warmly'],
    twists: ['Say his phone is broken and ask me to explain how to fix it.', 'Ask for advice on a family argument.'] },
  { week: 26, title: 'Re-sit week call', target: 'your top errors, now fixed',
    rehearse: s('Family catch-up', 'دورهمی', 'cousin', 'my cousin catching up after six months', 'Tell him how your Persian has changed.'),
    hard: s('The big visit', 'سفر', 'grandma', 'my grandmother planning my first visit to Iran', 'Plan the visit together.'),
    goals: ['Talk about change over time', 'Make plans', 'Use taarof once', 'Tell a short story', 'Close warmly'],
    twists: ['Ask me to speak to a neighbour who is visiting.', 'Ask me what I learned this year.'] },
];

