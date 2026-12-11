import { db } from '../db/schema';
import { ulid } from '../db/id';
/**
 * Text to speech (docs/core/speech.md, tts.ts): Azure's Persian neural voices over the REST
 * endpoint, every render cached in `ttsCache`, characters logged in `apiLog` so Settings and
 * Graded Listening can show the month against the 0.5 M free tier. Web Speech is the fallback.
 */
export const VOICES = { female: 'fa-IR-DilaraNeural', male: 'fa-IR-FaridNeural' };
/** Azure F0 free tier for neural voices, characters per calendar month. */
export const FREE_TIER_CHARS = 500_000;
/** MP3 so renders can be joined end to end into one playable file (dialogues, the passive pack). */
export const OUTPUT_FORMAT = 'audio-24khz-48kbitrate-mono-mp3';
export class TtsError extends Error {
    kind;
    constructor(kind, message) {
        super(message);
        this.kind = kind;
    }
}
const esc = (s) => s.replace(/&/g, '&amp;').replace(/</g, '&lt;').replace(/>/g, '&gt;').replace(/"/g, '&quot;');
/** One voice, one line. Rate is left to the player (playbackRate keeps pitch), so one render serves every speed. */
export function ssml(text, voice, pauseAfterMs = 0) {
    const pause = pauseAfterMs ? `<break time="${pauseAfterMs}ms"/>` : '';
    return `<speak version="1.0" xml:lang="fa-IR"><voice name="${voice}">${esc(text)}${pause}</voice></speak>`;
}
/**
 * Characters Azure bills for a render: the spoken text. Microsoft bills SSML text, not the tags
 * around it (speech.md); a break counts as nothing. Logged per call, so the monthly figure is ours.
 */
export function billableChars(text) {
    return [...text].length;
}
export async function sha256(s) {
    const buf = await crypto.subtle.digest('SHA-256', new TextEncoder().encode(s));
    return [...new Uint8Array(buf)].map((b) => b.toString(16).padStart(2, '0')).join('');
}
export const ttsKey = (voice, text, pauseAfterMs = 0) => sha256(`${voice}|1|${pauseAfterMs}|${text}`);
/** Render (or fetch from cache) one line. The second play of anything makes no Azure call. */
export async function speakAzure(text, voice, cred, opts) {
    const k = await ttsKey(voice, text, opts.pauseAfterMs);
    const hit = await db.ttsCache.get(k);
    if (hit)
        return { key: k, blob: hit.blob, cached: true };
    if (!cred?.key)
        throw new TtsError('no-key', 'Add your Azure Speech key in Settings to hear the Persian voices.');
    let res;
    try {
        res = await fetch(`https://${cred.region || 'uksouth'}.tts.speech.microsoft.com/cognitiveservices/v1`, {
            method: 'POST',
            headers: { 'Ocp-Apim-Subscription-Key': cred.key, 'Content-Type': 'application/ssml+xml', 'X-Microsoft-OutputFormat': OUTPUT_FORMAT },
            body: ssml(text, voice, opts.pauseAfterMs),
            signal: opts.signal,
        });
    }
    catch (e) {
        if (e instanceof DOMException && e.name === 'AbortError')
            throw e;
        throw new TtsError('network', "Couldn't reach Azure. Check your connection and try again.");
    }
    const chars = billableChars(text);
    await db.apiLog.add({ id: ulid(), at: Date.now(), tool: opts.tool, provider: 'azure', model: voice, chars: res.ok ? chars : 0, costUsd: 0, ok: res.ok });
    if (res.status === 401 || res.status === 403)
        throw new TtsError('key', 'Azure refused the key. Check the key and region in Settings.');
    if (res.status === 429)
        throw new TtsError('quota', 'Azure says too many requests (or the free tier is used up). Wait a minute and retry.');
    if (!res.ok)
        throw new TtsError('other', `Azure said ${res.status}. Try again.`);
    const blob = new Blob([await res.arrayBuffer()], { type: 'audio/mpeg' });
    await db.ttsCache.put({ key: k, blob, voice, chars, at: Date.now() });
    return { key: k, blob, cached: false };
}
/** Azure characters rendered this calendar month (the free tier's period). */
export async function azureCharsThisMonth(now = new Date()) {
    const start = new Date(now.getFullYear(), now.getMonth(), 1).getTime();
    const rows = await db.apiLog.where('at').aboveOrEqual(start).toArray();
    return rows.filter((r) => r.provider === 'azure' && r.chars).reduce((n, r) => n + (r.chars ?? 0), 0);
}
export function freeTierLevel(chars) {
    return chars >= FREE_TIER_CHARS ? 'over' : chars >= FREE_TIER_CHARS * 0.8 ? 'warn' : 'ok';
}
// ---------- device voices (fallback) ----------
export function deviceVoices() {
    if (typeof speechSynthesis === 'undefined')
        return [];
    return speechSynthesis.getVoices().filter((v) => v.lang.toLowerCase().startsWith('fa'));
}
/** Speak with the device's Persian voice. Resolves when done (or at once if there is none). */
export function speakDevice(text, opts = {}) {
    const voices = deviceVoices();
    if (!voices.length)
        return Promise.resolve();
    return new Promise((resolve) => {
        const u = new SpeechSynthesisUtterance(text);
        const v = voices[(opts.voiceIndex ?? 0) % voices.length];
        u.voice = v;
        u.lang = v.lang;
        u.rate = opts.rate ?? 1;
        u.onend = () => resolve();
        u.onerror = () => resolve();
        speechSynthesis.speak(u);
    });
}
