import { db, londonDate, recordMetric, setHabit, ulid, type CardRow, type ReviewRow } from '../../core/db';
import {
  FORMS, VERBS, cellId, conjugate, englishCue, formsOf, identify, parseCellId, personsOf, verbById, type Form, type Person, type Verb,
} from '../../core/fa/verbs';
import { key } from '../../core/fa';
import { fsrsNew, fsrsReview, type Grade } from '../../core/srs/fsrs';

/** Verb Ladder rules (docs/tools/02-verb-ladder.md). */
export const SLOW_MS = 2000;
export const UNLOCK_ACCURACY = 0.8;
export const UNLOCK_MEDIAN_MS = 1500;
export const UNLOCK_MIN_ANSWERS = 6;
export const SESSION_ITEMS = 30;
export const SESSION_MS = 5 * 60_000;
export const ACTIVE_VERBS = 30;

export type Mode = 'today' | 'ladder' | 'mixed' | 'contrast' | 'errors';

export interface Item {
  id: string; // cell id
  verb: Verb;
  form: Form;
  person: Person;
  cue: string;
  spoken: string;
  formal: string;
  variants: string[];
  rule: string;
}

export interface Answer { id: string; correct: boolean; ms: number; at: number }

export function makeItem(id: string): Item | undefined {
  const c = parseCellId(id);
  if (!c) return undefined;
  const conj = conjugate(c.verb, c.form, c.person);
  return { id, ...c, cue: englishCue(c.verb, c.form, c.person), ...conj, rule: '' };
}

// ---------- history ----------

export interface CellStats { n: number; right: number; medianMs: number; lastAt: number }

const median = (xs: number[]) => {
  if (!xs.length) return NaN;
  const s = [...xs].sort((a, b) => a - b);
  const m = s.length >> 1;
  return s.length % 2 ? s[m]! : (s[m - 1]! + s[m]!) / 2;
};
export { median };

export async function verbReviews(): Promise<ReviewRow[]> {
  return db.reviews.where('tool').equals('verb-ladder').sortBy('at');
}

export function statsByCell(reviews: ReviewRow[]): Map<string, CellStats> {
  const by = new Map<string, ReviewRow[]>();
  for (const r of reviews) by.set(r.cardId, [...(by.get(r.cardId) ?? []), r]);
  const out = new Map<string, CellStats>();
  for (const [id, rs] of by) {
    out.set(id, { n: rs.length, right: rs.filter((r) => r.rating >= 2).length, medianMs: median(rs.map((r) => r.elapsedMs)), lastAt: rs.at(-1)!.at });
  }
  return out;
}

// ---------- rungs ----------

export interface Rung { form: Form; answers: number; accuracy: number; medianMs: number; passed: boolean; need: string }

/** A rung is passed with ≥ 80% correct and median < 1.5 s over its last answers (all persons). */
export function rungStatus(verb: Verb, form: Form, reviews: ReviewRow[]): Rung {
  const ids = new Set(personsOf(form).map((p) => cellId(verb.id, form, p)));
  const recent = reviews.filter((r) => ids.has(r.cardId)).slice(-12);
  const answers = recent.length;
  const right = recent.filter((r) => r.rating >= 2);
  const accuracy = answers ? right.length / answers : 0;
  const medianMs = median(right.map((r) => r.elapsedMs));
  const passed = answers >= UNLOCK_MIN_ANSWERS && accuracy >= UNLOCK_ACCURACY && medianMs < UNLOCK_MEDIAN_MS;
  let need = '';
  if (!passed) {
    const fast = recent.filter((r) => r.rating >= 3).length;
    const target = Math.max(UNLOCK_MIN_ANSWERS, Math.ceil(answers * UNLOCK_ACCURACY));
    const more = Math.max(1, target - fast);
    need = `${more} more fast correct answer${more === 1 ? '' : 's'}`;
  }
  return { form, answers, accuracy, medianMs, passed, need };
}

/** Rungs open for a verb: every passed rung plus the first one not yet passed. */
export function openRungs(verb: Verb, reviews: ReviewRow[]): { open: Form[]; current: Rung; next?: Form } {
  const forms = formsOf(verb);
  const open: Form[] = [];
  for (const f of forms) {
    open.push(f);
    const st = rungStatus(verb, f, reviews);
    if (!st.passed) return { open, current: st, next: forms[forms.indexOf(f) + 1] };
  }
  const last = forms.at(-1)!;
  return { open, current: rungStatus(verb, last, reviews) };
}

/** The 30 most frequent verbs (light verbs first). Compounds join once their light verb is active. */
export function activeVerbs(): Verb[] {
  return [...VERBS].sort((a, b) => a.rank - b.rank).slice(0, ACTIVE_VERBS);
}

// ---------- building a session ----------

function shuffle<T>(xs: T[], rnd = Math.random): T[] {
  const a = [...xs];
  for (let i = a.length - 1; i > 0; i--) {
    const j = Math.floor(rnd() * (i + 1));
    [a[i], a[j]] = [a[j]!, a[i]!];
  }
  return a;
}

/** All cells the learner may see now: open rungs of active verbs. */
export function openCells(reviews: ReviewRow[], verbs = activeVerbs()): string[] {
  return verbs.flatMap((v) => openRungs(v, reviews).open.flatMap((f) => personsOf(f).map((p) => cellId(v.id, f, p))));
}

/**
 * Mixed: 60% due, 25% weak (lowest accuracy × slowest), 15% new, from open cells.
 * The verb with the most progress is not favoured: weak cells come from anywhere.
 */
export async function buildMixed(now = Date.now(), n = SESSION_ITEMS, rnd = Math.random): Promise<string[]> {
  const reviews = await verbReviews();
  const stats = statsByCell(reviews);
  const open = openCells(reviews);
  const cards = new Map((await db.cards.where('kind').equals('verb-form').toArray()).map((c) => [c.id, c]));
  const due = shuffle(open.filter((id) => cards.has(id) && cards.get(id)!.fsrs.due <= now), rnd);
  const weak = open.filter((id) => stats.has(id)).sort((a, b) => weakness(stats.get(b)!) - weakness(stats.get(a)!));
  const fresh = open.filter((id) => !cards.has(id));
  const out: string[] = [];
  const take = (from: string[], k: number) => { for (const id of from) { if (out.length >= n || k <= 0) break; if (!out.includes(id)) { out.push(id); k--; } } };
  take(due, Math.round(n * 0.6));
  take(weak, Math.round(n * 0.25));
  take(fresh, n - out.length);
  // Short of material (early days): top up with new cells, then anything open.
  take(fresh, n - out.length);
  take(shuffle(open, rnd), n - out.length);
  return shuffle(out, rnd);
}

function weakness(s: CellStats): number {
  const acc = s.n ? s.right / s.n : 0;
  return (1 - acc) * 2 + Math.min(s.medianMs, 5000) / 5000;
}

/** Ladder: one verb, its current rung (all persons), then a review of the rung below. */
export async function buildLadder(verbId: string, rnd = Math.random): Promise<string[]> {
  const verb = verbById(verbId);
  if (!verb) return [];
  const reviews = await verbReviews();
  const { open } = openRungs(verb, reviews);
  const current = open.at(-1)!;
  const below = open.at(-2);
  const cells = personsOf(current).map((p) => cellId(verb.id, current, p));
  const again = shuffle(personsOf(current).map((p) => cellId(verb.id, current, p)), rnd);
  const prev = below ? shuffle(personsOf(below).map((p) => cellId(verb.id, below, p)), rnd).slice(0, 4) : [];
  return [...cells, ...again, ...prev];
}

/** Pairs heritage speakers confuse (spec: Contrast). */
export const CONTRASTS: [Form, Form][] = [['present', 'subjunctive'], ['past', 'presPerfect'], ['imperfect', 'pastProg'], ['past', 'pastPerfect']];

export async function buildContrast(n = 20, rnd = Math.random): Promise<string[]> {
  const out: string[] = [];
  const verbs = activeVerbs();
  for (let k = 0; out.length < n && k < 200; k++) {
    const [a, b] = CONTRASTS[Math.floor(rnd() * CONTRASTS.length)]!;
    const v = verbs[Math.floor(rnd() * Math.min(12, verbs.length))]!;
    const forms = formsOf(v);
    if (!forms.includes(a) || !forms.includes(b)) continue;
    const p = (['1s', '2s', '3s', '1p', '3p'] as Person[])[Math.floor(rnd() * 5)]!;
    for (const id of shuffle([cellId(v.id, a, p), cellId(v.id, b, p)], rnd)) if (!out.includes(id)) out.push(id);
  }
  return out.slice(0, n);
}

/** Error replay: verb errors from Debrief and Daftar, as the cell of the right form. */
export async function buildErrorReplay(n = SESSION_ITEMS): Promise<{ ids: string[]; unmatched: number }> {
  const errors = (await db.errors.orderBy('at').reverse().toArray()).filter((e) => e.type.startsWith('verb.') && !e.retiredAt);
  const ids: string[] = [];
  let unmatched = 0;
  for (const e of errors) {
    // The changed words are the verb that was wrong: «می‌خوام می‌رم» → «می‌خوام برم» is برم.
    const wrongKeys = new Set(key(e.wrong).split(/\s+/));
    const changed = key(e.right).split(/\s+/).filter((w) => !wrongKeys.has(w)).join(' ');
    const hit = (changed && identify(changed)) || identify(e.right);
    if (!hit) { unmatched++; continue; }
    const id = cellId(hit.verb.id, hit.form, hit.person);
    if (!ids.includes(id)) ids.push(id);
    if (ids.length >= n) break;
  }
  return { ids, unmatched };
}

export async function buildSession(mode: Mode, verbId?: string): Promise<string[]> {
  if (mode === 'ladder' && verbId) return buildLadder(verbId);
  if (mode === 'contrast') return buildContrast();
  if (mode === 'errors') {
    const { ids } = await buildErrorReplay();
    return ids.length >= 10 ? ids : [...ids, ...(await buildMixed(Date.now(), SESSION_ITEMS - ids.length))];
  }
  if (mode === 'today') {
    // Today's ladder: error replays first, then the mix.
    const { ids } = await buildErrorReplay(6);
    const mixed = await buildMixed(Date.now(), SESSION_ITEMS - ids.length);
    return [...ids, ...mixed.filter((x) => !ids.includes(x))];
  }
  return buildMixed();
}

// ---------- running a session ----------

/**
 * The queue never shows a cell more than twice, unless it was answered wrong
 * (then it comes back 3 items later). Acceptance criterion 3.
 */
export class Queue {
  private seen = new Map<string, number>();
  private wrong = new Set<string>();
  constructor(public items: string[]) {}
  next(): string | undefined {
    return this.items[0];
  }
  answer(id: string, correct: boolean): void {
    this.items.shift();
    this.seen.set(id, (this.seen.get(id) ?? 0) + 1);
    if (!correct) {
      this.wrong.add(id);
      this.items.splice(Math.min(3, this.items.length), 0, id);
    }
    // Drop extra copies beyond two unless the cell has been wrong.
    const count = new Map<string, number>(this.seen);
    this.items = this.items.filter((x) => {
      const c = (count.get(x) ?? 0) + 1;
      count.set(x, c);
      return c <= 2 || this.wrong.has(x);
    });
  }
  get left(): number { return this.items.length; }
}

export function gradeFor(correct: boolean, ms: number): Grade {
  if (!correct) return 1;
  return ms > SLOW_MS ? 2 : 3;
}

/**
 * Store one answer: create the cell's card lazily, review it with FSRS, log the review.
 * The Coach passes its own tool and grade: typed answers are slow by nature, so they don't count
 * toward the ladder's speed rungs, but a miss still brings the cell back sooner.
 */
export async function recordAnswer(id: string, correct: boolean, ms: number, now = Date.now(), opts: { tool?: 'verb-ladder' | 'verb-coach'; grade?: Grade } = {}): Promise<void> {
  const item = makeItem(id);
  if (!item) return;
  let card = await db.cards.get(id);
  if (!card) {
    card = {
      id, fa: item.spoken, en: item.cue, formal: item.formal, kind: 'verb-form', words: [], tags: ['verb-ladder', item.form],
      source: { tool: 'verb-ladder' }, fsrs: await fsrsNew(now), ladder: 'seen', useCount: 0, suspended: false, createdAt: now, updatedAt: now,
    } satisfies CardRow;
  }
  const grade = opts.grade ?? gradeFor(correct, ms);
  const before = card.fsrs;
  const fsrs = await fsrsReview(before, grade, now);
  await db.transaction('rw', db.cards, db.reviews, async () => {
    await db.cards.put({ ...card, fsrs, updatedAt: now });
    await db.reviews.add({
      id: ulid(now), cardId: id, at: now, rating: grade, elapsedMs: Math.round(ms),
      stateBefore: before.state, stability: fsrs.stability, difficulty: fsrs.difficulty, tool: opts.tool ?? 'verb-ladder',
    });
  });
}

export interface Summary { n: number; right: number; medianMs: number; slowOn?: Form; byForm: Partial<Record<Form, { n: number; right: number; medianMs: number }>> }

export function summarise(answers: Answer[]): Summary {
  const byForm: Summary['byForm'] = {};
  for (const f of FORMS) {
    const xs = answers.filter((a) => parseCellId(a.id)?.form === f);
    if (!xs.length) continue;
    byForm[f] = { n: xs.length, right: xs.filter((a) => a.correct).length, medianMs: median(xs.filter((a) => a.correct).map((a) => a.ms)) };
  }
  let slowOn: Form | undefined;
  let worst = 0;
  for (const [f, s] of Object.entries(byForm) as [Form, { n: number; right: number; medianMs: number }][]) {
    const score = (s.n - s.right) * 2000 + (Number.isFinite(s.medianMs) ? s.medianMs : 0);
    if (score > worst && (s.right < s.n || s.medianMs > UNLOCK_MEDIAN_MS)) { worst = score; slowOn = f; }
  }
  return {
    n: answers.length, right: answers.filter((a) => a.correct).length,
    medianMs: median(answers.filter((a) => a.correct).map((a) => a.ms)), slowOn, byForm,
  };
}

/** verbs.medianMs and verbs.accuracy, overall and per tense (metrics.md). */
export async function saveSession(answers: Answer[], now = Date.now()): Promise<Summary> {
  const s = summarise(answers);
  if (!s.n) return s;
  const opts = { tool: 'verb-ladder' as const, at: now };
  if (Number.isFinite(s.medianMs)) await recordMetric('verbs.medianMs', s.medianMs, opts);
  await recordMetric('verbs.accuracy', s.right / s.n, opts);
  for (const [form, f] of Object.entries(s.byForm)) {
    if (Number.isFinite(f.medianMs)) await recordMetric('verbs.medianMs', f.medianMs, { ...opts, tags: { form } });
    await recordMetric('verbs.accuracy', f.right / f.n, { ...opts, tags: { form } });
  }
  if (s.n >= 15) await setHabit(2, true, londonDate(now));
  return s;
}
