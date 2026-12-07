import { z } from 'zod';
import { db, ulid, type CardRow, type GlossRow, type Settings, type ToolSlug } from '../db';
import { key, normalise, spokenKeys, tokenise, type Lex } from '../fa';
import { parse } from '../claude/client';
import { existingKeys, newFsrs } from '../srs/cards';
import { candidates, isKnown } from '../srs/vocab';
import { loadGlossary } from '../srs/p1000';

/**
 * The Popup Reader core (docs/tools/14-popup-reader.md), shared by Popup Reader and Graded Reader:
 * a text split into tappable words, how well each is known, and glosses looked up cheapest first
 * (cache → Persian 1000 glossary → one batched Haiku call).
 */

export type WordState = 'known' | 'seen' | 'unknown' | 'target';

export interface ReadWord { /** occurrence id: "<sentence>:<token>" */ id: string; text: string; key: string; state: WordState; sentence: number }
export interface ReadSentence { text: string; parts: (string | ReadWord)[] }
export interface ReadParagraph { sentences: ReadSentence[] }

export interface Classifier { known: Set<string>; seen: Set<string>; targets?: Set<string>; lex?: Lex }

/** How well a word is known. A formal word counts as known when its spoken form is (می‌گوید → می‌گه). */
export function wordState(k: string, text: string, c: Classifier): WordState {
  if (c.targets?.size && candidates(k).some((x) => c.targets!.has(x))) return 'target';
  if (isKnown(k, c.known)) return 'known';
  const sk = spokenKeys(text, c.lex);
  if (sk.length && sk.every((x) => isKnown(x, c.known))) return 'known';
  if (candidates(k).some((x) => c.seen.has(x))) return 'seen';
  return 'unknown';
}

/** Paragraphs → sentences → words, keeping every space and mark so the text renders exactly. */
export function layout(text: string, c: Classifier, sentenceBase = 0): { paragraphs: ReadParagraph[]; words: ReadWord[]; sentences: string[] } {
  const words: ReadWord[] = [];
  const sentences: string[] = [];
  const paragraphs = normalise(text).split(/\n\s*\n|\n/).filter((p) => p.trim()).map((p) => {
    const out: ReadSentence[] = [];
    // A sentence keeps its end mark and a closing quote («…داریم.»); the space after it stays with it.
    for (const m of p.trim().matchAll(/[^.!?؟…]+[.!?؟…]*[»"]?\s*/g)) {
      const s = m[0];
      const si = sentenceBase + sentences.length;
      sentences.push(s.trim());
      const parts: ReadSentence['parts'] = [];
      let last = 0;
      tokenise(s).forEach((t, ti) => {
        if (t.start > last) parts.push(s.slice(last, t.start));
        if (t.isPersian && !t.isNumber) {
          const w: ReadWord = { id: `${si}:${ti}`, text: t.text, key: t.key, state: wordState(t.key, t.text, c), sentence: si };
          words.push(w);
          parts.push(w);
        } else parts.push(t.text);
        last = t.end;
      });
      if (last < s.length) parts.push(s.slice(last));
      out.push({ text: s.trim(), parts });
    }
    return { sentences: out };
  });
  return { paragraphs, words, sentences };
}

/** Share of running words known (or targets), 0–1. */
export function knownShare(words: ReadWord[]): number {
  return words.length ? words.filter((w) => w.state === 'known' || w.state === 'target').length / words.length : 1;
}

// ---------- glosses ----------

export interface Gloss {
  gloss: string; vowelled?: string; tr?: string; lemma?: string; ezafe?: boolean; note?: string;
  /** Where it came from: the cache, Persian 1000's glossary (meaning only), or Claude just now. */
  from: 'cache' | 'glossary' | 'claude';
}

export const GlossOut = z.object({
  words: z.array(z.object({
    i: z.number().int().describe('The word number given'),
    gloss: z.string().describe('Meaning in this context, at most 6 words, English'),
    vowelled: z.string().describe('The word with short vowels marked (harakat)'),
    tr: z.string().describe('Finglish, Persian 1000 style'),
    lemma: z.string().describe('Dictionary form; infinitive for verbs'),
    ezafe: z.boolean().describe('Takes an ezafe in this sentence'),
    note: z.string().optional().describe('Only if useful for a reader who knows Arabic'),
  })),
});
export type GlossOut = z.infer<typeof GlossOut>;

export const GLOSS_SYSTEM = `You gloss Persian words for a heritage learner who reads the script through Arabic.
For each numbered word, using its sentence: give its meaning in this context (at most 6 words), the word with short vowels marked, Finglish in Persian 1000 style (aa for long ā, oo for ū, kh, gh, sh, ch, zh; ezafe as -e or -ye), its lemma (infinitive for verbs), whether it takes an ezafe in this sentence, and a note only if useful for a reader who knows Arabic (a different pronunciation, such as ض = z and و = v, or a different meaning in Persian).
Return one entry per given word, with i matching its number. Use Persian ی and ک.`;

export const SentenceOut = z.object({
  en: z.string().describe('Natural English translation'),
  spoken: z.string().describe('How a Tehrani would say it; the same text if it is already spoken'),
  formal: z.string().describe('Standard written Persian; the same text if it is already formal'),
  tr: z.string().describe('Finglish of the spoken version, with vowels'),
});
export type SentenceOut = z.infer<typeof SentenceOut>;

export const SENTENCE_SYSTEM = `Translate the Persian sentence in <sentence> for a heritage learner. Give a natural English translation, the sentence as a Tehrani would say it (spoken register as written in chats: می‌خوام، نمی‌دونم، اینو), the sentence in standard written Persian, and Finglish of the spoken version with vowels. Change as little as possible between versions and never correct the original. Use Persian ی and ک and half-spaces.`;

export async function cachedGloss(k: string): Promise<GlossRow | undefined> {
  return db.glosses.get(k);
}

/** Cheapest first: cached full gloss, then the glossary's meaning (by the word or its stem). */
export async function localGloss(w: { key: string }): Promise<Gloss | undefined> {
  const row = await db.glosses.get(w.key);
  if (row) return { gloss: row.gloss, vowelled: row.vowelled, tr: row.tr, lemma: row.lemma, ...(row.note ? { note: row.note } : {}), from: 'cache' };
  const gl = await loadGlossary().catch(() => ({} as Record<string, string>));
  for (const c of candidates(w.key)) if (gl[c]) return { gloss: gl[c]!, ...(c !== w.key ? { lemma: c } : {}), from: 'glossary' };
  return undefined;
}

export function glossInput(items: { i: number; word: string; sentence: string }[]): string {
  const sentences = [...new Set(items.map((x) => x.sentence))];
  return [
    '<sentences>', ...sentences.map((s, n) => `${n}. ${s}`), '</sentences>',
    '<words>', ...items.map((x) => `${x.i}. ${x.word} (sentence ${sentences.indexOf(x.sentence)})`), '</words>',
  ].join('\n');
}

async function store(words: { key: string; form: string }[], out: GlossOut, now = Date.now()): Promise<Map<number, Gloss>> {
  const res = new Map<number, Gloss>();
  const rows: GlossRow[] = [];
  for (const g of out.words) {
    const w = words[g.i];
    if (!w) continue;
    res.set(g.i, { gloss: g.gloss, vowelled: g.vowelled, tr: g.tr, lemma: g.lemma, ezafe: g.ezafe, ...(g.note ? { note: g.note } : {}), from: 'claude' });
    rows.push({ key: w.key, form: w.form, gloss: g.gloss, vowelled: g.vowelled, tr: g.tr, lemma: g.lemma, ...(g.note ? { note: g.note } : {}), at: now });
  }
  await db.glosses.bulkPut(rows);
  return res;
}

/** At most this many words in one prefetch: a 500-word text has far fewer unknown forms. */
export const PREFETCH_MAX = 150;

/**
 * When a text opens: gloss every unknown word that has no cached gloss in ONE batched call, in
 * the background, so taps are instant. Returns glosses (with ezafe) by occurrence id.
 */
export async function prefetch(words: ReadWord[], sentences: string[], settings: Settings, tool: ToolSlug): Promise<Record<string, Gloss>> {
  const seen = new Set<string>();
  const need: ReadWord[] = [];
  for (const w of words) {
    if (w.state === 'known' || seen.has(w.key)) continue;
    seen.add(w.key);
    if (await db.glosses.get(w.key)) continue;
    need.push(w);
  }
  if (!need.length || !settings.keys.anthropic) return {};
  const batch = need.slice(0, PREFETCH_MAX);
  const r = await parse({
    route: 'gloss', tool, settings, system: GLOSS_SYSTEM, schema: GlossOut, maxTokens: 12_000,
    input: glossInput(batch.map((w, i) => ({ i, word: w.text, sentence: sentences[w.sentence] ?? '' }))),
  });
  const got = await store(batch.map((w) => ({ key: w.key, form: w.text })), r.data);
  const out: Record<string, Gloss> = {};
  batch.forEach((w, i) => { const g = got.get(i); if (g) out[w.id] = g; });
  return out;
}

/** One word, now (a tap on a word the prefetch didn't cover). */
export async function lookupOne(w: ReadWord, sentence: string, settings: Settings, tool: ToolSlug): Promise<Gloss> {
  const r = await parse({ route: 'gloss', tool, settings, system: GLOSS_SYSTEM, schema: GlossOut, input: glossInput([{ i: 0, word: w.text, sentence }]) });
  const g = (await store([{ key: w.key, form: w.text }], r.data)).get(0);
  if (!g) throw new Error("Claude didn't gloss this word. Try again.");
  return g;
}

export async function translateSentence(sentence: string, settings: Settings, tool: ToolSlug): Promise<SentenceOut> {
  const r = await parse({ route: 'gloss', tool, settings, system: SENTENCE_SYSTEM, schema: SentenceOut, input: `<sentence>${normalise(sentence)}</sentence>`, maxTokens: 2000 });
  return r.data;
}

/** A sentence card with both registers, the source and the word the learner looked up. */
export function sentenceCard(s: SentenceOut & { original: string }, opts: { tool: ToolSlug; url?: string; title?: string; sessionId?: string; word?: { form: string; gloss?: string } }, now = Date.now()): CardRow {
  const spoken = normalise(s.spoken || s.original);
  const formal = normalise(s.formal || s.original);
  const card: CardRow = {
    id: `lab-${ulid(now)}`, fa: spoken, en: s.en, tr: s.tr, kind: 'sentence',
    words: opts.word ? [key(opts.word.form)] : [],
    source: { tool: opts.tool, at: now, ...(opts.sessionId ? { sessionId: opts.sessionId } : {}), ...(opts.url ? { url: opts.url } : {}), ...(opts.title ? { note: opts.title } : {}) },
    tags: [opts.tool, ...(opts.word ? [`cloze:${normalise(opts.word.form)}`] : [])],
    fsrs: newFsrs(now), ladder: 'new', useCount: 0, suspended: false, createdAt: now, updatedAt: now,
  };
  if (key(formal) !== key(spoken)) card.formal = formal;
  if (opts.word?.gloss) card.note = `${normalise(opts.word.form)} = ${opts.word.gloss}`;
  return card;
}

export async function saveSentenceCard(card: CardRow): Promise<'saved' | 'exists'> {
  if ((await existingKeys()).has(key(card.fa))) return 'exists';
  await db.cards.put(card);
  return 'saved';
}

/** Lookups per 100 running words (read.lookupsPer100). */
export function lookupsPer100(lookups: number, words: number): number {
  return words ? Math.round((1000 * lookups) / words) / 10 : 0;
}
