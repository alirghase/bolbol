import { describe, expect, it } from 'vitest';
import { dedupeDrafts, wordKeys } from './cards';
describe('cards', () => {
    it('dedupes against existing cards by fa.key, keeps fix cards first and caps', () => {
        const drafts = [
            { fa: 'یه کم', kind: 'phrase' }, { fa: 'می‌رم خونه', kind: 'fix' }, { fa: 'میرم خونه', kind: 'phrase' },
            { fa: 'جدی؟', kind: 'phrase' }, { fa: 'بریم', kind: 'phrase' },
        ];
        const out = dedupeDrafts(drafts, new Set(['جدی']), 2);
        expect(out.map((d) => d.fa)).toEqual(['می‌رم خونه', 'یه کم']);
    });
    it('builds word keys without ZWNJ', () => {
        expect(wordKeys('نمی‌دونم چی کار کنم')).toEqual(['نمیدونم', 'چی', 'کار', 'کنم']);
    });
});
