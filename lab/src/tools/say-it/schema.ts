import { z } from 'zod';

/** Haiku's look at a close call in Say It Fast. */
export const JudgeOut = z.object({
  verdict: z.enum(['right', 'formal', 'close', 'miss']).describe('right = natural spoken Persian with the same meaning; formal = right meaning but written/formal register; close = nearly, one word wrong or missing; miss = different meaning'),
  tip: z.string().describe('At most 12 words of English: what to change, or empty if right'),
});
export type JudgeOut = z.infer<typeof JudgeOut>;
