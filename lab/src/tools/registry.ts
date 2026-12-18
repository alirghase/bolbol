import type { ToolSlug } from '../core/db/types';

/**
 * Every brick of Bolbol, built or not. The portal shows them all so you can see what's coming;
 * a tool flips to 'ready' in the PR that builds it (privacy-and-sharing.md, feature flags).
 */
/** Where a tool sits inside Practice (and Progress for the dashboard). */
export type Section = 'study' | 'speak' | 'listen' | 'progress';
/** The bottom bar: three tabs, Today first (decisions.md, D-21). */
export type Tab = 'today' | 'practice' | 'me';
export type Status = 'ready' | 'next' | 'planned';

export interface ToolInfo {
  slug: ToolSlug | 'phrases';
  name: string;
  fa?: string;
  icon: string;
  tab: Section;
  habit?: number;
  status: Status;
  /** Kept in the code but never listed (the learner asked, 18 Dec: the tutor is the teacher). */
  hidden?: boolean;
  phase: string;
  blurb: string;
  metric?: string;
  spec?: string; // path under docs/tools/
  href?: string; // external route (the Persian 1000 phrase screen lives at phrases/)
}

export const REPO_URL = 'https://github.com/alirghase/bolbol';

export const TOOLS: ToolInfo[] = [
  // Study
  { slug: 'phrases', name: 'Phrase deck', fa: 'جمله‌ها', icon: '🃏', tab: 'study', habit: 2, status: 'ready', phase: 'Live',
    blurb: 'Say each phrase out loud, then grade yourself. Over 2,000 everyday phrases, plus 100 new every Sunday.', href: 'phrases/' },
  { slug: 'verb-ladder', name: 'Verbs in sentences', fa: 'فعل تو جمله', icon: '🪜', tab: 'study', habit: 2, status: 'ready', phase: 'Phase 1',
    blurb: 'The Coach: verbs inside real sentences, one at a time, with the rule when you miss. Also the old fast conjugation ladder.', metric: 'Median answer time', spec: '02-verb-ladder.md' },
  { slug: 'dictation', name: 'Dictation Trainer', icon: '⌨️', tab: 'study', habit: 7, status: 'planned', phase: 'Phase 3',
    blurb: 'Hear it, type it, see a character diff.', metric: 'Character error rate', spec: '10-dictation-trainer.md' },

  // Speak & write
  { slug: 'exam', name: 'Monthly test', fa: 'آزمون ماهانه', icon: '📋', tab: 'progress', status: 'ready', phase: 'Plan',
    blurb: 'The exam on the 9th, with Sara as examiner: six speaking tasks and one writing task on unseen prompts, each marked twice on the five criteria.',
    metric: 'Speaking score (0–5)', spec: '20-monthly-test.md' },
  { slug: 'transcribe-test', name: 'Transcription test', icon: '🎙️', tab: 'progress', status: 'ready', phase: 'Phase 1',
    blurb: 'Try each speech-to-text service on your own recordings and pick the one that hears colloquial Persian best.' },
  { slug: 'prep', name: 'Session Prep', icon: '📝', tab: 'speak', habit: 5, status: 'planned', phase: 'Phase 2',
    blurb: 'A 5-minute prep card before every friend session.', metric: 'Planned items used', spec: '06-session-prep.md' },
  { slug: 'debrief', name: 'Conversation Debrief', icon: '🗣️', tab: 'speak', habit: 5, status: 'ready', phase: 'Phase 1',
    blurb: 'Paste a chat with your friend, or tell a call back afterwards: your fixes, the Persian for your English gaps, and cards.', metric: 'Errors per 100 words', spec: '01-conversation-debrief.md' },
  { slug: 'daftar', name: 'Daftar', fa: 'دفتر', icon: '📓', tab: 'speak', habit: 7, status: 'ready', phase: 'Phase 1',
    blurb: 'Bedtime journal: mechanical fixes, Claude corrections, spoken and formal rewrites, then rewrite from memory.', metric: 'Written errors per 100 words', spec: '03-daftar.md' },
  { slug: 'sara', name: 'Talk with Sara', fa: 'سارا', icon: '💬', tab: 'speak', habit: 5, status: 'ready', phase: 'Phase 4',
    blurb: 'Talk back and forth with Sara, a Tehrani friend. Stuck? She gives you the Persian and has you say it. Voice or typed.', metric: 'Minutes spoken', spec: '11-sara-voice.md' },
  { slug: 'say-it', name: 'Say It Fast', fa: 'سریع بگو', icon: '⚡', tab: 'speak', habit: 5, status: 'ready', phase: 'Game',
    blurb: 'A 60-second voice game: see an English line, say it in spoken Tehrani out loud. Points, speed bonus and streaks; misses come back.', metric: 'Score per round', spec: '21-say-it-fast.md' },
  { slug: 'mirror', name: 'Fluency Mirror', icon: '🪞', tab: 'speak', habit: 4, status: 'ready', phase: 'Phase 1',
    blurb: 'Monologue and 4-3-2 recorder with words per minute, pauses and 3 fixes.', metric: 'Words per minute', spec: '05-fluency-mirror.md' },
  { slug: 'shadow', name: 'Shadow Coach', icon: '👥', tab: 'speak', habit: 4, status: 'planned', phase: 'Phase 4',
    blurb: 'Loop a clip, shadow it, see skipped or wrong words.', metric: 'Shadow accuracy', spec: '12-shadow-coach.md' },

  // Listen & read
  { slug: 'mine', name: 'Sentence mining', icon: '⛏️', tab: 'listen', habit: 8, status: 'ready', phase: 'Phase 1',
    blurb: 'Paste Persian you came across; keep the sentences with one new word and review them as cloze cards.', metric: 'Sentences mined, words known', spec: '19-sentence-mining.md' },
  { slug: 'majid', name: 'Majid Companion', icon: '📺', tab: 'listen', habit: 1, status: 'planned', hidden: true, phase: 'Phase 5',
    blurb: 'Watch a lesson and mine a line at a timestamp.', metric: 'Sentences mined per video', spec: '16-majid-companion.md' },
  { slug: 'clip-miner', name: 'Clip Miner', icon: '⛏️', tab: 'listen', habit: 6, status: 'ready', phase: 'Phase 2',
    blurb: 'Any Persian audio you have (a podcast, a voice note, a scene): pick 90 seconds, type what you hear, see what you missed.', metric: 'Listening word error rate', spec: '07-clip-miner.md' },
  { slug: 'coverage', name: 'Coverage Meter', icon: '📏', tab: 'listen', habit: 6, status: 'planned', phase: 'Phase 2',
    blurb: 'How much of a transcript you already know; finds audio in the 95–98% band.', metric: 'Time in band', spec: '08-coverage-meter.md' },
  { slug: 'listening', name: 'Graded Listening', icon: '🎧', tab: 'listen', habit: 6, status: 'ready', phase: 'Phase 5',
    blurb: 'Two Tehranis talk at your level in natural Persian voices: listen with no text, answer 3 questions, then drill it.', metric: 'Comprehension', spec: '15-graded-listening.md' },
  { slug: 'reader', name: 'Graded Reader', fa: 'داستان', icon: '📖', tab: 'listen', habit: 8, status: 'ready', phase: 'Phase 3',
    blurb: 'Short stories where 95% of the words are ones you know, in Tehrani and in written Persian, paragraph by paragraph.', metric: 'Lookups per 100 words', spec: '09-graded-reader.md' },
  { slug: 'popup-reader', name: 'Popup Reader', fa: 'خواندن با کمک', icon: '🔎', tab: 'listen', habit: 8, status: 'ready', phase: 'Phase 5',
    blurb: 'Paste any Persian and tap a word: its meaning here, vowels, ezafe, parts and the spoken form.', metric: 'Lookups per 100 words', spec: '14-popup-reader.md' },
  { slug: 'news', name: 'News Simplifier', icon: '📰', tab: 'listen', habit: 8, status: 'planned', phase: 'Phase 5',
    blurb: 'Daily news rewritten at A2 and B1, linking to the original.', metric: 'Known-word share of news', spec: '18-news-simplifier.md' },
  { slug: 'register', name: 'Register Switcher', fa: 'محاوره و نوشتار', icon: '🔁', tab: 'listen', habit: 7, status: 'ready', phase: 'Phase 5',
    blurb: 'Spoken Tehrani ⇄ written Persian, every change explained, and a flip-it-yourself drill.', metric: 'Flips right', spec: '17-register-switcher.md' },

  // Today / progress
  { slug: 'use-it', name: 'Use-It Tracker', icon: '🎯', tab: 'speak', habit: 3, status: 'ready', phase: 'Phase 1',
    blurb: '3 phrases of the day, ticked off when you really use them.', metric: 'Active phrases', spec: '04-use-it-tracker.md' },
  { slug: 'dashboard', name: 'Error Dashboard', icon: '📊', tab: 'progress', status: 'planned', phase: 'Phase 4',
    blurb: 'Errors by type over time and the Sunday review.', metric: 'Errors per 100 words', spec: '13-error-dashboard.md' },
];

/**
 * The three modes on Today (B3, 18 Dec 2026): chunks, verbs inside sentences, and talking. The tutor
 * in the chat does the planning and marking; everything else waits under More.
 */
export const MODES: { id: string; name: string; fa: string; icon: string; href: string; line: string }[] = [
  { id: 'phrases', name: 'Phrases', fa: 'جمله‌ها', icon: 'phrases', href: 'phrases/', line: 'Everyday Persian in whole chunks. Say each one out loud, then grade yourself.' },
  { id: 'verbs', name: 'Verbs in sentences', fa: 'فعل تو جمله', icon: 'verb-ladder', href: '#/tool/verb-ladder/coach', line: 'One real sentence at a time: fill the verb, say the whole line, get the rule when you miss.' },
  { id: 'sara', name: 'Talk with Sara', fa: 'سارا', icon: 'sara', href: '#/tool/sara', line: 'A friend from Tehran. You talk, she talks back, in Persian. Stuck? She gives you the words.' },
];

export const TABS: { id: Tab; label: string; icon: string; title: string; fa: string }[] = [
  { id: 'today', label: 'Today', icon: '☀️', title: 'Today', fa: 'امروز' },
  { id: 'practice', label: 'More', icon: '🎯', title: 'More', fa: 'بیشتر' },
  { id: 'me', label: 'Me', icon: '📈', title: 'Progress', fa: 'پیشرفت' },
];

export const SECTIONS: { id: Section; title: string; fa: string }[] = [
  { id: 'study', title: 'Remember', fa: 'مرور' },
  { id: 'speak', title: 'Speak & write', fa: 'حرف بزن' },
  { id: 'listen', title: 'Listen & read', fa: 'گوش کن' },
  { id: 'progress', title: 'Progress', fa: 'پیشرفت' },
];

/** The tab a tool's page belongs to (for the bottom bar). */
export const tabOf = (t: ToolInfo | undefined): Tab =>
  t?.slug === 'sara' || t?.slug === 'verb-ladder' ? 'today' : t?.tab === 'progress' ? 'me' : 'practice';

export function toolBySlug(slug: string): ToolInfo | undefined {
  return TOOLS.find((t) => t.slug === slug);
}

/** The 8 daily habits from the fluency plan, with the minimum that counts on a bad day. */
export interface Habit {
  n: 1 | 2 | 3 | 4 | 5 | 6 | 7 | 8;
  name: string;
  min: string;
  /** Tools that do this habit, first one built is the "Start" button. */
  tools: ToolInfo['slug'][];
  /** An outside link when no tool does it yet (originals only, never copies). */
  link?: { href: string; label: string };
}

export const HABITS: Habit[] = [
  { n: 1, name: 'Learn', min: "Tonight's agenda from your tutor", tools: [] },
  { n: 2, name: 'Memorise', min: 'Due reviews + 5 minutes of verbs', tools: ['phrases', 'verb-ladder'] },
  { n: 3, name: 'Use', min: "1 of today's 3 phrases, for real", tools: ['use-it'] },
  { n: 4, name: 'Speak', min: 'A 4-3-2 monologue', tools: ['mirror'] },
  { n: 5, name: 'Converse', min: 'A chat or call with your friend, or with Sara', tools: ['debrief', 'sara'] },
  { n: 6, name: 'Listen', min: '15 minutes with a transcript', tools: ['clip-miner', 'listening'] },
  { n: 7, name: 'Write', min: '3 sentences in the journal', tools: ['daftar'] },
  { n: 8, name: 'Read', min: 'One short story or news paragraph', tools: ['reader', 'mine'] },
];
