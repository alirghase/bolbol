import data from './verbs.json';
import { key } from './normalise';
import { ZWNJ } from './chars';

/**
 * Persian conjugation engine (persian.md §4). Every drill form comes from here, not from Claude,
 * so the Verb Ladder works offline and always gives the same answer. Spoken = Tehrani colloquial
 * as written in chats; formal = standard written Persian.
 */

export interface Verb {
  id: string;
  inf: string;
  en: string;
  enBase?: string;
  enPast: string;
  enIng: string;
  enPp: string;
  past?: string;
  spokenPast?: string;
  present?: string;
  spokenPresent?: string;
  spokenPresentAlt?: string;
  /** spokenNonVerbal: the Tehrani form of the non-verbal part when it differs (نشون for نشان). */
  compound?: { nonVerbal: string; spokenNonVerbal?: string; light: string };
  special?: 'budan' | 'dashtan';
  irregular?: Record<string, string>;
  noImperative?: boolean;
  noProgressive?: boolean;
  tags: string[];
  rank: number;
  reviewed: boolean;
}

export const VERBS: Verb[] = (data as { verbs: Verb[] }).verbs;
const byId = new Map(VERBS.map((v) => [v.id, v]));
export const verbById = (id: string): Verb | undefined => byId.get(id);

export const PERSONS = ['1s', '2s', '3s', '1p', '2p', '3p'] as const;
export type Person = (typeof PERSONS)[number];
export type Register = 'spoken' | 'formal';

export const FORMS = [
  'present', 'past', 'subjunctive', 'presProg', 'presPerfect', 'imperfect', 'pastProg', 'pastPerfect', 'imperative', 'negPresent', 'negPast',
] as const;
export type Form = (typeof FORMS)[number];

export const FORM_INFO: Record<Form, { label: string; fa: string; rule: string }> = {
  present: { label: 'Present', fa: 'حال', rule: 'Present: می + present stem + the person ending (see the table).' },
  past: { label: 'Past', fa: 'گذشته', rule: 'Past: past stem + the person ending; "he/she" has none (see the table).' },
  subjunctive: { label: 'Subjunctive', fa: 'التزامی', rule: 'After باید، می‌خوام، شاید: ب + present stem + ending (برم). Compounds with کردن drop the ب (کار کنم).' },
  presProg: { label: 'Right now', fa: 'حال استمراری', rule: 'Right now: دارم، داری، داره… + the present form (دارم می‌رم).' },
  presPerfect: { label: 'Present perfect', fa: 'ماضی نقلی', rule: 'Have done: past stem + ه + ‌م، ‌ی، –، ‌یم، ‌ین، ‌ن (رفته‌م). Formal: ‌ام، ‌ای، است… (رفته‌ام).' },
  imperfect: { label: 'Used to', fa: 'ماضی استمراری', rule: 'Used to / kept doing: می + past stem + ending (می‌رفتم).' },
  pastProg: { label: 'Was doing', fa: 'گذشته‌ی در جریان', rule: 'In the middle of: داشتم، داشتی… + the "used to" form (داشتم می‌رفتم).' },
  pastPerfect: { label: 'Had done', fa: 'ماضی بعید', rule: 'Had done: past stem + ه + بودم، بودی، بود… (رفته بودم).' },
  imperative: { label: 'Command', fa: 'امر', rule: 'Command: ب + present stem (برو، بخور); add ‑ین for plural or polite (برین).' },
  negPresent: { label: "Don't", fa: 'حال منفی', rule: 'Not, present: نمی + present stem + ending (نمی‌رم).' },
  negPast: { label: "Didn't", fa: 'گذشته‌ی منفی', rule: "Didn't: ن + the past form (نرفتم). نیومدم، نیاوردم for verbs starting with آ/ا." },
};

export const PERSON_INFO: Record<Person, { en: string; fa: string; faSpoken: string }> = {
  '1s': { en: 'I', fa: 'من', faSpoken: 'من' },
  '2s': { en: 'you', fa: 'تو', faSpoken: 'تو' },
  '3s': { en: 'he/she', fa: 'او', faSpoken: 'اون' },
  '1p': { en: 'we', fa: 'ما', faSpoken: 'ما' },
  '2p': { en: 'you (plural/polite)', fa: 'شما', faSpoken: 'شما' },
  '3p': { en: 'they', fa: 'آن‌ها', faSpoken: 'اونا' },
};

// ---------- endings ----------

const PRESENT_END: Record<Register, string[]> = {
  spoken: ['م', 'ی', 'ه', 'یم', 'ین', 'ن'],
  formal: ['م', 'ی', 'د', 'یم', 'ید', 'ند'],
};
const PAST_END: Record<Register, string[]> = {
  spoken: ['م', 'ی', '', 'یم', 'ین', 'ن'],
  formal: ['م', 'ی', '', 'یم', 'ید', 'ند'],
};
const PERFECT_END: Record<Register, string[]> = {
  spoken: [`${ZWNJ}م`, `${ZWNJ}ی`, '', `${ZWNJ}یم`, `${ZWNJ}ین`, `${ZWNJ}ن`],
  formal: [`${ZWNJ}ام`, `${ZWNJ}ای`, ' است', `${ZWNJ}ایم`, `${ZWNJ}اید`, `${ZWNJ}اند`],
};
const idx = (p: Person) => PERSONS.indexOf(p);

function presentEnding(stem: string, p: Person, r: Register): string {
  // Spoken stems ending in ا take د for he/she: میاد، می‌خواد.
  if (r === 'spoken' && p === '3s' && /[اآ]$/.test(stem)) return 'د';
  return PRESENT_END[r][idx(p)]!;
}

// ---------- prefixes ----------

/** می + stem. Spoken stems starting with ی/ا merge with it: میام، میارم، میومدم. */
function mi(stem: string, r: Register, neg = false): string {
  const pre = neg ? 'نمی' : 'می';
  if (r === 'spoken' && stem.startsWith('ی')) return pre + stem.slice(1);
  if (r === 'spoken' && stem.startsWith('ا')) return pre + stem.slice(1);
  return pre + ZWNJ + stem;
}

/** ب or ن before a stem: آ → بیا/نیا, spoken ا → بی/نی (نیومدم). */
function bn(pre: 'ب' | 'ن', stem: string): string {
  if (stem.startsWith('آ')) return `${pre}یا${stem.slice(1)}`;
  if (stem.startsWith('ا')) return `${pre}ی${stem.slice(1)}`;
  return pre + stem;
}

// ---------- the engine ----------

export interface Conj { spoken: string; formal: string; variants: string[] }

function presentStem(v: Verb, r: Register): string {
  return r === 'spoken' ? v.spokenPresent ?? v.present! : v.present!;
}
function pastStem(v: Verb, r: Register): string {
  return r === 'spoken' ? v.spokenPast ?? v.past! : v.past!;
}

const DASHTAN_PRESENT: Record<Register, string[]> = {
  spoken: ['دارم', 'داری', 'داره', 'داریم', 'دارین', 'دارن'],
  formal: ['دارم', 'داری', 'دارد', 'داریم', 'دارید', 'دارند'],
};

/** Which forms a verb has. Stative verbs have no progressive; some have no command. */
export function formsOf(v: Verb): Form[] {
  const light = v.compound ? verbById(v.compound.light) : undefined;
  const noProg = v.noProgressive || light?.noProgressive;
  const noImp = v.noImperative || light?.noImperative;
  if (v.special === 'budan') return ['present', 'past', 'subjunctive', 'imperative', 'negPresent', 'negPast'];
  if (v.special === 'dashtan') return ['present', 'past', 'subjunctive', 'presPerfect', 'pastPerfect', 'negPresent', 'negPast'];
  return FORMS.filter((f) => !(noProg && (f === 'presProg' || f === 'pastProg')) && !(noImp && f === 'imperative'));
}

export function personsOf(f: Form): Person[] {
  return f === 'imperative' ? ['2s', '2p'] : [...PERSONS];
}

function special(v: Verb, f: Form, p: Person, r: Register): string | undefined {
  const i = idx(p);
  if (v.special === 'budan') {
    const pe = PAST_END[r][i]!;
    switch (f) {
      case 'present': return r === 'spoken' ? ['هستم', 'هستی', 'هست', 'هستیم', 'هستین', 'هستن'][i] : ['هستم', 'هستی', 'است', 'هستیم', 'هستید', 'هستند'][i];
      case 'negPresent': return 'نیست' + pe;
      case 'past': return 'بود' + pe;
      case 'negPast': return 'نبود' + pe;
      case 'subjunctive': return 'باش' + PRESENT_END[r][i];
      case 'imperative': return p === '2s' ? 'باش' : r === 'spoken' ? 'باشین' : 'باشید';
      default: return undefined;
    }
  }
  if (v.special === 'dashtan') {
    switch (f) {
      case 'present': return DASHTAN_PRESENT[r][i];
      case 'negPresent': return 'ن' + DASHTAN_PRESENT[r][i];
      case 'subjunctive': return `داشته ${'باش' + PRESENT_END[r][i]}`;
      default: return undefined; // past, perfects are regular
    }
  }
  return undefined;
}

function simple(v: Verb, f: Form, p: Person, r: Register, alt = false): string {
  const over = v.irregular?.[`${f}.${r}.${p}`];
  if (over) return over;
  const sp = special(v, f, p, r);
  if (sp) return sp;
  const ps = alt && r === 'spoken' && v.spokenPresentAlt ? v.spokenPresentAlt : presentStem(v, r);
  const pa = pastStem(v, r);
  const i = idx(p);
  const pe = PAST_END[r][i]!;
  switch (f) {
    case 'present': return mi(ps, r) + presentEnding(ps, p, r);
    case 'negPresent': return mi(ps, r, true) + presentEnding(ps, p, r);
    case 'past': return pa + pe;
    case 'negPast': return bn('ن', pa) + pe;
    case 'subjunctive': return bn('ب', ps) + presentEnding(ps, p, r);
    case 'imperative': return bn('ب', ps) + (p === '2s' ? '' : r === 'spoken' ? 'ین' : 'ید');
    case 'imperfect': return mi(pa, r) + pe;
    case 'presProg': return `${DASHTAN_PRESENT[r][i]} ${simple(v, 'present', p, r, alt)}`;
    case 'pastProg': return `داشت${pe} ${simple(v, 'imperfect', p, r)}`;
    case 'presPerfect': return `${pa}ه${PERFECT_END[r][i]}`;
    case 'pastPerfect': return `${pa}ه بود${pe}`;
  }
}

function build(v: Verb, f: Form, p: Person, r: Register, alt = false): string {
  if (!v.compound) return simple(v, f, p, r, alt);
  const light = verbById(v.compound.light);
  if (!light) throw new Error(`Unknown light verb ${v.compound.light} for ${v.id}`);
  const nv = r === 'spoken' ? v.compound.spokenNonVerbal ?? v.compound.nonVerbal : v.compound.nonVerbal;
  const over = v.irregular?.[`${f}.${r}.${p}`];
  if (over) return over;
  // Compounds with کردن drop ب: کار کنم، کار کن.
  if ((f === 'subjunctive' || f === 'imperative') && light.id === 'kardan') {
    const ps = presentStem(light, r);
    const end = f === 'imperative' ? (p === '2s' ? '' : r === 'spoken' ? 'ین' : 'ید') : presentEnding(ps, p, r);
    return `${nv} ${ps}${end}`;
  }
  const lf = simple(light, f, p, r);
  // Progressives put the helper first: دارم کار می‌کنم.
  if (f === 'presProg' || f === 'pastProg') {
    const [aux, ...rest] = lf.split(' ');
    return `${aux} ${nv} ${rest.join(' ')}`;
  }
  return `${nv} ${lf}`;
}

/** Every person of one form, for the table shown after each answer (spoken, formal). */
export function paradigm(v: Verb, f: Form): { person: Person; spoken: string; formal: string }[] {
  return personsOf(f).map((person) => ({ person, ...conjugate(v, f, person) }));
}

/** Spoken and formal form of one cell, plus other spellings a Tehrani might also say or write. */
export function conjugate(v: Verb, f: Form, p: Person): Conj {
  const spoken = build(v, f, p, 'spoken');
  const formal = build(v, f, p, 'formal');
  const variants = new Set<string>();
  if (v.spokenPresentAlt && (f === 'present' || f === 'negPresent' || f === 'presProg' || f === 'subjunctive')) variants.add(build(v, f, p, 'spoken', true));
  // Spoken present perfect is often said like the past (رفتم for رفته‌م).
  if (f === 'presPerfect' && p !== '3s') variants.add(build(v, 'past', p, 'spoken'));
  // تموم شه as well as تموم بشه.
  if (f === 'subjunctive' && v.compound?.light === 'shodan') variants.add(spoken.replace(' بش', ' ش'));
  variants.delete(spoken);
  variants.delete(formal);
  // Never accept a spelling that is another person's form (می‌آیم is formal "I come", not "we").
  for (const q of personsOf(f)) if (q !== p) { variants.delete(build(v, f, q, 'spoken')); variants.delete(build(v, f, q, 'formal')); }
  return { spoken, formal, variants: [...variants] };
}

/** Does what the learner said or typed match this cell (spoken, formal or a variant)? */
export function accepts(c: Conj, said: string): boolean {
  const k = key(said).replace(/\s+/g, ' ').trim();
  return [c.spoken, c.formal, ...c.variants].some((x) => key(x).replace(/\s+/g, ' ').trim() === k);
}

/** The cell id used for FSRS cards: v:<verbId>:<form>:<person>. */
export const cellId = (verbId: string, f: Form, p: Person) => `v:${verbId}:${f}:${p}`;
export function parseCellId(id: string): { verb: Verb; form: Form; person: Person } | undefined {
  const [v, verbId, form, person] = id.split(':');
  const verb = verbId ? verbById(verbId) : undefined;
  if (v !== 'v' || !verb || !FORMS.includes(form as Form) || !PERSONS.includes(person as Person)) return undefined;
  return { verb, form: form as Form, person: person as Person };
}

/** Find which verb, form and person a written form is (for Error replay). */
export function identify(text: string): { verb: Verb; form: Form; person: Person } | undefined {
  const k = key(text).replace(/\s+/g, ' ').trim();
  if (!k) return undefined;
  for (const verb of VERBS) for (const form of formsOf(verb)) for (const person of personsOf(form)) {
    if (accepts(conjugate(verb, form, person), k)) return { verb, form, person };
  }
  // A longer phrase: look for a verb form inside it (e.g. «باید برم خونه»).
  const words = k.split(' ');
  for (let n = Math.min(3, words.length); n >= 1; n--) {
    for (let i = 0; i + n <= words.length; i++) {
      const sub = words.slice(i, i + n).join(' ');
      if (sub === k) continue;
      const hit = identify(sub);
      if (hit) return hit;
    }
  }
  return undefined;
}

// ---------- English cues ----------

const BE_PRESENT = ['am', 'are', 'is', 'are', 'are', 'are'];
const BE_PAST = ['was', 'were', 'was', 'were', 'were', 'were'];
// شما is plural and also the polite "you" to one person, so "You all" alone misleads.
const SUBJ = ['I', 'You', 'He/she', 'We', 'You (plural/polite)', 'They'];

function third(base: string): string {
  const [w = '', ...rest] = base.split(' ');
  const irregular: Record<string, string> = { have: 'has', do: 'does', go: 'goes' };
  let s = irregular[w];
  if (!s) s = /(s|sh|ch|x|o)$/.test(w) ? `${w}es` : /[^aeiou]y$/.test(w) ? `${w.slice(0, -1)}ies` : `${w}s`;
  return [s, ...rest].join(' ');
}

function enBase(v: Verb): string { return v.enBase ?? v.en; }

/** A short English cue that makes the expected form unique: subject, time and verb. */
export function englishCue(v: Verb, f: Form, p: Person): string {
  const i = idx(p);
  const subj = SUBJ[i]!;
  const base = enBase(v);
  const be = base === 'be' || base.startsWith('be ');
  const rest = be ? base.slice(2).trim() : '';
  const s3 = p === '3s';
  switch (f) {
    case 'present': return be ? `${subj} ${BE_PRESENT[i]} ${rest}`.trim() + (rest ? '' : ' (here)') : `${subj} ${s3 ? third(base) : base} (usually)`;
    case 'negPresent': return be ? `${subj} ${BE_PRESENT[i]} not ${rest}`.trim() + (rest ? '' : ' (here)') : `${subj} ${s3 ? "doesn't" : "don't"} ${base}`;
    case 'past': return `${subj} ${be ? `${BE_PAST[i]} ${rest}`.trim() : v.enPast} (yesterday)`;
    case 'negPast': return be ? `${subj} ${BE_PAST[i]} not ${rest}`.trim() + ' (yesterday)' : `${subj} didn't ${base} (yesterday)`;
    case 'subjunctive': return `${subj} should ${base}`;
    case 'presProg': return `${subj} ${BE_PRESENT[i]} ${v.enIng} right now`;
    case 'pastProg': return `${subj} ${BE_PAST[i]} ${v.enIng} (when I called)`;
    case 'imperfect': return `${subj} used to ${base}`;
    case 'presPerfect': return `${subj} ${s3 ? 'has' : 'have'} ${v.enPp} (already)`;
    case 'pastPerfect': return `${subj} had ${v.enPp} (before that)`;
    case 'imperative': return p === '2s' ? `${cap(base)}! (to a friend)` : `${cap(base)}! (to a group, or politely)`;
  }
}

const cap = (s: string) => s.charAt(0).toUpperCase() + s.slice(1);
