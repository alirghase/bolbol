import { describe, expect, it, vi } from 'vitest';
import { DEFAULT_NOTIFY, londonAt, newTopic, nudgeTimes, publish, syncNudges, type NotifySettings } from './ntfy';

describe('London times', () => {
  it('handles GMT in winter and BST in summer', () => {
    expect(new Date(londonAt('2026-12-07', '20:00')).toISOString()).toBe('2026-12-07T20:00:00.000Z');
    expect(new Date(londonAt('2027-06-05', '20:00')).toISOString()).toBe('2027-06-05T19:00:00.000Z');
    // The day the clocks go forward (28 March 2027).
    expect(new Date(londonAt('2027-03-28', '20:30')).toISOString()).toBe('2027-03-28T19:30:00.000Z');
  });
});

describe('evening nudge times', () => {
  const morning = Date.parse('2026-12-07T09:00:00Z');
  it('queues tonight and tomorrow when nothing is ticked yet', () => {
    expect(nudgeTimes('2026-12-07', false, '20:00', morning).map((t) => new Date(t).toISOString().slice(0, 16)))
      .toEqual(['2026-12-07T20:00', '2026-12-08T20:00']);
  });
  it('skips tonight once a habit is ticked, or once the time has passed', () => {
    const want = ['2026-12-08T20:00', '2026-12-09T20:00'];
    expect(nudgeTimes('2026-12-07', true, '20:00', morning).map((t) => new Date(t).toISOString().slice(0, 16))).toEqual(want);
    expect(nudgeTimes('2026-12-07', false, '20:00', Date.parse('2026-12-07T21:00:00Z')).map((t) => new Date(t).toISOString().slice(0, 16))).toEqual(want);
  });
});

function fakeFetch() {
  return vi.fn(async (_url: string, _init?: RequestInit) => new Response('{}', { status: 200 }));
}

describe('ntfy', () => {
  const n: NotifySettings = { ...DEFAULT_NOTIFY, topic: 'bolbol-test' };
  it('makes long random topics', () => {
    expect(newTopic()).toMatch(/^bolbol-[a-z2-9]{20}$/);
    expect(newTopic()).not.toBe(newTopic());
  });
  it('publishes JSON to the server root so Persian titles survive', async () => {
    const f = fakeFetch();
    await publish(n, { title: 'Bolbol · آفرین!', body: 'hi', at: 1_800_000_000_000, sequenceId: 's1' }, f as unknown as typeof fetch);
    const [url, init] = f.mock.calls[0]!;
    expect(url).toBe('https://ntfy.sh/');
    expect(JSON.parse(init!.body as string)).toEqual({ topic: 'bolbol-test', title: 'Bolbol · آفرین!', message: 'hi', delay: '1800000000', sequence_id: 's1' });
  });
  it('queues two nudges, then does nothing until they need to move', async () => {
    const f = fakeFetch();
    const now = Date.parse('2026-12-07T09:00:00Z');
    const got = await syncNudges(n, '2026-12-07', false, undefined, now, f as unknown as typeof fetch);
    expect(got).toHaveLength(2);
    expect(f).toHaveBeenCalledTimes(2);
    expect(await syncNudges({ ...n, scheduled: got }, '2026-12-07', false, undefined, now, f as unknown as typeof fetch)).toBeUndefined();
    expect(f).toHaveBeenCalledTimes(2);
    // A habit ticked: both move a day on, replacing the queued ones by sequence ID.
    const moved = await syncNudges({ ...n, scheduled: got }, '2026-12-07', true, undefined, now, f as unknown as typeof fetch);
    expect(moved![0]).toBe(got![1]);
    expect(JSON.parse(f.mock.calls[2]![1]!.body as string).sequence_id).toBe('bolbol-nudge-1');
  });
  it('cancels queued nudges when switched off', async () => {
    const f = fakeFetch();
    expect(await syncNudges({ ...n, nudge: false, scheduled: [1, 2] }, '2026-12-07', false, undefined, 0, f as unknown as typeof fetch)).toEqual([]);
    expect(f.mock.calls.map((c) => [c[0], c[1]!.method])).toEqual([
      ['https://ntfy.sh/bolbol-test/bolbol-nudge-1', 'DELETE'], ['https://ntfy.sh/bolbol-test/bolbol-nudge-2', 'DELETE'],
    ]);
  });
  it('says why a publish failed', async () => {
    const f = vi.fn(async () => new Response('', { status: 429 }));
    await expect(publish(n, { title: 't', body: 'b' }, f as unknown as typeof fetch)).rejects.toThrow(/429/);
  });
});
