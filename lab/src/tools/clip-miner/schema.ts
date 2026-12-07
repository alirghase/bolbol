import { z } from 'zod';

/**
 * Clip Miner's `extract` output (docs/tools/07-clip-miner.md). Segment times stay on the device:
 * the segments are cut locally (core/listen/segment.ts) and Claude returns one clean line per
 * given segment number, so bounds can't drift.
 */
export const ClipOut = z.object({
  segments: z.array(z.object({
    i: z.number().int().describe('The segment number given in <segments>'),
    fa: z.string().describe('What was said, in colloquial Tehrani spelling as written in chats; uncertain words marked [?]'),
    en: z.string().describe('Natural English translation'),
  })),
  glosses: z.array(z.object({
    form: z.string().describe('The word as it appears in your cleaned segment'),
    gloss: z.string().describe('English meaning in context, at most 5 words'),
    tr: z.string().describe('Finglish with vowels'),
  })),
  reduced: z.array(z.object({
    form: z.string().describe('Contracted or reduced form as said, e.g. میره'),
    full: z.string().describe('Full written form, e.g. می‌رود'),
  })),
});
export type ClipOut = z.infer<typeof ClipOut>;
