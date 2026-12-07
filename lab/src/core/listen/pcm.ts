/**
 * Raw audio helpers: decode to mono at a fixed rate, cut, join and write WAV. Pure parts are
 * tested; decoding needs the browser's Web Audio.
 */

export function encodeWav(samples: Float32Array, rate: number): Blob {
  const buf = new ArrayBuffer(44 + samples.length * 2);
  const v = new DataView(buf);
  const str = (o: number, s: string) => [...s].forEach((c, i) => v.setUint8(o + i, c.charCodeAt(0)));
  str(0, 'RIFF'); v.setUint32(4, 36 + samples.length * 2, true); str(8, 'WAVE');
  str(12, 'fmt '); v.setUint32(16, 16, true); v.setUint16(20, 1, true); v.setUint16(22, 1, true);
  v.setUint32(24, rate, true); v.setUint32(28, rate * 2, true); v.setUint16(32, 2, true); v.setUint16(34, 16, true);
  str(36, 'data'); v.setUint32(40, samples.length * 2, true);
  for (let i = 0; i < samples.length; i++) {
    const x = Math.max(-1, Math.min(1, samples[i]!));
    v.setInt16(44 + i * 2, x < 0 ? x * 0x8000 : x * 0x7fff, true);
  }
  return new Blob([buf], { type: 'audio/wav' });
}

/** Join clips with a pause between them; returns where each one starts and ends (seconds). */
export function joinPcm(parts: Float32Array[], rate: number, gapSec = 0): { samples: Float32Array; spans: { start: number; end: number }[] } {
  const gap = Math.round(gapSec * rate);
  const total = parts.reduce((n, p) => n + p.length, 0) + gap * Math.max(0, parts.length - 1);
  const samples = new Float32Array(total);
  const spans: { start: number; end: number }[] = [];
  let at = 0;
  parts.forEach((p, i) => {
    samples.set(p, at);
    spans.push({ start: at / rate, end: (at + p.length) / rate });
    at += p.length + (i < parts.length - 1 ? gap : 0);
  });
  return { samples, spans };
}

/** Trim leading and trailing near-silence (TTS renders carry some), keeping a short margin. */
export function trimSilence(p: Float32Array, rate: number, threshold = 0.01, marginSec = 0.05): Float32Array {
  let a = 0;
  let b = p.length - 1;
  while (a < b && Math.abs(p[a]!) < threshold) a++;
  while (b > a && Math.abs(p[b]!) < threshold) b--;
  const m = Math.round(marginSec * rate);
  return p.subarray(Math.max(0, a - m), Math.min(p.length, b + m + 1));
}

/** Decode any audio the browser can play to mono samples at `rate`. */
export async function decodeMono(data: Blob | ArrayBuffer, rate = 16000): Promise<Float32Array> {
  const ab = data instanceof Blob ? await data.arrayBuffer() : data;
  const ctx = new OfflineAudioContext(1, 1, rate);
  const audio = await ctx.decodeAudioData(ab);
  if (audio.numberOfChannels === 1) return audio.getChannelData(0).slice();
  const out = new Float32Array(audio.length);
  for (let c = 0; c < audio.numberOfChannels; c++) {
    const ch = audio.getChannelData(c);
    for (let i = 0; i < ch.length; i++) out[i]! += ch[i]! / audio.numberOfChannels;
  }
  return out;
}

const isMp3 = (f: Blob) => f.type === 'audio/mpeg' || (f instanceof File && /\.mp3$/i.test(f.name));

/** Largest non-mp3 file we will decode whole on a phone to cut a window. */
export const MAX_DECODE_BYTES = 80 * 1024 * 1024;

export class WindowError extends Error {}

/**
 * Cut a window out of a long file as 16 kHz mono WAV: small to send to the transcriber and
 * exact to seek in. An mp3 is sliced by bytes around the window first, so a 30-minute
 * podcast is never decoded whole; other formats are decoded whole up to MAX_DECODE_BYTES.
 */
export async function cutWindow(file: Blob, start: number, length: number, durationSec?: number): Promise<{ wav: Blob; seconds: number }> {
  const rate = 16000;
  let src: Blob = file;
  let offset = start;
  if (isMp3(file) && durationSec && file.size > 4 * 1024 * 1024) {
    const bps = file.size / durationSec;
    const a = Math.max(0, Math.floor((start - 1) * bps));
    const b = Math.min(file.size, Math.ceil((start + length + 1) * bps));
    src = file.slice(a, b, 'audio/mpeg');
    offset = start - a / bps;
  } else if (file.size > MAX_DECODE_BYTES) {
    throw new WindowError('This file is too big to cut on a phone. Convert it to mp3 or trim it first.');
  }
  let pcm: Float32Array;
  try {
    pcm = await decodeMono(src, rate);
  } catch {
    throw new WindowError("This browser can't read that audio format. Try mp3 or m4a.");
  }
  const a = Math.max(0, Math.round(offset * rate));
  const cut = pcm.subarray(a, Math.min(pcm.length, a + Math.round(length * rate)));
  if (cut.length < rate) throw new WindowError('That part of the file is empty. Pick an earlier start.');
  return { wav: encodeWav(cut, rate), seconds: cut.length / rate };
}
