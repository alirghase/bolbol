import type { StoryRequest } from '../../src/tools/reader/logic';

/**
 * Synthetic story requests for Graded Reader (written for Bolbol, accepted by the learner on
 * 9 Dec 2026). The learner's known words are the real starting point (Persian 1000's glossary);
 * `targets` are seeded as words being learned, the way the lexicon holds them.
 */
export interface ReaderFixture { id: string; req: StoryRequest; targets: string[] }

export const FIXTURES: ReaderFixture[] = [
  { id: 'family-150', req: { theme: 'family', length: 150, budget: 5, register: 'spoken' }, targets: ['مهمونی', 'عروسی', 'خاله', 'دعوت', 'کادو'] },
  { id: 'work-150', req: { theme: 'work', length: 150, budget: 5, register: 'both' }, targets: ['جلسه', 'مدیر', 'گزارش', 'مرخصی', 'حقوق'] },
  { id: 'tehran-300', req: { theme: 'Tehran life', length: 300, budget: 6, register: 'spoken' }, targets: ['مترو', 'شلوغ', 'کرایه', 'آلودگی', 'کوچه'] },
  { id: 'food-150', req: { theme: 'food', length: 150, budget: 5, register: 'spoken' }, targets: ['ادویه', 'دستور', 'سرخ', 'قابلمه', 'مزه'] },
  { id: 'travel-300', req: { theme: 'travel', length: 300, budget: 6, register: 'both' }, targets: ['بلیت', 'چمدون', 'فرودگاه', 'پرواز', 'پاسپورت'] },
  { id: 'friends-150', req: { theme: 'friends', length: 150, budget: 5, register: 'spoken' }, targets: ['دلخور', 'آشتی', 'قرار', 'شوخی', 'رفاقت'] },
  { id: 'news-300', req: { theme: 'news-like', length: 300, budget: 5, register: 'formal' }, targets: ['دولت', 'افزایش', 'کاهش', 'اعلام', 'بازار'] },
  { id: 'folk-150', req: { theme: 'folk tale', length: 150, budget: 5, register: 'formal' }, targets: ['پادشاه', 'جنگل', 'گرگ', 'چوپان', 'گوسفند'] },
  { id: 'diaspora-300', req: { theme: 'the diaspora', length: 300, budget: 5, register: 'both' }, targets: ['غربت', 'دلتنگ', 'مهاجرت', 'ریشه', 'لهجه'] },
  { id: 'tehran-150-small', req: { theme: 'Tehran life', length: 150, budget: 3, register: 'formal' }, targets: ['نونوایی', 'صف', 'تاکسی'] },
];
