import { beforeEach, describe, expect, it } from 'vitest';
import { db } from '../../core/db';
import type { Transcriber } from '../../core/speech';
import { TranscribeError } from '../../core/speech';
import { pastTests, runTest, saveTest, summarise, summaryMarkdown } from './logic';

const fake = (id: 'openai' | 'azure', text: string, fail = false): Transcriber => ({
  id, label: id, caps: { words: id === 'azure', diarise: id === 'azure', maxMb: 25 },
  async transcribe() {
    if (fail) throw new TranscribeError(id, 'network', 'blocked by the browser');
    return { provider: id, model: 'm', text, segments: [{ text, speaker: 'S1', words: id === 'azure' ? [{ w: 'x', start: 0, end: 1 }] : undefined }, { text: '', speaker: id === 'azure' ? 'S2' : 'S1' }] };
  },
});

beforeEach(async () => {
  await db.delete();
  await db.open();
});

describe('transcription test', () => {
  it('scores each provider against the reference and keeps failures visible', async () => {
    const results = await runTest(new Blob(['x']), [fake('openai', 'من میرم خونه'), fake('azure', 'من می‌روم خانه'), fake('azure', '', true)], 'من می‌رم خونه', '');
    expect(results[0]?.wer?.wer).toBe(0);
    expect(results[1]?.wer?.wer).toBeCloseTo(2 / 3);
    expect(results[1]?.speakers).toBe(2);
    expect(results[2]?.error).toBe('blocked by the browser');
  });

  it('saves runs, records asr.wer and summarises per provider', async () => {
    const results = await runTest(new Blob(['x']), [fake('openai', 'سلام خوبی'), fake('azure', 'سلام')], 'سلام خوبی', '');
    await saveTest({ kind: 'monologue', name: 'clip 1', durationSec: 120, results }, 'سلام خوبی');
    const tests = await pastTests();
    expect(tests).toHaveLength(1);
    expect(await db.metrics.where('[name+at]').between(['asr.wer', 0], ['asr.wer', Infinity]).count()).toBe(2);
    const sum = summarise(tests);
    expect(sum[0]?.provider).toBe('openai');
    expect(sum[1]?.meanWer).toBe(0.5);
    const md = summaryMarkdown(sum, new Date('2026-12-12'));
    expect(md).toContain('| openai | 0% (1) | 0% |');
  });
});
