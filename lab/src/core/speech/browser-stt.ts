import { normalise } from '../fa/normalise';

/**
 * The browser's own speech recognition (Web Speech API, fa-IR). Free and the fastest way to hear a
 * short turn, because words stream in while you talk and it stops by itself when you go quiet.
 * Chrome and Edge send the audio to their own service; Safari support depends on the device's
 * languages. Used by Sara when no speech key is set up, and as the low-latency option.
 */

// The Web Speech recognition types aren't in TypeScript's DOM lib yet, so this is the small part we use.
interface RecResult { isFinal: boolean; 0: { transcript: string } }
interface RecEvent { resultIndex: number; results: { length: number; [i: number]: RecResult } }
interface Rec {
  lang: string; continuous: boolean; interimResults: boolean; maxAlternatives: number;
  onresult: ((e: RecEvent) => void) | null;
  onerror: ((e: { error: string }) => void) | null;
  onend: (() => void) | null;
  start(): void; stop(): void; abort(): void;
}
type RecCtor = new () => Rec;

function ctor(): RecCtor | undefined {
  const w = globalThis as unknown as { SpeechRecognition?: RecCtor; webkitSpeechRecognition?: RecCtor };
  return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}

export function canRecognise(): boolean {
  return !!ctor();
}

export interface Listening {
  /** Stop listening and resolve with what was heard (empty if nothing). */
  stop(): void;
  cancel(): void;
  /** Resolves when recognition ends, by itself after a pause or after stop(). */
  done: Promise<string>;
}

export class RecogniseError extends Error {
  constructor(public kind: 'denied' | 'no-speech' | 'network' | 'unsupported' | 'other', message: string) {
    super(message);
  }
}

/** Listen for one turn. `onInterim` gets the words heard so far, for a live caption. */
export function listen(onInterim?: (text: string) => void): Listening {
  const C = ctor();
  if (!C) {
    return { stop() {}, cancel() {}, done: Promise.reject(new RecogniseError('unsupported', "This browser can't recognise speech. Type instead, or add a speech key in Settings.")) };
  }
  const rec = new C();
  rec.lang = 'fa-IR';
  rec.continuous = true; // we stop it ourselves after a pause, so short hesitations don't cut you off
  rec.interimResults = true;
  rec.maxAlternatives = 1;
  let finals = '';
  let interim = '';
  let cancelled = false;
  const done = new Promise<string>((resolve, reject) => {
    rec.onresult = (e) => {
      interim = '';
      for (let i = e.resultIndex; i < e.results.length; i++) {
        const r = e.results[i]!;
        if (r.isFinal) finals += `${r[0].transcript} `;
        else interim += r[0].transcript;
      }
      onInterim?.(normalise(`${finals}${interim}`.trim()));
    };
    rec.onerror = (e) => {
      if (cancelled || e.error === 'aborted') return;
      if (e.error === 'no-speech') return; // onend follows with an empty result
      const kind = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : e.error === 'network' ? 'network' : e.error === 'language-not-supported' ? 'unsupported' : 'other';
      const msg = kind === 'denied' ? 'Microphone access was blocked. Allow it in the browser, or type instead.'
        : kind === 'network' ? "Couldn't reach the browser's speech service. Check your connection, or type instead."
        : kind === 'unsupported' ? "This browser doesn't recognise Persian. Type instead, or add an OpenAI or Azure key in Settings."
        : `Speech recognition stopped (${e.error}). Try again or type.`;
      reject(new RecogniseError(kind, msg));
    };
    rec.onend = () => resolve(cancelled ? '' : normalise(`${finals}${interim}`.trim()));
  });
  rec.start();
  return {
    stop: () => rec.stop(),
    cancel: () => { cancelled = true; rec.abort(); },
    done,
  };
}

export interface Captioning {
  /** Stop and resolve with everything heard (empty if nothing or unsupported). */
  stop(): Promise<string>;
  cancel(): void;
}

/**
 * Caption a long monologue with the browser's recogniser: it ends by itself after a pause, so this
 * restarts it until stop() and keeps every part. Never throws: on an error it stops listening and
 * keeps what it has, so a recording still works when captions don't (a fallback when no key is set).
 */
export function captionAll(onText?: (text: string) => void, start: (onInterim?: (t: string) => void) => Listening = listen): Captioning {
  if (!canRecognise() && start === listen) return { stop: async () => '', cancel() {} };
  let parts: string[] = [];
  let current: Listening | null = null;
  let stopped = false;
  let finished: () => void = () => {};
  const allDone = new Promise<void>((r) => { finished = r; });
  const text = () => normalise(parts.join(' ').replace(/\s+/g, ' ').trim());
  let emptyRuns = 0;
  const next = () => {
    if (stopped) { finished(); return; }
    const began = Date.now();
    const l = start((t) => onText?.(normalise(`${text()} ${t}`.trim())));
    current = l;
    l.done.then((t) => {
      if (t) parts = [...parts, t];
      // A recogniser that ends at once with nothing, again and again, isn't going to work: stop.
      emptyRuns = !t && Date.now() - began < 1000 ? emptyRuns + 1 : 0;
      if (emptyRuns >= 5) stopped = true;
      onText?.(text());
      next();
    }, () => { stopped = true; finished(); });
  };
  next();
  return {
    stop: async () => {
      stopped = true;
      current?.stop();
      await Promise.race([allDone, new Promise((r) => setTimeout(r, 1500))]);
      return text();
    },
    cancel: () => { stopped = true; current?.cancel(); finished(); },
  };
}
