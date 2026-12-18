import { db } from '../db/schema';
import { ulid } from '../db/id';
import type { ToolSlug } from '../db/types';

/**
 * Text to speech (docs/core/speech.md, tts.ts): Azure's Persian neural voices over the REST
 * endpoint, every render cached in `ttsCache`, characters logged in `apiLog` so Settings and
 * Graded Listening can show the month against the 0.5 M free tier. Web Speech is the fallback.
 */

export const VOICES = { female: 'fa-IR-DilaraNeural', male: 'fa-IR-FaridNeural' } as const;
export type Voice = (typeof VOICES)[keyof typeof VOICES];

/** Azure F0 free tier for neural voices, characters per calendar month. */
export const FREE_TIER_CHARS = 500_000;
/** MP3 so renders can be joined end to end into one playable file (dialogues, the passive pack). */
export const OUTPUT_FORMAT = 'audio-24khz-48kbitrate-mono-mp3';

export class TtsError extends Error {
  constructor(public kind: 'no-key' | 'key' | 'network' | 'quota' | 'other', message: string) {
    super(message);
  }
}

const esc = (s: string) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');

/** One voice, one line. Rate is left to the player (playbackRate keeps pitch), so one render serves every speed. */
export function ssml(text: string, voice: Voice, pauseAfterMs = 0): string {
  const pause = pauseAfterMs ? `<break time="${pauseAfterMs}ms"/>` : '';
  return `<speak version="1.0" xml:lang="fa-IR"><voice name="${voice}">${esc(text)}${pause}</voice></speak>`;
}

/**
 * Characters Azure bills for a render: the spoken text. Microsoft bills SSML text, not the tags
 * around it (speech.md); a break counts as nothing. Logged per call, so the monthly figure is ours.
 */
export function billableChars(text: string): number {
  return [...text].length;
}

export async function sha256(s: string): Promise<string> {
  const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
  return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}

export const ttsKey = (voice: Voice, text: string, pauseAfterMs = 0) => sha256(`${voice}|1|${pauseAfterMs}|${text}`);

export interface AzureSpeechKey { key: string; region: string }

/** Render (or fetch from cache) one line. The second play of anything makes no Azure call. */
export async function speakAzure(
  text: string, voice: Voice, cred: AzureSpeechKey | undefined, opts: { tool: ToolSlug; pauseAfterMs?: number; signal?: AbortSignal },
): Promise<{ key: string; blob: Blob; cached: boolean }> {
  const k = await ttsKey(voice, text, opts.pauseAfterMs);
  const hit = await db.ttsCache.get(k);
  if (hit) return { key: k, blob: hit.blob, cached: true };
  if (!cred?.key) throw new TtsError('no-key', 'Add your Azure Speech key in Settings to hear the Persian voices.');
  let res: Response;
  try {
    res = await fetch(`https://${cred.region || 'uksouth'}.tts.speech.microsoft.com/cognitiveservices/v1`, {
      method: 'POST',
      headers: { 'Ocp-Apim-Subscription-Key': cred.key, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': OUTPUT_FORMAT },
      body: ssml(text, voice, opts.pauseAfterMs),
      signal: opts.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new TtsError('network', "Couldn't reach Azure. Check your connection and try again.");
  }
  const chars = billableChars(text);
  await db.apiLog.add({ id: ulid(), at: Date.now(), tool: opts.tool, provider: 'azure', model: voice, chars: res.ok ? chars : 0, costUsd: 0, ok: res.ok });
  if (res.status === 401 || res.status === 403) throw new TtsError('key', 'Azure refused the key. Check the key and region in Settings.');
  if (res.status === 429) throw new TtsError('quota', 'Azure says too many requests (or the free tier is used up). Wait a minute and retry.');
  if (!res.ok) throw new TtsError('other', `Azure said ${res.status}. Try again.`);
  const blob = new Blob([await res.arrayBuffer()], { type: 'audio/mpeg' });
  await db.ttsCache.put({ key: k, blob, voice, chars, at: Date.now() });
  return { key: k, blob, cached: false };
}

/**
 * The same Persian neural voices, free, through the bridge on the learner's Mac (lab/bridge POST
 * /speak, edge-tts). Shares the cache with Azure, so a line rendered either way plays offline later.
 */
export async function speakBridge(
  text: string, voice: Voice, bridge: { url?: string; token?: string }, opts: { signal?: AbortSignal } = {},
): Promise<{ key: string; blob: Blob; cached: boolean }> {
  const k = await ttsKey(voice, text);
  const hit = await db.ttsCache.get(k);
  if (hit) return { key: k, blob: hit.blob, cached: true };
  if (!bridge.token) throw new TtsError('no-key', 'The bridge on your Mac is not paired yet.');
  const form = new FormData();
  form.append('text', text);
  form.append('voice', voice);
  let res: Response;
  try {
    res = await fetch(`${(bridge.url || 'http://localhost:8765').replace(/\/$/, '')}/speak`, {
      method: 'POST', headers: { Authorization: `Bearer ${bridge.token}` }, body: form, signal: opts.signal,
    });
  } catch (e) {
    if (e instanceof DOMException && e.name === 'AbortError') throw e;
    throw new TtsError('network', "Couldn't reach the bridge on your Mac. Is it still running?");
  }
  if (res.status === 404) throw new TtsError('other', 'This bridge is too old to speak. Restart it to update.');
  if (!res.ok) throw new TtsError('other', `The bridge said ${res.status}: ${(await res.text().catch(() => '')).slice(0, 160)}`);
  const blob = new Blob([await res.arrayBuffer()], { type: 'audio/mpeg' });
  await db.ttsCache.put({ key: k, blob, voice, chars: 0, at: Date.now() });
  return { key: k, blob, cached: false };
}

/** Azure characters rendered this calendar month (the free tier's period). */
export async function azureCharsThisMonth(now = new Date()): Promise<number> {
  const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
  const rows = await db.apiLog.where('at').aboveOrEqual(start).toArray();
  return rows.filter((r) => r.provider === 'azure' && r.chars).reduce((n, r) => n + (r.chars ?? 0), 0);
}

export function freeTierLevel(chars: number): 'ok' | 'warn' | 'over' {
  return chars >= FREE_TIER_CHARS ? 'over' : chars >= FREE_TIER_CHARS * 0.8 ? 'warn' : 'ok';
}

// ---------- device voices (fallback) ----------

export function deviceVoices(): SpeechSynthesisVoice[] {
  if (typeof speechSynthesis === 'undefined') return [];
  return speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('fa'));
}

/** Speak with the device's Persian voice. Resolves when done (or at once if there is none). */
export function speakDevice(text: string, opts: { rate?: number; voiceIndex?: number } = {}): Promise<void> {
  const voices = deviceVoices();
  if (!voices.length) return Promise.resolve();
  return new Promise((resolve) => {
    const u = new SpeechSynthesisUtterance(text);
    const v = voices[(opts.voiceIndex ?? 0) % voices.length]!;
    u.voice = v;
    u.lang = v.lang;
    u.rate = opts.rate ?? 1;
    u.onend = () => resolve();
    u.onerror = () => resolve();
    speechSynthesis.speak(u);
  });
}
