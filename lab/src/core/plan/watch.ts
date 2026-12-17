import { watchUrl } from './majid';

/**
 * Series and films to watch: a hand-checked list of Iranian shows that are free on YouTube from the
 * rights holders' or their distributors' own channels (checked 17 Dec 2026 from the UK: every link played,
 * subtitle tracks read from YouTube's own player data). Easiest first. Bolbol only links to the originals:
 * nothing is embedded, downloaded or copied (same rule as Majid, docs/tools/16-majid-companion.md).
 *
 * Subtitles: 'fa' = real Persian subtitles, 'fa-auto' = YouTube's machine Persian captions (useful but with
 * mistakes), 'en' = English subtitles.
 */

export type Subs = 'fa' | 'fa-auto' | 'en';

export interface WatchPick {
  title: string;
  /** Persian title, shown with <FaText>. */
  fa: string;
  /** The YouTube channel that uploads it. */
  channel: string;
  /** Episode 1 (or the one to start with). */
  start: string;
  /** All episodes, when the channel has a playlist. */
  playlist?: string;
  subs: Subs[];
  /** 1 easiest … 5 hardest, for a B1 listener. */
  level: 1 | 2 | 3 | 4 | 5;
  kind: 'learner' | 'interviews' | 'series' | 'film';
  length: string;
  why: string;
}

export const playlistUrl = (id: string) => `https://www.youtube.com/playlist?list=${id}`;
export const pickUrl = (p: WatchPick) => (p.playlist ? `${watchUrl(p.start)}&list=${p.playlist}` : watchUrl(p.start));

export const SUBS_LABEL: Record<Subs, string> = { fa: 'Persian subs', 'fa-auto': 'Auto Persian captions', en: 'English subs' };

export const WATCH: WatchPick[] = [
  {
    title: 'Natural Slow Persian Podcast', fa: 'پادکست فارسی', channel: 'Persian With Sohi', start: 'G4mEz1EocJE',
    subs: ['fa', 'en'], level: 1, kind: 'learner', length: '20–25 min episodes',
    why: 'Real Tehrani speech, a little slower, with proper Persian subtitles. Start with the cost-of-living episode, then any other.',
  },
  {
    title: 'Street interviews', fa: 'چه چیزی ایرانی‌ها رو خوشحال می‌کنه؟', channel: 'Life Goes On In Iran', start: 'RC7rZ8W7MSA',
    subs: ['fa', 'en'], level: 2, kind: 'interviews', length: '6 min',
    why: 'Ordinary people in Iran answering one question at full street speed, with Persian subtitles. Short enough to replay twice.',
  },
  {
    title: 'Safa ba Khanevadeh', fa: 'صفا با خانواده', channel: 'Shahre Farang', start: 'hG1SxFK4E88', playlist: 'PLIjpzhpD-OSk_MELWJIOw_fqGO49JzPNC',
    subs: ['fa-auto'], level: 2, kind: 'series', length: '16 × 48 min',
    why: 'A new family sitcom: guests, food, relatives and rows at home. The everyday Persian you need with family.',
  },
  {
    title: 'Paytakht 6', fa: 'پایتخت', channel: 'Shahre Farang', start: 'h9TbOmx8jEc',
    subs: ['fa-auto'], level: 3, kind: 'series', length: '60 min episodes',
    why: "Iran's best-loved comedy. The jokes are visual, so you can follow the story; some characters have a northern accent.",
  },
  {
    title: 'Bamdad Khomar', fa: 'بامداد خمار', channel: 'SHEYDA', start: 'FPhWxWD9arE', playlist: 'PLHY2hywUNdRa6nxBmzdrXv84elHYzjZvT',
    subs: ['fa', 'en'], level: 3, kind: 'series', length: '28 × 55 min',
    why: 'Love story in old Tehran. The one full drama with real Persian subtitles. Older, politer Persian, so expect some formal lines.',
  },
  {
    title: 'Shish Mahe', fa: 'شیش‌ماهه', channel: 'Shahre Farang', start: 'VSxtWmx_xeE', playlist: 'PLIjpzhpD-OSloHYDj0XHYrZkb0OwyxlEf',
    subs: ['fa-auto'], level: 4, kind: 'series', length: '16 × 45 min',
    why: "Mehran Modiri's new comedy about a young Tehrani. Fast, slangy and current: the speech of people your age.",
  },
  {
    title: 'Marmoulak (The Lizard)', fa: 'مارمولک', channel: 'TPM - Top Persian Movies', start: 'yX4u3U5v5oU',
    subs: ['en'], level: 4, kind: 'film', length: '111 min film',
    why: 'A classic comedy film: a thief disguised as a cleric, so street slang meets formal speech. Good for a weekend.',
  },
  {
    title: 'Shahrzad', fa: 'شهرزاد', channel: 'SHEYDA', start: 'B2C_2VCzdd0', playlist: 'PLHY2hywUNdRZbMPoJp5Gc3MYmmyrSkjw8',
    subs: ['en'], level: 5, kind: 'series', length: '28 × 60 min',
    why: 'The great 1950s Tehran drama. Richer, more formal Persian. Use the English subtitles once, then rewatch scenes without.',
  },
];

/** The weekly routine shown with the list. */
export const WATCH_ROUTINE: string[] = [
  'Three times a week: one episode with Persian subtitles on (auto captions if that is all there is). Don\u2019t pause much the first time.',
  'The next day: rewatch one 2\u20133 minute scene you liked, first with no subtitles, then with them. Add 3 lines to your deck.',
  'Shadow one minute of that scene: play it at 0.75\u00d7 and speak along three times, then once at normal speed.',
  'Majid: this week\u2019s lesson from Today, then tell it back to Sara for 2 minutes.',
];
