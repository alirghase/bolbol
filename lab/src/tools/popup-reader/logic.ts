import { db, londonDate, recordMetric, setHabit, ulid, type SessionRow, type Settings } from '../../core/db';
import { normalise, registerScore, tokenise } from '../../core/fa';
import { layout, lookupsPer100, prefetch, type Classifier, type Gloss } from '../../core/read';

/**
 * Popup Reader (docs/tools/14-popup-reader.md): paste any Persian, tap any word. The text and the
 * glosses stay on this device; only unknown words and their sentences go to Claude.
 */

export interface PopupState {
  contentId: string;
  title: string;
  url?: string;
  /** Occurrence ids tapped, once each. */
  lookups: string[];
  /** Glosses from the one prefetch call, by occurrence id (ezafe is per occurrence). */
  glosses: Record<string, Gloss>;
  prefetched: boolean;
  openedAt: number;
  doneAt?: number;
  words: number;
  costUsd: number;
}

export const st = (s: SessionRow) => s.analysis as PopupState;

export function checkText(text: string): string | undefined {
  if (tokenise(text).filter((t) => t.isPersian).length < 3) return 'Paste some Persian first: a news paragraph, a post, a page.';
  return undefined;
}

export async function createRead(input: { text: string; title?: string; url?: string }, now = Date.now()): Promise<SessionRow> {
  const text = normalise(input.text.trim());
  const id = ulid(now);
  const title = input.title?.trim() || text.slice(0, 40);
  const url = input.url?.trim() || undefined;
  const register = registerScore(text).suggest === 'toSpoken' ? 'formal' : 'spoken';
  await db.content.put({ id, kind: 'article', title, register, text, status: 'started', ...(url ? { url } : {}) });
  const words = tokenise(text).filter((t) => t.isPersian && !t.isNumber).length;
  const state: PopupState = { contentId: id, title, lookups: [], glosses: {}, prefetched: false, openedAt: now, words, costUsd: 0, ...(url ? { url } : {}) };
  const row: SessionRow = { id, tool: 'popup-reader', startedAt: now, status: 'captured', input: id, analysis: state, wordCount: words, updatedAt: now };
  await db.sessions.put(row);
  return row;
}

async function put(s: SessionRow, next: PopupState, status?: SessionRow['status']): Promise<SessionRow> {
  const row: SessionRow = { ...s, analysis: next, status: status ?? s.status, updatedAt: Date.now() };
  await db.sessions.put(row);
  return row;
}

export async function textOf(s: SessionRow): Promise<string> {
  return (await db.content.get(st(s).contentId))?.text ?? '';
}

/** At most one prefetch per text (AC 2): the flag is saved before the call so a reload doesn't repeat it. */
export async function prefetchOnce(s: SessionRow, text: string, c: Classifier, settings: Settings): Promise<SessionRow> {
  const cur = st(s);
  if (cur.prefetched || !settings.keys.anthropic) return s;
  let row = await put(s, { ...cur, prefetched: true });
  const { words, sentences } = layout(text, c);
  try {
    const glosses = await prefetch(words, sentences, settings, 'popup-reader');
    row = await put(row, { ...st(row), glosses: { ...st(row).glosses, ...glosses } });
  } catch {
    // Taps still work one by one; the prefetch is only a speed-up.
  }
  return row;
}

export async function addLookup(s: SessionRow, id: string): Promise<SessionRow> {
  const cur = st(s);
  if (cur.lookups.includes(id)) return s;
  return put(s, { ...cur, lookups: [...cur.lookups, id] });
}

/** Finish: lookups per 100 words, reading speed, and habit 8. */
export async function finishRead(s: SessionRow, now = Date.now()): Promise<SessionRow> {
  const cur = st(s);
  const minutes = Math.max(0.5, (now - cur.openedAt) / 60_000);
  const per100 = lookupsPer100(cur.lookups.length, cur.words);
  await recordMetric('read.lookupsPer100', per100, { tool: 'popup-reader', sessionId: s.id, at: now });
  await recordMetric('read.words', cur.words, { tool: 'popup-reader', sessionId: s.id, at: now });
  // Intensive reading is slow on purpose; cap the time so a tab left open doesn't skew the speed.
  if (minutes < 60) await recordMetric('read.wpm', Math.round(cur.words / minutes), { tool: 'popup-reader', sessionId: s.id, at: now });
  await db.content.update(cur.contentId, { status: 'done' });
  await setHabit(8, true, londonDate(now));
  return put(s, { ...cur, doneAt: now }, 'done');
}

export async function popupSessions(): Promise<SessionRow[]> {
  return db.sessions.where('tool').equals('popup-reader').reverse().sortBy('startedAt');
}

/** A short formal text written for this app (not copied), to try the reader on first run. */
export const SAMPLE = `باران‌های پاییزی امسال زودتر از همیشه به تهران رسید. صبح دیروز بسیاری از شهروندان با چتر از خانه بیرون آمدند و ترافیک خیابان‌های مرکزی شهر سنگین‌تر از روزهای عادی بود.
به گفته‌ی کارشناسان هواشناسی، این بارش‌ها تا پایان هفته ادامه خواهد داشت. آن‌ها می‌گویند هوای پاک بعد از باران فرصت خوبی برای پیاده‌روی در پارک‌های شهر است.`;
