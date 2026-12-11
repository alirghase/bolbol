import { describe, expect, it } from 'vitest';
import { normalise } from '../fa';
import { ERROR_TYPES } from '../fa/taxonomy';
import { FOCUS_ERRORS, focusCounts, focusFor } from './focus';
import { INTENSIVE, LIGHT, dayFor } from './plan';
const DAY = 86_400_000;
const NOW = Date.parse('2027-01-20T12:00:00Z');
describe('focus errors', () => {
    it('only uses types from the fixed taxonomy and Persian letters', () => {
        for (const f of FOCUS_ERRORS) {
            for (const t of f.types)
                expect(ERROR_TYPES).toContain(t);
            expect(f.label).toBe(normalise(f.label));
        }
    });
    it('counts the last 14 days against the 14 before, ignoring disputed rows', () => {
        const rows = [
            { type: 'verb.subjunctive', at: NOW - 1 * DAY },
            { type: 'verb.subjunctive', at: NOW - 3 * DAY, disputed: true },
            { type: 'verb.subjunctive', at: NOW - 20 * DAY },
            { type: 'verb.subjunctive', at: NOW - 40 * DAY },
            { type: 'ezafe.extra', at: NOW - 2 * DAY },
            { type: 'ezafe.missing', at: NOW - 2 * DAY },
            { type: 'word.order', at: NOW - 2 * DAY },
        ];
        const c = Object.fromEntries(focusCounts(rows, NOW).map((f) => [f.id, [f.recent, f.before]]));
        expect(c).toEqual({ subjunctive: [1, 1], ezafe: [2, 0], place: [0, 0], taarof: [0, 0], english: [0, 0] });
    });
});
describe('day blocks', () => {
    it('gives every intensive and light block its own habit number', () => {
        for (const track of ['intensive', 'light']) {
            const d = dayFor('2026-12-16', track);
            expect(d).toHaveLength((track === 'light' ? LIGHT : INTENSIVE).length);
            expect(new Set(d.map((b) => b.habit)).size).toBe(d.length);
        }
        expect(dayFor('2026-12-16', 'light').map((b) => b.habit)).toEqual([2, 5, 6, 7, 10]);
    });
    it("uses this week's topic, listening, writing and tool once the plan has started", () => {
        const d = dayFor('2026-12-16'); // week 1, Wednesday
        const by = (h) => d.find((b) => b.habit === h);
        expect(by(5).detail).toContain('Chores you have to do this week');
        expect(by(6).detail).toMatch(/Graded Listening/);
        expect(by(7).detail).toMatch(/Five sentences/);
        expect(by(10).tool).toBe('verb-ladder');
        expect(by(4).tool).toBe('mirror');
    });
    it('keeps the generic lines before week 1', () => {
        const d = dayFor('2026-12-11');
        expect(d.find((b) => b.habit === 5).detail).not.toMatch(/^Today:/);
    });
});
describe('focus for the correcting tools', () => {
    it("names this week's structure and the exam's errors, unless Settings overrides", () => {
        const f = focusFor('2026-12-16');
        expect(f[0]).toMatch(/^this week's structure: Subjunctive/);
        expect(f.slice(1)).toHaveLength(FOCUS_ERRORS.length);
        expect(focusFor('2026-12-11')).toHaveLength(FOCUS_ERRORS.length); // before week 1
        expect(focusFor('2026-12-16', ['ezafe.missing'])).toEqual(['ezafe.missing']);
    });
});
