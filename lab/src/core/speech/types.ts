/** A transcript as every provider returns it (docs/core/speech.md). Times in seconds. */
export interface Transcript {
  provider: TranscriberId;
  model: string;
  text: string;
  segments: { start?: number; end?: number; speaker?: string; text: string; words?: { w: string; start: number; end: number; p?: number }[] }[];
  durationSec?: number;
}

export type TranscriberId = 'openai' | 'azure' | 'bridge';

export interface TranscribeOpts {
  diarise?: boolean;
  speakers?: number;
  /** names, topic words, ≤ 200 chars */
  hint?: string;
  signal?: AbortSignal;
}

export interface Transcriber {
  id: TranscriberId;
  label: string;
  caps: { words: boolean; diarise: boolean; maxMb: number };
  transcribe(audio: Blob, opts?: TranscribeOpts): Promise<Transcript>;
}

/** A failure the UI can explain in one line. */
export class TranscribeError extends Error {
  constructor(public provider: TranscriberId, public kind: 'key' | 'network' | 'too-big' | 'refused' | 'unsupported' | 'other', message: string) {
    super(message);
  }
}
