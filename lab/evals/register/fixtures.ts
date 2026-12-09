import type { Direction } from '../../src/core/fa';

/**
 * Synthetic fixtures for Register Switcher's polish call (written for Bolbol, accepted by the
 * learner on 9 Dec 2026). Each checks properties, not exact text: words that must appear
 * (`must`, every group needs one of its options) and words that must not (`mustNot`, whole words).
 */
export interface RegisterFixture { id: string; dir: Direction; input: string; must: string[][]; mustNot: string[] }

export const FIXTURES: RegisterFixture[] = [
  // spoken → written
  { id: 'f-goal-after-verb', dir: 'toFormal', input: 'دیروز رفتم خونه‌ی مامانم.', must: [['خانه', 'خانه‌ی']], mustNot: ['خونه', 'خونه‌ی'] },
  { id: 'f-want-clitic', dir: 'toFormal', input: 'می‌خوام فردا باهات حرف بزنم.', must: [['می‌خواهم'], ['با تو', 'با شما']], mustNot: ['می‌خوام', 'باهات'] },
  { id: 'f-past-cont', dir: 'toFormal', input: 'نمی‌دونستم که اون اینجا کار می‌کنه.', must: [['نمی‌دانستم'], ['می‌کند']], mustNot: ['نمی‌دونستم', 'می‌کنه', 'اون'] },
  { id: 'f-ra-ru', dir: 'toFormal', input: 'کتابا رو گذاشتم رو میز.', must: [['کتاب‌ها را'], ['روی میز']], mustNot: ['کتابا', 'رو'] },
  { id: 'f-ye-subj', dir: 'toFormal', input: 'یه چیزی بهت بگم؟', must: [['یک چیزی', 'چیزی'], ['بگویم']], mustNot: ['یه', 'بهت', 'بگم'] },
  { id: 'f-going-out', dir: 'toFormal', input: 'الان دارم می‌رم بیرون، بعداً بهت زنگ می‌زنم.', must: [['می‌روم']], mustNot: ['می‌رم', 'بهت'] },
  { id: 'f-copula-plural', dir: 'toFormal', input: 'بچه‌ها خیلی خسته‌ان.', must: [['خسته‌اند', 'خسته هستند']], mustNot: ['خسته‌ان'] },
  { id: 'f-object-clitic', dir: 'toFormal', input: 'چرا اینو بهم نگفتی؟', must: [['این را'], ['به من']], mustNot: ['اینو', 'بهم'] },
  // written → spoken
  { id: 's-dont-know', dir: 'toSpoken', input: 'من نمی‌دانم چه باید بکنم.', must: [['نمی‌دونم']], mustNot: ['نمی‌دانم'] },
  { id: 's-goes', dir: 'toSpoken', input: 'او فردا به تهران می‌رود.', must: [['می‌ره']], mustNot: ['می‌رود'] },
  { id: 's-object', dir: 'toSpoken', input: 'این کتاب را به من بده.', must: [['این کتابو', 'این کتاب رو', 'اینو']], mustNot: ['را'] },
  { id: 's-copula', dir: 'toSpoken', input: 'هوا امروز بسیار سرد است.', must: [['سرده']], mustNot: ['است', 'بسیار'] },
  { id: 's-question', dir: 'toSpoken', input: 'آیا شما هم می‌آیید؟', must: [['میاین', 'میاید', 'می‌آین', 'می‌آید']], mustNot: ['آیا', 'می‌آیید'] },
  { id: 's-an-un', dir: 'toSpoken', input: 'نان را از نانوایی خریدم.', must: [['نونو', 'نون رو']], mustNot: ['نان', 'را'] },
  { id: 's-they-home', dir: 'toSpoken', input: 'آنها دیروز به خانه برگشتند.', must: [['اونا'], ['خونه']], mustNot: ['آنها', 'خانه'] },
  { id: 's-want-say', dir: 'toSpoken', input: 'می‌خواهم یک چیزی به تو بگویم.', must: [['می‌خوام'], ['یه'], ['بگم']], mustNot: ['می‌خواهم', 'بگویم', 'یک'] },
];
