import { describe, expect, it } from 'vitest';
import { encodeWav, joinPcm, trimSilence } from './pcm';
describe('joinPcm', () => {
    it('lays clips end to end with the gap between them and reports exact spans', () => {
        const rate = 1000;
        const { samples, spans } = joinPcm([new Float32Array(1500), new Float32Array(2000), new Float32Array(500)], rate, 0.3);
        expect(spans).toEqual([{ start: 0, end: 1.5 }, { start: 1.8, end: 3.8 }, { start: 4.1, end: 4.6 }]);
        expect(samples.length).toBe(4600);
    });
});
describe('trimSilence', () => {
    it('cuts quiet edges but keeps a margin', () => {
        const p = new Float32Array(1000);
        p.fill(0.5, 300, 700);
        const t = trimSilence(p, 1000, 0.01, 0.05);
        expect(t.length).toBe(400 + 100);
    });
});
describe('encodeWav', () => {
    it('writes a 16-bit mono header and the samples', async () => {
        const wav = encodeWav(new Float32Array([0, 0.5, -0.5, 1]), 16000);
        const v = new DataView(await wav.arrayBuffer());
        expect(wav.size).toBe(44 + 8);
        expect(v.getUint32(24, true)).toBe(16000);
        expect(v.getUint16(22, true)).toBe(1);
        expect(v.getInt16(46, true)).toBe(16383);
        expect(v.getInt16(48, true)).toBe(-16384);
    });
});
