import { describe, expect, it } from 'vitest';
import { redact, restore } from './redact';
describe('redact', () => {
    const names = ['مریم', 'Maryam'];
    it('hides the friend and other names in all written forms', () => {
        const { text } = redact('سارا گفت سارارو دیدم، ساراست؟ Sara said hi. با مریم و Maryam رفتیم.', names, 'سارا');
        expect(text).not.toMatch(/سارا|مریم|Maryam/);
        expect(text).toContain('[دوست]رو');
        expect(text).toContain('[دوست]ست؟');
    });
    it('handles Arabic letters, ZWNJ and case', () => {
        const { text } = redact('عليرضا‌رو دیدم و ALIREZA', ['علیرضا', 'alireza']);
        expect(text).not.toMatch(/علیرضا|alireza/i);
    });
    it('does not touch names inside other words', () => {
        expect(redact('آرامش', ['آرام']).text).toBe('آرامش'.replace(/^آرام/, '[P1]'));
        expect(redact('بیارام', ['آرام']).text).toBe('بیارام');
    });
    it('hides emails and phone numbers', () => {
        const { text } = redact('ایمیلم a.b@x.com و شماره‌م 07700 900123', []);
        expect(text).toBe('ایمیلم [email] و شماره‌م [phone]');
    });
    it('restores names for display', () => {
        const r = redact('سارا اومد', [], 'سارا');
        expect(restore(r.text, r.redactions)).toBe('سارا اومد');
    });
});
