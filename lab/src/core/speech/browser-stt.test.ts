import { describe, expect, it } from 'vitest';
import { captionAll, type Listening } from './browser-stt';

/** A fake recogniser: each start() ends after a short pause with the next scripted phrase. */
function fake(script: (string | Error)[]) {
  let n = 0;
  return (onInterim?: (t: string) => void): Listening => {
    const item = script[n++];
    let stop: () => void = () => {};
    const done = new Promise<string>((resolve, reject) => {
      if (item === undefined) { stop = () => resolve(''); return; } // keeps listening until stop()
      if (item instanceof Error) { setTimeout(() => reject(item), 5); return; }
      onInterim?.(item);
      setTimeout(() => resolve(item), 5);
    });
    return { stop: () => stop(), cancel: () => stop(), done };
  };
}

describe('captionAll', () => {
  it('restarts after each pause and keeps every part of a long monologue', async () => {
    const seen: string[] = [];
    const c = captionAll((t) => seen.push(t), fake(['دیروز رفتم', 'بازار', 'میوه خریدم']));
    await new Promise((r) => setTimeout(r, 50));
    expect(await c.stop()).toBe('دیروز رفتم بازار میوه خریدم');
    expect(seen.at(-1)).toBe('دیروز رفتم بازار میوه خریدم');
  });

  it('never throws: an error keeps what was heard', async () => {
    const c = captionAll(undefined, fake(['رفتم', new Error('network')]));
    await new Promise((r) => setTimeout(r, 30));
    expect(await c.stop()).toBe('رفتم');
  });
});
