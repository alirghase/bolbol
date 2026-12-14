import { weekFor } from './plan';

/**
 * This week's Majid episode: one lesson from Majid's "Persian Learning" YouTube channel picked by hand for
 * each plan week's grammar and mission (14 Dec 2026, from his public playlists). Bolbol only links to the
 * original on YouTube: nothing is embedded, downloaded or copied (docs/tools/16-majid-companion.md).
 * Where his channel has no lesson on the exact structure, the closest one is picked and `why` says so.
 */

export interface Episode { id: string; title: string; why: string; also?: { id: string; title: string } }

export const MAJID_CHANNEL = 'https://www.youtube.com/@PersianLearning';
export const watchUrl = (id: string) => `https://www.youtube.com/watch?v=${id}`;

export const EPISODES: Record<number, Episode> = {
  1: { id: '0x1Xuqg4ASI', title: 'Learn Persian 46: Verb+Verb Structure', why: 'want / can / must + the ب- verb: this week\'s grammar.', also: { id: 'OuLb-REMIGk', title: 'Lesson 17: the verb want (خواستن)' } },
  2: { id: 'K6ljcD9jgB8', title: 'Lesson 5: Possessives in Farsi', why: 'The ezafe that joins noun, describer and owner.', also: { id: '6XT-cjguf9s', title: 'Words & Phrases 14: Family Members' } },
  3: { id: 'Gg6_Xm_aOWs', title: 'Conditional Sentences in Persian (Possible/Real)', why: 'اگه sentences, for the restaurant and bazaar mission.' },
  4: { id: 'jhKz_Bpa2Zs', title: 'Prepositions of Place in Persian/Farsi', why: 'Where you are (تو) and where things are.', also: { id: 'nqTRA0ZJ6QQ', title: 'Learn Persian 42: چند تا (How many)' } },
  5: { id: 'MYrJMnD0P1M', title: 'Learn Persian 39: Past Continuous Tense', why: 'داشتم می‌رفتم… for telling the family story.', also: { id: 'RwGSONxEeqQ', title: 'Learn Persian 40: Past Continuous Tense 2' } },
  6: { id: '_3REhvLCvqE', title: 'Persian Conversations 1: What did you do?', why: 'Telling what happened. His channel has no past-perfect lesson, so this is the closest.' },
  7: { id: 'vo8NbTgHXBo', title: 'Lesson 13: Persian Object Marker', why: 'رو on definite objects.', also: { id: 'prhh1u27XYY', title: 'Lesson 14: Object Endings' } },
  8: { id: 'sV1X5DPW2BQ', title: 'Learn Persian 36: Present Perfect in Persian', why: 'تا حالا… رفتی؟ for "have you ever".', also: { id: 'vIyuV533JZk', title: '50 Sentences in Present Perfect, Part 1' } },
  9: { id: 'kzKkbUIbQsU', title: "Compound verbs from 'shodan' (شدن)", why: 'It happens (شدن) vs you do it (کردن).', also: { id: '5h7vSX2bnR0', title: 'Learn Persian 31: Compound verbs with کردن' } },
  10: { id: 'RV8X_4OX5ig', title: '20 Persian Sentences Using "با اینکه"', why: 'Linkers for a one-minute opinion.', also: { id: 'z7MNv3JveLg', title: 'Persian Preposition به خاطرِ (because of)' } },
  11: { id: 'HGSr0PKDhD0', title: '30 Everyday Requests in Persian: "Mishe…?"', why: 'Polite requests for the guest mission.', also: { id: '_YzSV2qy9Xw', title: 'What Does "Befarmaeed" Mean?' } },
  12: { id: 'LPVuUHwlSXo', title: 'Learn Persian 44: Future intentions', why: 'قراره and plans for Nowruz.', also: { id: 'uEYeaZmklDw', title: 'Simple Future in Persian' } },
  13: { id: 'gj6L_RY5Tgo', title: 'Learn Persian/Farsi with News 1', why: 'Formal Persian, to switch into spoken.' },
  14: { id: 'AnT2yMy6wVg', title: 'How to Say Happy New Year in Persian', why: 'Nowruz greetings and wishes for the call.', also: { id: 'GNCmalWqP_Q', title: 'Most common good wishes in Persian' } },
  15: { id: 'ciJD4-9AhOU', title: "Learn Persian 28: Let's/Let me", why: 'More subjunctive after set words.', also: { id: '8Od97ROmNhw', title: 'Persian Preposition بدونِ (without)' } },
  16: { id: 'TWoHEK_Z2vQ', title: "Compound verbs with 'daadan' (دادن)", why: 'Making someone do something. No causative lesson on his channel, so this is the closest.' },
  17: { id: 'lPp3-afDqW4', title: 'Learn Persian/Farsi with News 2', why: 'Report verbs and passives in real news.' },
  18: { id: 'e7pskfiy-ag', title: 'Short Stories (Reading): حکایت پادشاه بیمار', why: 'Written Persian with its connectors, read aloud.' },
  19: { id: 'aAyDRou7GsM', title: 'Requests in Farsi (Words & Phrases 21)', why: 'Polite and formal requests for the phone call.' },
  20: { id: 'pZOHFBgzp4o', title: 'Maybe or Definitely? 50 Everyday Examples', why: 'Hedging: شاید، فکر نکنم.' },
  21: { id: 'RqeMmp03Vm8', title: 'Idioms and Slang 09: Afarin, damet garm! Eyval!', why: 'Slang for the cousins mission.' },
  22: { id: 'njOtCUh7hyg', title: 'Saadi Shirazi: Persian Poetry with Translation', why: "Sa'di, for this week's poem.", also: { id: 'AWuFQBw2l7w', title: 'Hafez: Persian Poetry with Translation' } },
  23: { id: 'yh3jP6dLaW8', title: 'Persian Conversations 4: My Family', why: 'Talking about family, for the 3-minute story.' },
  24: { id: 'q-jvwJdqyX0', title: 'Persian Conversations 3: My Job', why: 'Explaining your work simply.' },
  25: { id: 'RO3WI-6Qx48', title: 'Persian Conversation: Listening & Reading Practice (A2–B1)', why: 'A long conversation at full speed for mock week.' },
  26: { id: 'UjwUzvL9Sco', title: 'Persian Conversations 7: best/worst/first/last experiences', why: 'Looking back over the year.' },
};

/** This week's pick for a London date (week 1's before the plan starts). */
export function episodeOn(date: string): (Episode & { week: number }) | undefined {
  const w = weekFor(date);
  if (!w) return undefined;
  const e = EPISODES[w.week.n];
  return e && { ...e, week: w.week.n };
}
