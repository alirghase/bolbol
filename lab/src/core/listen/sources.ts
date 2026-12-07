/**
 * Where to find native-speed Persian to listen to (Clip Miner's starter list). Links only:
 * Bolbol never copies or re-hosts anyone's audio (privacy-and-sharing.md). Search links are
 * used where a show has no single stable home, so a renamed feed doesn't break the list.
 */

export type Step = 'bridge' | 'native' | 'screen';

export interface ListenSource {
  name: string;
  fa?: string;
  kind: 'podcast' | 'youtube' | 'series' | 'film';
  step: Step;
  why: string;
  href: string;
}

const pod = (q: string) => `https://podcasts.apple.com/search?term=${encodeURIComponent(q)}`;
const yt = (q: string) => `https://www.youtube.com/results?search_query=${encodeURIComponent(q)}`;

export const STEPS: { id: Step; title: string; line: string }[] = [
  { id: 'bridge', title: 'Bridge', line: 'Slower, clear, made for learners. Use these in January and February.' },
  { id: 'native', title: 'Native podcasts', line: 'Real Tehrani speakers at full speed. From March.' },
  { id: 'screen', title: 'Series and films', line: 'Everyday Tehrani speech with faces. Drill a 90-second scene.' },
];

export const SOURCES: ListenSource[] = [
  { name: 'Chai and Conversation', kind: 'podcast', step: 'bridge', href: pod('Chai and Conversation'),
    why: 'Spoken Tehrani for learners, with the slow and normal versions of each phrase.' },
  { name: 'Learn Persian with Podgap', kind: 'podcast', step: 'bridge', href: pod('Podgap Persian'),
    why: 'Short episodes in colloquial Persian with interviews of native speakers.' },
  { name: 'Our Farsi', kind: 'podcast', step: 'bridge', href: pod('Our Farsi podcast'),
    why: 'Two hosts chatting in colloquial Persian about everyday topics.' },

  { name: 'Channel B', fa: 'چنل بی', kind: 'podcast', step: 'native', href: pod('ChannelB چنل بی'),
    why: 'True stories told in relaxed, spoken Tehrani. Great for narrow listening: one narrator, many episodes.' },
  { name: 'Radio Rah', fa: 'رادیو راه', kind: 'podcast', step: 'native', href: pod('رادیو راه'),
    why: 'One of the best-loved Persian podcasts: personal stories in a calm, clear voice.' },
  { name: 'Bplus', fa: 'بی‌پلاس', kind: 'podcast', step: 'native', href: pod('Bplus podcast'),
    why: 'Book summaries from the Channel B host. Leans a bit more formal: good for month 4 and later.' },
  { name: 'Digesttt', fa: 'دایجست', kind: 'podcast', step: 'native', href: pod('Digesttt podcast'),
    why: 'Popular Persian podcast on ideas and culture, conversational in tone.' },

  { name: 'A Separation', fa: 'جدایی نادر از سیمین', kind: 'film', step: 'screen', href: yt('جدایی نادر از سیمین'),
    why: "Asghar Farhadi's film: fast, natural, middle-class Tehrani arguments. Watch it where it's legally streamed." },
  { name: 'About Elly', fa: 'درباره الی', kind: 'film', step: 'screen', href: yt('درباره الی'),
    why: 'Friends on a weekend trip: overlapping, casual Tehrani talk.' },
  { name: 'Pavarchin', fa: 'پاورچین', kind: 'series', step: 'screen', href: yt('سریال پاورچین'),
    why: 'Classic Tehran sitcom from the early 2000s. Short scenes, everyday speech, lots of repetition.' },
  { name: 'Paytakht', fa: 'پایتخت', kind: 'series', step: 'screen', href: yt('سریال پایتخت'),
    why: 'Hugely popular family comedy. Some characters speak with a Mazandarani accent, so start with the Tehran scenes.' },
  { name: 'Shahrzad', fa: 'شهرزاد', kind: 'series', step: 'screen', href: yt('سریال شهرزاد'),
    why: 'Period drama set in 1950s Tehran. Slower and a little more literary: good for formal Persian from April.' },
];
