import { speakAzure, VOICES, type AzureSpeechKey } from './tts';

/**
 * Offline audio for Persian 1000 (the Phrases screen at phrases/). Azure renders each phrase once,
 * and the mp3 goes into the origin's Cache Storage under phrases/audio/<id>.mp3. The phrase screen
 * (no build, same origin) plays from that cache first, so review works outdoors with no signal and
 * on iPhones, which have no Persian device voice. About 26,000 characters for the 754 core phrases:
 * well inside Azure's free 500,000 a month.
 */
export const PHRASE_AUDIO_CACHE = 'bolbol-phrase-audio';

export const phraseAudioUrl = (id: string, base = location.href) => new URL(`phrases/audio/${encodeURIComponent(id)}.mp3`, base).href;

export async function cachedPhraseIds(): Promise<Set<string>> {
  if (typeof caches === 'undefined') return new Set();
  const c = await caches.open(PHRASE_AUDIO_CACHE);
  const ids = (await c.keys()).map((r) => decodeURIComponent(r.url.split('/audio/')[1]?.replace(/\.mp3$/, '') ?? ''));
  return new Set(ids.filter(Boolean));
}

export interface AudioJob { done: number; total: number; failed: number; error?: string }

/** Render every phrase not cached yet, three at a time. Stops on a key or quota error; anything done stays cached. */
export async function downloadPhraseAudio(
  phrases: { id: string; fa: string }[], cred: AzureSpeechKey | undefined, onProgress: (j: AudioJob) => void, signal?: AbortSignal,
): Promise<AudioJob> {
  const have = await cachedPhraseIds();
  const todo = phrases.filter((p) => !have.has(p.id));
  const job: AudioJob = { done: phrases.length - todo.length, total: phrases.length, failed: 0 };
  onProgress({ ...job });
  const cache = await caches.open(PHRASE_AUDIO_CACHE);
  let i = 0;
  const worker = async () => {
    while (i < todo.length && !job.error && !signal?.aborted) {
      const p = todo[i++]!;
      try {
        const { blob } = await speakAzure(p.fa, VOICES.female, cred, { tool: 'p1000', signal });
        await cache.put(phraseAudioUrl(p.id), new Response(blob, { headers: { 'content-type': 'audio/mpeg' } }));
        job.done++;
      } catch (e) {
        const code = (e as { kind?: string }).kind;
        if (code === 'no-key' || code === 'key' || code === 'quota') job.error = (e as Error).message;
        else job.failed++;
      }
      onProgress({ ...job });
    }
  };
  await Promise.all([worker(), worker(), worker()]);
  return job;
}
