import { ZWNJ } from './chars';
import { key, normalise } from './normalise';
import { tokenise, type Token } from './tokenise';
import { VERBS, conjugate, formsOf, personsOf, PERSONS, type Verb, type Form, type Person } from './verbs';

/**
 * Spoken ⇄ formal rules engine (persian.md §5, docs/tools/17-register-switcher.md).
 *
 * Token-level rules with context guards. Every change carries the id of the rule that made it,
 * so a screen can explain it. Anything uncertain (word order, «تو» as "in" or "you", «اون» as
 * "he" or "that" in odd places) is left alone for Claude rather than guessed.
 * Used by Register Switcher, Popup Reader (spoken form of a formal word) and Graded Reader
 * (formal words count as known when their spoken form is known).
 */

export type Direction = 'toFormal' | 'toSpoken';
export type Family = 'verb' | 'pronoun' | 'ra' | 'vocab' | 'copula' | 'prep' | 'plural';
export type RuleId =
  | 'stem.short' | 'd.e' | 'endings.in' | 'future' | 'an.un' | 'in.un' | 'ra.ro' | 'pron.suffix' | 'pron.clitic'
  | 'yek.ye' | 'ast.e' | 'prep.tu' | 'prep.ru' | 'vocab' | 'plural.a';

export interface RuleInfo { family: Family; title: string; rule: string; spoken: string; formal: string }

const z = (s: string) => s.replace(/_/g, ZWNJ);

/** One line per rule, with a spoken/formal example pair (shown on the rule card). */
export const RULES: Record<RuleId, RuleInfo> = {
  'stem.short': { family: 'verb', title: 'Short verb stems', rule: 'Many present stems shorten in speech: گوی → گ، رو → ر، شو → ش.', spoken: z('می_گم، می_رم، می_شه'), formal: z('می_گویم، می_روم، می_شود') },
  'd.e': { family: 'verb', title: '«ـد» → «ـه» for he/she', rule: 'The he/she ending of present verbs is «ـد» in writing and «ـه» in speech.', spoken: z('می_ره، داره'), formal: z('می_رود، دارد') },
  'endings.in': { family: 'verb', title: 'Person endings', rule: 'Written «ـید» and «ـند» are «ـین» and «ـن» in speech; «رفته‌ام» is «رفتم» or «رفته‌م».', spoken: z('می_رین، رفتن، رفته_م'), formal: z('می_روید، رفتند، رفته_ام') },
  future: { family: 'verb', title: 'Future with خواستن', rule: 'Written future «خواهم رفت» is just the present in speech.', spoken: z('فردا می_رم'), formal: 'فردا خواهم رفت' },
  'an.un': { family: 'vocab', title: '«ان» → «ون»', rule: 'In many everyday words, written «ان» is said «ون». It is a word list, not every «ان».', spoken: z('خونه، نون، نمی_دونم'), formal: z('خانه، نان، نمی_دانم') },
  'in.un': { family: 'pronoun', title: '«آن» → «اون»', rule: '«آن» (that, it) and «او» (he, she) are both «اون» in speech; «آن‌ها» is «اونا».', spoken: 'اون، اونجا، اونا', formal: z('آن، آنجا، آن_ها') },
  'ra.ro': { family: 'ra', title: '«را» → «رو» / «ـو»', rule: 'The object marker «را» is «رو» in speech, and joins short words as «ـو».', spoken: 'اینو، کتاب رو', formal: 'این را، کتاب را' },
  'pron.suffix': { family: 'pronoun', title: 'Clitic pronouns', rule: 'Speech joins a short pronoun to the preposition: به او → بهش، با من → باهام.', spoken: 'بهش، باهام، ازش', formal: 'به او، با من، از او' },
  'pron.clitic': { family: 'pronoun', title: '«مان، تان، شان» → «مون، تون، شون»', rule: 'Possessive endings «ـمان ـتان ـشان» are «ـمون ـتون ـشون» in speech.', spoken: z('خونه_مون، خودشون'), formal: z('خانه_مان، خودشان') },
  'yek.ye': { family: 'vocab', title: '«یک» → «یه»', rule: '«یک» (a, one) before a noun is «یه» in speech.', spoken: 'یه روز', formal: 'یک روز' },
  'ast.e': { family: 'copula', title: '«است» → «ـه»', rule: '"Is" is «است» in writing and a joined «ـه» in speech (after a vowel «ـست»).', spoken: z('خوبه، خسته_ست'), formal: 'خوب است، خسته است' },
  'prep.tu': { family: 'prep', title: '«در» → «تو»', rule: '"In" is «در» in writing and «تو» or «توی» in speech.', spoken: 'تو خونه', formal: 'در خانه' },
  'prep.ru': { family: 'prep', title: '«روی» → «رو»', rule: '"On" is «روی» in writing and often «رو» in speech.', spoken: 'رو میز', formal: 'روی میز' },
  vocab: { family: 'vocab', title: 'Everyday words', rule: 'Some words have a written partner: آره/بله، اگه/اگر، دیگه/دیگر، چی/چه.', spoken: 'آره، اگه، دیگه', formal: 'بله، اگر، دیگر' },
  'plural.a': { family: 'plural', title: 'Plural «ـها» → «ـا»', rule: 'After a consonant, plural «ـها» is often «ـا» in speech.', spoken: 'کتابا، دوستام', formal: z('کتاب_ها، دوستانم') },
};

export const FAMILY_LABEL: Record<Family, string> = {
  verb: 'Verb', pronoun: 'Pronoun', ra: 'را / رو', vocab: 'Word', copula: 'است', prep: 'Preposition', plural: 'Plural',
};

/** What the learner already knows, so guards can check that a stem is a real word. */
export interface Lex { has(k: string): boolean; gloss?(k: string): string | undefined }
const NO_LEX: Lex = { has: () => false };

/** One run of the output: unchanged text, or a change with the rules that made it. */
export interface Piece { text: string; from?: string; rules?: RuleId[] }
export interface Change { from: string; to: string; rules: RuleId[] }
export interface Converted { text: string; pieces: Piece[]; changes: Change[] }

// ---------- word lists ----------

/** [spoken, formal, rule, one-way]. 'f' = only spoken→formal, 's' = only formal→spoken. */
type Pair = [string, string, RuleId, ('f' | 's')?];
const PAIRS: Pair[] = [
  // «ان» → «ون»: a list, never a blanket rule (باران is often باران, ایران is ایران).
  ...([
    ['خونه', 'خانه'], ['نون', 'نان'], ['تهرون', 'تهران'], ['زبون', 'زبان'], ['جون', 'جان'], ['ارزون', 'ارزان'], ['گرون', 'گران'],
    ['آسون', 'آسان'], ['خیابون', 'خیابان'], ['بارون', 'باران'], ['دندون', 'دندان'], ['مهمون', 'مهمان'], ['آسمون', 'آسمان'],
    ['همون', 'همان'], ['کدوم', 'کدام'], ['تموم', 'تمام'], ['تابستون', 'تابستان'], ['زمستون', 'زمستان'], ['بیمارستون', 'بیمارستان'],
    ['میدون', 'میدان'], ['مهربون', 'مهربان'], ['نگرون', 'نگران'], ['حیوون', 'حیوان'], ['جوون', 'جوان'], ['داستون', 'داستان', 'f'],
    ['همونجا', z('همان_جا')], ['همونطور', z('همان_طور')], ['ایرونی', 'ایرانی', 'f'], ['قلیون', 'قلیان'], ['کتابخونه', z('کتاب_خانه')],
    ['آشپزخونه', z('آشپز_خانه')], ['دبیرستون', 'دبیرستان', 'f'], ['امتحون', 'امتحان'], ['پیرهن', 'پیراهن'],
  ] as [string, string, ('f' | 's')?][]).map(([s, f, w]) => [s, f, 'an.un', w] as Pair),
  ['اون', 'آن', 'in.un'], ['اونجا', 'آنجا', 'in.un'], ['اونا', z('آن_ها'), 'in.un'], ['اونا', 'آنها', 'in.un', 's'], ['اینا', z('این_ها'), 'in.un'],
  ['اینا', 'اینها', 'in.un', 's'], ['اونقدر', z('آن_قدر'), 'in.un'], ['اینقدر', z('این_قدر'), 'in.un'], ['اونطور', z('آن_طور'), 'in.un'],
  ['اونوقت', z('آن_وقت'), 'in.un'], ['اونور', z('آن_طرف'), 'in.un'], ['ایشون', 'ایشان', 'in.un'], ['اون', 'او', 'in.un', 's'],
  ['یه', 'یک', 'yek.ye'],
  ['آره', 'بله', 'vocab'], ['اگه', 'اگر', 'vocab'], ['مگه', 'مگر', 'vocab'], ['دیگه', 'دیگر', 'vocab'], ['چی', 'چه', 'vocab'],
  ['چیه', 'چیست', 'vocab'], ['واسه', 'برای', 'vocab', 'f'], ['همش', z('همه_اش'), 'vocab'], ['همه‌ش', z('همه_اش'), 'vocab', 'f'],
  ['مرسی', 'متشکرم', 'vocab', 'f'], ['خب', 'خوب', 'vocab', 'f'], ['الان', 'اکنون', 'vocab', 's'], ['چطوری', 'چگونه', 'vocab'],
  ['اینجوری', z('این_گونه'), 'vocab'], ['اونجوری', z('آن_گونه'), 'vocab'], ['چجوری', 'چگونه', 'vocab', 'f'], ['هیچی', 'هیچ چیز', 'vocab'],
  ['بیرون', 'بیرون', 'vocab'], ['خیلی', 'بسیار', 'vocab', 's'],
  ['توی', 'در', 'prep.tu', 'f'], ['تو', 'در', 'prep.tu', 's'], ['رو', 'روی', 'prep.ru', 's'],
  ['کیه', 'کیست', 'vocab'], ['خودمون', 'خودمان', 'pron.clitic'], ['خودتون', 'خودتان', 'pron.clitic'], ['خودشون', 'خودشان', 'pron.clitic'],
  ['منو', 'مرا', 'ra.ro'], ['اینو', 'این را', 'ra.ro', 'f'], ['اونو', 'آن را', 'ra.ro', 'f'], ['همینو', 'همین را', 'ra.ro', 'f'],
  ['همونو', 'همان را', 'ra.ro', 'f'], ['اینارو', z('این_ها را'), 'ra.ro', 'f'], ['اونارو', z('آن_ها را'), 'ra.ro', 'f'],
  ['تورو', 'تو را', 'ra.ro', 'f'], ['مارو', 'ما را', 'ra.ro', 'f'], ['شمارو', 'شما را', 'ra.ro', 'f'], ['کیو', 'چه کسی را', 'ra.ro', 'f'],
  ['چیو', 'چه چیزی را', 'ra.ro', 'f'],
];

/** Phrases, matched before single words: [spoken, formal, rule, one-way]. */
const PHRASES: Pair[] = [
  ['یه کم', 'کمی', 'vocab'], ['یه کمی', 'کمی', 'vocab', 'f'], ['یه چیزی', 'چیزی', 'vocab', 'f'], ['چی کار', 'چه کار', 'vocab'],
  ['هیچ وقت', 'هرگز', 'vocab', 'f'], ['این طوری', z('این_گونه'), 'vocab', 'f'], ['این جوری', z('این_گونه'), 'vocab', 'f'],
  ['همین طور', z('همین_طور'), 'vocab'], ['به خاطر', 'به خاطر', 'vocab'],
];

/** Pronoun clitics on prepositions (pron.suffix). */
const PREP_CLITIC: [string, string][] = [['به', 'به'], ['باها', 'با'], ['از', 'از'], ['برا', 'برای'], ['واس', 'برای']];
const CLITIC_PRON: [string, string][] = [['م', 'من'], ['ت', 'تو'], ['ش', 'او'], ['مون', 'ما'], ['تون', 'شما'], ['شون', z('آن_ها')]];

// Clitic pronouns on prepositions: بهش → به او (both ways only for او and آن‌ها, since «به من» is fine in speech).
for (const [p, fp] of PREP_CLITIC) for (const [c, pron] of CLITIC_PRON) {
  PAIRS.push([p + c, `${fp} ${pron}`, 'pron.suffix', 'f']);
  if (p !== 'واس' && (c === 'ش' || c === 'شون')) PHRASES.push([p + c, `${fp} ${pron}`, 'pron.suffix', 's']);
}

/** Words ending «ـمان، ـتان، ـشان» that are not possessives. */
const NOT_CLITIC = new Set(['زمان', 'ساختمان', 'سازمان', 'درمان', 'ایمان', 'پیمان', 'فرمان', 'آسمان', 'مهمان', 'دوستان', 'میمون', 'صابون', 'قانون', 'کانون', 'زیتون', 'ستون', 'افسون', 'بیرون', 'جیحون', 'کنون', 'اکنون', 'تاکنون', 'هم‌اکنون', 'همچنان', 'چنان', 'نشان', 'کشان', 'آشیان', 'پریشان', 'درخشان', 'خویشان', 'ایشان'].map(key));

/** Common words ending in «ا» that are not colloquial plurals. */
const NOT_PLURAL = new Set(['اینجا', 'آنجا', 'اونجا', 'کجا', 'فردا', 'خدا', 'آقا', 'حالا', 'تنها', 'چرا', 'اینها', 'اونا', 'اینا', 'آنها', 'شما', 'ما', 'جدا', 'صدا', 'هوا', 'دنیا', 'بالا', 'پا', 'جا', 'غذا', 'دوا', 'بابا', 'لطفا', 'اصلا', 'واقعا', 'حتما', 'دقیقا', 'تقریبا', 'فعلا', 'ابتدا', 'آنجا', 'همه‌جا', 'هرجا', 'پیدا', 'تا', 'با', 'را', 'یا', 'سرما', 'گرما', 'دریا', 'آسیا', 'اروپا', 'آمریکا', 'کانادا', 'طلا', 'بلا', 'برا', 'آشنا', 'زیبا', 'دانا', 'توانا', 'بینا'].map(key));

/** Words after which «اون» is "he/she", not "that". */
const NOT_NOUN = new Set(['فردا', 'دیروز', 'امروز', 'هم', 'خیلی', 'همیشه', 'هنوز', 'الان', 'حالا', 'اینجا', 'اونجا', 'کجا', 'چرا', 'چی', 'به', 'با', 'از', 'برای', 'واسه', 'تو', 'توی', 'رو', 'هیچ', 'اصلا', 'واقعا', 'حتما', 'شاید', 'باید', 'نه', 'هیچوقت', 'دیگه', 'کی', 'چطور', 'چقدر', 'یه', 'بهم', 'بهش', 'بهت', 'ازم', 'ازت', 'باهام', 'باهات', 'برام', 'برات', 'خودش', 'هر', 'اول', 'بعد', 'قبلا', 'زود', 'دیر', 'تنها', 'فقط', 'هنوزم', 'همش'].map(key));

const CONJ = new Set(['ولی', 'اما', 'و', 'که', 'چون', 'ها', 'دیگه', 'دیگر', 'یعنی', 'پس'].map(key));

// ---------- verb tables (built once) ----------

interface VerbHit { to: string; rules: RuleId[] }
/** Spoken 3pl past forms that are also infinitives (رفتن): resolved only after a plural subject. */
const infPast = new Map<string, string>();
let verbTables: { toFormal: Map<string, VerbHit | null>; toSpoken: Map<string, VerbHit | null>; maxWords: number } | undefined;

const phraseKey = (s: string) => s.split(/\s+/).map(key).filter(Boolean).join(' ');

function verbRules(v: Verb, f: Form, p: Person, spoken: string, formal: string): RuleId[] {
  const out: RuleId[] = [];
  const presentBased = f === 'present' || f === 'negPresent' || f === 'presProg' || f === 'subjunctive' || f === 'imperative';
  const light = v.compound ? VERBS.find((x) => x.id === v.compound!.light) : v;
  const stemDiff = presentBased
    ? !!light?.spokenPresent && light.spokenPresent !== light.present
    : !!light?.spokenPast && light.spokenPast !== light.past;
  if (stemDiff) {
    const fs = presentBased ? light!.present! : light!.past!;
    out.push(/ان/.test(fs) && !/ان/.test(presentBased ? light!.spokenPresent! : light!.spokenPast!) ? 'an.un' : 'stem.short');
  }
  if (p === '3s' && presentBased && f !== 'imperative' && /د$/.test(formal.split(' ').at(-1)!) && /ه$/.test(spoken.split(' ').at(-1)!)) out.push('d.e');
  if ((p === '2p' || p === '3p') || f === 'presPerfect') {
    const a = spoken.split(' ').at(-1)!;
    const b = formal.split(' ').at(-1)!;
    if (/(ین|ن|م|ی)$/.test(a) && /(ید|ند|ام|ای|ایم|اید|اند|است)$/.test(b) || formal.endsWith(' است')) out.push('endings.in');
  }
  if (!out.length) out.push('stem.short');
  return [...new Set(out)];
}

/** A compound's non-verbal part also changes register: تموم شد ↔ تمام شد. */
function nvSwap(s: string, dir: Direction): string {
  return s.split(' ').map((w) => {
    const hit = wordTable(dir).get(key(w));
    return hit && hit.rules[0] === 'an.un' ? hit.to : w;
  }).join(' ');
}

function buildVerbTables() {
  const toFormal = new Map<string, VerbHit | null>();
  const toSpoken = new Map<string, VerbHit | null>();
  let maxWords = 1;
  const weak = new Set<string>();
  /** A variant spelling (weak) never overrides or blocks a main form. */
  const add = (m: Map<string, VerbHit | null>, k: string, hit: VerbHit, isWeak = false) => {
    if (!k) return;
    maxWords = Math.max(maxWords, k.split(' ').length);
    const id = `${m === toFormal ? 'f' : 's'}:${k}`;
    const prev = m.get(k);
    if (prev === undefined) { m.set(k, hit); if (isWeak) weak.add(id); return; }
    if (isWeak) return;
    if (weak.has(id)) { m.set(k, hit); weak.delete(id); return; }
    if (prev && key(prev.to) !== key(hit.to)) m.set(k, null); // two readings: leave it for Claude
  };
  for (const v of VERBS) {
    const inf = phraseKey(v.inf);
    for (const f of formsOf(v)) for (const p of personsOf(f)) {
      const c = conjugate(v, f, p);
      const formal = nvSwap(c.formal, 'toFormal');
      const same = phraseKey(c.spoken) === phraseKey(formal);
      const rules = same ? [] : verbRules(v, f, p, c.spoken, formal);
      // Spoken «رفتن» is also the infinitive: never guess.
      const spokenForms: [string, boolean][] = [[c.spoken, false], ...c.variants.map((x) => [x, true] as [string, boolean])];
      for (const [s, isWeak] of spokenForms) {
        const k = phraseKey(s);
        if (k === inf) { toFormal.set(k, null); if (f === 'past') infPast.set(k, formal); continue; }
        add(toFormal, k, { to: same ? s : formal, rules }, isWeak);
      }
      add(toSpoken, phraseKey(c.formal), { to: c.spoken, rules });
      if (formal !== c.formal) add(toSpoken, phraseKey(formal), { to: c.spoken, rules });
      // Negative "used to" (نمی‌رفتم) isn't a drill form, but it's common in text.
      if (f === 'imperfect' && !v.compound) {
        const neg = (x: string) => x.replace(/^می/, 'نمی');
        const rn = same ? [] : rules;
        add(toFormal, phraseKey(neg(c.spoken)), { to: same ? neg(c.spoken) : neg(formal), rules: rn });
        add(toSpoken, phraseKey(neg(c.formal)), { to: neg(c.spoken), rules: rn });
      }
    }
    // Written future: خواهم رفت → می‌رم.
    if (!v.special && v.past) {
      PERSONS.forEach((p, i) => {
        const aux = ['خواهم', 'خواهی', 'خواهد', 'خواهیم', 'خواهید', 'خواهند'][i]!;
        const fut = v.compound ? `${nvSwap(v.compound.nonVerbal, 'toFormal')} ${aux} ${VERBS.find((x) => x.id === v.compound!.light)!.past}` : `${aux} ${v.past}`;
        add(toSpoken, phraseKey(fut), { to: conjugate(v, 'present', p).spoken, rules: ['future'] });
      });
    }
  }
  // «است» and «هست» are handled by the copula rule, which joins «است» to the word before it.
  toSpoken.delete('است');
  toFormal.delete('هست');
  return { toFormal, toSpoken, maxWords };
}

function verbs() {
  verbTables ??= buildVerbTables();
  return verbTables;
}

// ---------- word tables ----------

const tables: Partial<Record<Direction, { words: Map<string, VerbHit>; phrases: Map<string, VerbHit> }>> = {};
function build(dir: Direction) {
  const words = new Map<string, VerbHit>();
  const phrases = new Map<string, VerbHit>();
  for (const [s, f, rule, oneWay] of [...PAIRS, ...PHRASES]) {
    if (dir === 'toFormal' && oneWay === 's') continue;
    if (dir === 'toSpoken' && oneWay === 'f') continue;
    const from = dir === 'toFormal' ? s : f;
    const to = dir === 'toFormal' ? f : s;
    const k = phraseKey(from);
    const m = k.includes(' ') ? phrases : words;
    if (!m.has(k)) m.set(k, { to, rules: key(from) === key(to) ? [] : [rule] });
  }
  return { words, phrases };
}
function wordTable(dir: Direction) { return (tables[dir] ??= build(dir)).words; }
function phraseTable(dir: Direction) { return (tables[dir] ??= build(dir)).phrases; }

// ---------- the engine ----------

interface W { t: Token; k: string; before: string }

/** Is the gap between two tokens plain space (so they can form one phrase)? */
const plainGap = (g: string) => /^[\s‌]*$/.test(g);
/** Does a gap end a clause (punctuation or a line break)? */
const clauseEnd = (g: string | undefined) => g === undefined || /[.!?؟،,؛;:\n…]/.test(g);

function isVerbKey(k: string): boolean {
  const v = verbs();
  return v.toFormal.has(k) || v.toSpoken.has(k);
}

/** Join a word and a following ending the way Persian writes it: ZWNJ after ه، ی، or a non-joining letter where standard. */
function attach(word: string, ending: string): string {
  if (/[ه]$/.test(word)) return word + ZWNJ + ending;
  return word + ending;
}

/** Spoken copula on a word: خوب → خوبه، کجا → کجاست، خسته → خسته‌ست، عالی → عالیه. */
function spokenCopula(word: string): string {
  if (/[اوآ]$/.test(word)) return `${word}ست`;
  if (/ه$/.test(word)) return `${word}${ZWNJ}ست`;
  return `${word}ه`;
}

export function convert(input: string, dir: Direction, lex: Lex = NO_LEX): Converted {
  const text = normalise(input);
  const toks = tokenise(text);
  const ws: W[] = toks.map((t, i) => ({ t, k: t.keys.join(' '), before: text.slice(i ? toks[i - 1]!.end : 0, t.start) }));
  const tail = text.slice(toks.at(-1)?.end ?? 0);
  const pieces: Piece[] = [];
  const push = (p: Piece) => pieces.push(p);
  const known = (k: string) => lex.has(k) || wordTable('toFormal').has(k) || wordTable('toSpoken').has(k);
  const V = verbs();
  const vt = dir === 'toFormal' ? V.toFormal : V.toSpoken;
  // A known whole word only takes a rule when its gloss says it's that form ("cold is", "my friends").
  const glossOk = (k: string, re: RegExp) => !lex.has(k) || re.test(lex.gloss?.(k) ?? '');
  const COPULA = /\b(is|it's|are|am)\b/i;
  const POSS = /\b(my|your|his|her|its|our|their)\b|selves\b/i;
  const PLURAL = /s\b/;

  // The last word piece written, so «است» and «را» can join it in spoken output.
  let lastWord = -1;

  for (let i = 0; i < ws.length; ) {
    const w = ws[i]!;
    push({ text: w.before });
    if (!w.t.isPersian) { push({ text: w.t.text }); lastWord = -1; i++; continue; }

    // 1. Longest phrase first: verb forms (دارم می‌رم، کار می‌کنم، خواهم رفت) and fixed phrases.
    let matched = false;
    for (let n = Math.min(V.maxWords, 4, ws.length - i); n >= 1 && !matched; n--) {
      const span = ws.slice(i, i + n);
      if (span.slice(1).some((x) => !plainGap(x.before))) continue;
      const k = span.map((x) => x.k).join(' ');
      const from = text.slice(span[0]!.t.start, span.at(-1)!.t.end);
      let hit = k.includes(' ') ? (phraseTable(dir).get(k) ?? vt.get(k)) : vt.get(k);
      // «میدونه» is "knows" or "is a square": two readings, so leave it.
      if (hit && n === 1 && dir === 'toFormal' && /ه$/.test(k) && wordTable('toFormal').get(k.slice(0, -1))?.rules[0] === 'an.un') hit = null;
      // «اونا رفتن»: after a plural subject, «رفتن» is "they went".
      if (hit === null && n === 1 && dir === 'toFormal' && infPast.has(k) && i > 0 && plainGap(w.before)) {
        const pk = ws[i - 1]!.k;
        if (/(ا|ها|شون|شان)$/.test(pk) || ['همه', 'همشون'].includes(pk)) hit = { to: infPast.get(k)!, rules: ['endings.in'] };
      }
      if (hit === null) { push({ text: from }); matched = true; i += n; lastWord = pieces.length - 1; break; }
      if (!hit) continue;
      // A one-word verb form that is also a plain word (e.g. «بره»), only when it reads as a verb here.
      push(hit.rules.length ? { text: hit.to, from, rules: hit.rules } : { text: from });
      lastWord = pieces.length - 1;
      i += n;
      matched = true;
    }
    if (matched) continue;

    const r = dir === 'toFormal' ? toFormalWord(ws, i, lex, known) : toSpokenWord(ws, i, lex, known, pieces, lastWord);
    if (r === 'merged') { i++; continue; }
    if (r) push({ text: r.to, from: w.t.text, rules: r.rules });
    else push({ text: w.t.text });
    lastWord = pieces.length - 1;
    i++;
  }
  push({ text: tail });

  // Tidy: merge adjacent unchanged runs.
  const out: Piece[] = [];
  for (const p of pieces) {
    if (!p.text && !p.from) continue;
    const prev = out.at(-1);
    if (prev && !prev.rules && !p.rules) prev.text += p.text;
    else out.push({ ...p });
  }
  const changes = out.filter((p) => p.rules?.length && p.from !== undefined && key(p.from) !== key(p.text))
    .map((p) => ({ from: p.from!, to: p.text, rules: p.rules! }));
  // A piece whose rules made no real change reads as plain text.
  for (const p of out) if (p.rules && p.from !== undefined && key(p.from) === key(p.text) && p.from === p.text) { delete p.rules; delete p.from; }
  return { text: out.map((p) => p.text).join(''), pieces: out, changes };

  // ----- spoken → formal, one word -----
  function toFormalWord(list: W[], i: number, lx: Lex, isKnown: (k: string) => boolean): VerbHit | undefined {
    const w = list[i]!;
    const k = w.k;
    const next = list[i + 1];
    const prev = list[i - 1];

    // Standalone «رو»: object marker after a noun, "on" after a verb or at the start of a clause.
    if (k === 'رو') {
      if (!prev || !plainGap(w.before) || clauseEnd(w.before) || isVerbKey(prev.k)) return { to: 'روی', rules: ['prep.ru'] };
      return { to: 'را', rules: ['ra.ro'] };
    }
    // «اون» is "that" before a noun and "he/she" before a verb or at the end.
    if (k === 'اون') {
      const he = !next || clauseEnd(next.before) || isVerbKey(next.k) || CONJ.has(next.k) || NOT_NOUN.has(next.k) || next.k.startsWith('می') || next.k.startsWith('نمی');
      return { to: he ? 'او' : 'آن', rules: ['in.un'] };
    }
    const lexHit = wordTable('toFormal').get(k);
    if (lexHit) return lexHit.rules.length ? lexHit : undefined;

    // Joined object marker: کتابو، خونه‌رو، کتابارو → کتاب را، خانه را، کتاب‌ها را.
    const ro = k.endsWith('رو') && k.length > 3 ? k.slice(0, -2) : k.endsWith('و') && k.length > 2 && glossOk(k, /\bthe\b|\bit\b|\bthis\b|\bthat\b/i) ? k.slice(0, -1) : undefined;
    if (ro && (isKnown(ro) || isKnown(ro.replace(/ا$/, '')))) {
      const stem = formalStem(ro, lx, isKnown);
      return { to: `${stem.to} را`, rules: [...stem.rules, 'ra.ro'] };
    }

    // Copula «ـه» at the end of a clause: خوبه → خوب است. Not a verb (handled above), not a word in its own right.
    const end = !next || clauseEnd(next.before) || CONJ.has(next.k);
    if (end && /ه$/.test(k) && k.length > 2) {
      const stem = w.t.text.replace(/‌?ه$/, '');
      const sk = key(stem);
      if (isKnown(sk) && glossOk(k, COPULA)) {
        const s = formalStem(sk, lx, isKnown);
        return { to: `${s.rules.length ? s.to : stem} است`, rules: [...s.rules, 'ast.e'] };
      }
    }
    if (end && /ست$/.test(w.t.text) && w.t.text.includes(`${ZWNJ}ست`)) {
      const stem = w.t.text.replace(/‌ست$/, '');
      return { to: `${stem} است`, rules: ['ast.e'] };
    }

    // Possessive clitics: خونه‌مون → خانه‌مان.
    const cl = /(مون|تون|شون)$/.exec(k);
    if (cl && !NOT_CLITIC.has(k)) {
      const stemText = w.t.text.slice(0, -cl[1]!.length);
      const sk = key(stemText);
      if (sk.length >= 2 && (stemText.endsWith(ZWNJ) || isKnown(sk) || isKnown(sk.replace(/ا$/, '')))) {
        const s = formalStem(sk, lx, isKnown);
        const formalEnd = { مون: 'مان', تون: 'تان', شون: 'شان' }[cl[1] as 'مون'];
        const base = s.rules.length ? s.to : stemText.replace(/‌$/, '');
        const joined = s.plural ? `${base}ی${formalEnd}` : /[ه]$/.test(base) ? `${base}${ZWNJ}${formalEnd}` : base + formalEnd;
        return { to: joined, rules: [...s.rules, 'pron.clitic'] };
      }
    }

    // Plural with a possessive: دوستام → دوست‌هایم. After a vowel: غذاش → غذایش.
    const pc = /^(.+?)(ام|ات|اش|امو|اتو|اشو)$/.exec(k);
    if (pc && glossOk(k, POSS) && pc[1]!.length >= 2 && isKnown(pc[1]!) && !/[اوه]$/.test(pc[1]!)) {
      const stemText = w.t.text.slice(0, -(pc[2]!.length));
      const s2 = formalStem(key(stemText), lx, isKnown);
      const base = s2.rules.length ? s2.to : stemText;
      const ra = pc[2]!.endsWith('و');
      return { to: `${base}${ZWNJ}های${pc[2]![1]}${ra ? ' را' : ''}`, rules: [...s2.rules, 'plural.a', ...(ra ? ['ra.ro' as const] : [])] };
    }
    const vc = /^(.+[او])(م|ت|ش)$/.exec(k);
    if (vc && glossOk(k, POSS) && isKnown(vc[1]!) && !NOT_PLURAL.has(k) && !wordTable('toFormal').has(k)) {
      return { to: `${w.t.text.slice(0, -1)}ی${vc[2]}`, rules: ['pron.clitic'] };
    }
    // Colloquial plural: کتابا → کتاب‌ها; کتابای → کتاب‌های.
    const pl = /^(.+?)(ا|ای)$/.exec(k);
    if (pl && !NOT_PLURAL.has(k) && glossOk(k, PLURAL) && pl[1]!.length >= 2 && isKnown(pl[1]!) && !/[اوه]$/.test(pl[1]!)) {
      const stemText = w.t.text.slice(0, -(pl[2]!.length));
      return { to: `${stemText}${ZWNJ}ها${pl[2] === 'ای' ? 'ی' : ''}`, rules: ['plural.a'] };
    }
    // A word from the lists with an ending: خونه‌ها، خونه‌م، تهرونی.
    for (const suf of [`${ZWNJ}ها`, `${ZWNJ}های`, 'ها', 'های', `${ZWNJ}ای`, `${ZWNJ}م`, `${ZWNJ}ت`, `${ZWNJ}ش`, 'م', 'ت', 'ش', 'ی']) {
      if (!w.t.text.endsWith(suf)) continue;
      const stemText = w.t.text.slice(0, -suf.length);
      const hit = wordTable('toFormal').get(key(stemText));
      if (hit?.rules.length && hit.rules[0] === 'an.un') return { to: attach(hit.to, suf.replace(ZWNJ, '')), rules: hit.rules };
    }
    return undefined;
  }

  // ----- formal → spoken, one word -----
  function toSpokenWord(list: W[], i: number, lx: Lex, isKnown: (k: string) => boolean, out: Piece[], last: number): VerbHit | 'merged' | undefined {
    const w = list[i]!;
    const k = w.k;
    const next = list[i + 1];
    const prevPiece = last >= 0 ? out[last] : undefined;
    const joinable = prevPiece && plainGap(w.before) && !clauseEnd(w.before) && i > 0 && list[i - 1]!.t.isPersian;

    // «است» joins the word before it: خوب است → خوبه.
    if (k === 'است' && joinable && prevPiece) {
      const from = (prevPiece.from ?? prevPiece.text) + w.before + w.t.text;
      out[last] = { text: spokenCopula(prevPiece.text), from, rules: [...(prevPiece.rules ?? []), 'ast.e'] };
      out.pop(); // the gap pushed for this word
      return 'merged';
    }
    // «را» joins short words as «ـو» and is «رو» after anything else.
    if (k === 'را') {
      if (joinable && prevPiece) {
        const pk = key(prevPiece.text);
        const join = ['این', 'اون', 'همین', 'همون', 'اینا', 'اونا', 'من', 'تو', 'ما', 'شما'].includes(pk)
          || (/[^اوه](م|ت|ش)$/.test(pk) && pk.length > 3 && !prevPiece.rules?.length && isKnown(pk.slice(0, -1)));
        if (join) {
          const from = (prevPiece.from ?? prevPiece.text) + w.before + w.t.text;
          const to = pk === 'من' ? 'منو' : /ا$/.test(pk) || pk === 'تو' || pk === 'ما' ? `${prevPiece.text}رو` : `${prevPiece.text}و`;
          out[last] = { text: to, from, rules: [...(prevPiece.rules ?? []), 'ra.ro'] };
          out.pop();
          return 'merged';
        }
      }
      return { to: 'رو', rules: ['ra.ro'] };
    }
    // «در» before a word is «تو».
    if (k === 'در' && next && plainGap(next.before) && !clauseEnd(next.before) && !isVerbKey(next.k)) return { to: 'تو', rules: ['prep.tu'] };
    // «یک» before a noun is «یه» (not «ساعت یک», not before a number).
    if (k === 'یک') {
      const noun = next && plainGap(next.before) && !clauseEnd(next.before) && !next.t.isNumber && !isVerbKey(next.k) && !(i > 0 && list[i - 1]!.k === 'ساعت');
      return noun ? { to: 'یه', rules: ['yek.ye'] } : undefined;
    }

    const lexHit = wordTable('toSpoken').get(k);
    if (lexHit) return lexHit.rules.length ? lexHit : undefined;

    // Possessive clitics: خانه‌مان → خونه‌مون.
    const cl = /(مان|تان|شان)$/.exec(k);
    if (cl && !NOT_CLITIC.has(k) && !/ستان$/.test(k)) {
      const stemText = w.t.text.slice(0, -cl[1]!.length);
      const sk = key(stemText);
      const plural = /‌?های$/.test(stemText);
      if (sk.length >= 2 && (stemText.endsWith(ZWNJ) || isKnown(sk) || plural)) {
        const spokenEnd = { مان: 'مون', تان: 'تون', شان: 'شون' }[cl[1] as 'مان'];
        const base = stemText.replace(/‌$/, '');
        const lexStem = wordTable('toSpoken').get(key(base.replace(/‌?های$/, '')));
        const b = plural ? `${lexStem?.rules[0] === 'an.un' ? lexStem.to : base.replace(/‌?های$/, '')}${ZWNJ}ها` : lexStem?.rules[0] === 'an.un' ? lexStem.to : base;
        return { to: /[ه]$/.test(b) ? `${b}${ZWNJ}${spokenEnd}` : b + spokenEnd, rules: [...(lexStem?.rules[0] === 'an.un' ? ['an.un' as const] : []), 'pron.clitic'] };
      }
    }
    // Possessives: غذایش → غذاش، دوست‌هایم → دوستام.
    const vy = /^(.+[او])ی(م|ت|ش)$/.exec(k);
    if (vy && isKnown(vy[1]!) && !lx.has(k)) return { to: w.t.text.replace(/ی(م|ت|ش)$/, '$1'), rules: ['pron.clitic'] };
    const hp = /^(.+?)‌?های(م|ت|ش)$/.exec(w.t.text);
    if (hp && !/[اوهی]$/.test(hp[1]!) && isKnown(key(hp[1]!))) return { to: `${hp[1]}ا${hp[2]}`, rules: ['plural.a'] };
    // Plural after a consonant: کتاب‌ها → کتابا (not after a vowel: خانه‌ها stays خونه‌ها).
    const ph = /^(.+?)‌?(ها|های)$/.exec(w.t.text);
    if (ph && !/[اوهی]$/.test(ph[1]!) && isKnown(key(ph[1]!)) && !lx.has(k)) {
      const st = wordTable('toSpoken').get(key(ph[1]!));
      const base = st?.rules[0] === 'an.un' ? st.to : ph[1]!;
      return { to: `${base}ا${ph[2] === 'های' ? 'ی' : ''}`, rules: [...(st?.rules[0] === 'an.un' ? ['an.un' as const] : []), 'plural.a'] };
    }
    // List words with an ending: خانه‌ها → خونه‌ها.
    for (const suf of [`${ZWNJ}ها`, `${ZWNJ}های`, 'ها', 'های', `${ZWNJ}ای`, `${ZWNJ}ام`, `${ZWNJ}ات`, `${ZWNJ}اش`, 'م', 'ت', 'ش', 'ی']) {
      if (!w.t.text.endsWith(suf)) continue;
      const stemText = w.t.text.slice(0, -suf.length);
      const hit = wordTable('toSpoken').get(key(stemText));
      if (hit?.rules.length && hit.rules[0] === 'an.un') return { to: attach(hit.to, suf.replace(ZWNJ, '')), rules: hit.rules };
    }
    return undefined;
  }
}

/** A spoken stem in its written form (for words with a joined ending). */
function formalStem(sk: string, lx: Lex, isKnown: (k: string) => boolean): { to: string; rules: RuleId[]; plural: boolean } {
  const hit = wordTable('toFormal').get(sk);
  if (hit?.rules.length) return { to: hit.to, rules: hit.rules, plural: key(hit.to).endsWith('ها') };
  if (sk.endsWith('ا') && !NOT_PLURAL.has(sk) && !lx.has(sk) && isKnown(sk.slice(0, -1))) {
    const base = sk.slice(0, -1);
    const h2 = wordTable('toFormal').get(base);
    return { to: `${h2?.rules.length ? h2.to : base}${ZWNJ}ها`, rules: [...(h2?.rules.length ? h2.rules : []), 'plural.a'], plural: true };
  }
  return { to: sk, rules: [], plural: false };
}

/**
 * How spoken and how formal a text looks: the number of rule matches each way. The direction
 * with more matches is the one to suggest (a spoken text has many spoken→formal changes).
 */
export function registerScore(text: string, lex: Lex = NO_LEX): { spoken: number; formal: number; suggest: Direction } {
  const spoken = convert(text, 'toFormal', lex).changes.length;
  const formal = convert(text, 'toSpoken', lex).changes.length;
  return { spoken, formal, suggest: formal > spoken ? 'toSpoken' : 'toFormal' };
}

/** The spoken form of one word or phrase, for Popup Reader (undefined when it doesn't change). */
export function spokenOf(word: string, lex: Lex = NO_LEX): string | undefined {
  const r = convert(word, 'toSpoken', lex);
  return r.changes.length ? r.text : undefined;
}

/** Does this formal word reduce to a known spoken word? Used for formal coverage in Graded Reader. */
export function spokenKeys(word: string, lex: Lex = NO_LEX): string[] {
  const r = convert(word, 'toSpoken', lex);
  return r.changes.length ? tokenise(r.text).flatMap((t) => t.keys) : [];
}
