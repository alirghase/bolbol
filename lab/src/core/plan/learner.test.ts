import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../db/schema';
import type { ErrorRow } from '../db/types';
import { learnerFocus } from './learner';

const DAY = 86_400_000;
const NOW = Date.parse('2027-01-20T12:00:00Z');
const row = (id: string, daysAgo: number, wrong: string, extra: Partial<ErrorRow> = {}): ErrorRow => ({
  id, at: NOW - daysAgo * DAY, source: { tool: 'sara', id: 's1' }, channel: 'speech', type: 'verb.subjunctive',
  wrong, right: 'می‌خوام برم', context: '', explanation: '', severity: 2, selfCorrected: false, friendCorrected: false,
  correctUsesSince: 0, ...extra,
} as ErrorRow);

describe('learnerFocus reads the errors table', () => {
  beforeEach(async () => { await db.errors.clear(); });

  it('feeds my real errors into the focus, with names hidden', async () => {
    await db.errors.bulkAdd([row('a', 1, 'مریم می‌خواد می‌ره'), row('b', 40, 'too old')]);
    const f = await learnerFocus({ weeklyFocus: [], redactNames: ['مریم'], friendName: undefined }, '2027-01-20', NOW);
    const mine = f.find((l) => l.startsWith('my recent error'))!;
    expect(mine).toContain('verb.subjunctive (1×');
    expect(mine).toContain('[P1]');
    expect(mine).not.toContain('مریم');
    expect(f.join('\n')).not.toContain('too old');
  });

  it('returns the Settings override untouched', async () => {
    expect(await learnerFocus({ weeklyFocus: ['ezafe.missing'], redactNames: [] }, '2027-01-20', NOW)).toEqual(['ezafe.missing']);
  });
});
