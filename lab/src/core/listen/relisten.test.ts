import { describe, expect, it } from 'vitest';
import type { ContentRow } from '../db/types';
import { relistenDue } from './relisten';

const at = (iso: string) => new Date(iso).getTime();
const row = (id: string, doneAt?: string, extra: Partial<ContentRow> = {}): ContentRow =>
  ({ id, kind: 'clip', title: id, register: 'spoken', status: 'done', ...(doneAt ? { doneAt: at(doneAt) } : {}), ...extra });

describe('next-day re-listen (Clip Miner acceptance 6)', () => {
  const now = at('2026-12-08T09:00:00Z');
  it('brings back clips finished before today, within a week, not yet re-heard', () => {
    const due = relistenDue([
      row('yesterday', '2026-12-07T20:00:00Z'),
      row('today', '2026-12-08T08:00:00Z'),
      row('old', '2026-11-20T08:00:00Z'),
      row('rated', '2026-12-07T08:00:00Z', { relisten: { at: now, clarity: 4 } }),
      row('unfinished'),
      row('story', '2026-12-07T08:00:00Z', { kind: 'story' }),
    ], now);
    expect(due.map((c) => c.id)).toEqual(['yesterday']);
  });
  it('uses the London day: 23:30 UK yesterday is yesterday', () => {
    expect(relistenDue([row('late', '2026-12-07T23:30:00Z')], at('2026-12-08T00:30:00Z')).length).toBe(1);
  });
});
