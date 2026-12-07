import { z } from 'zod';

/** Claude's polish of the rules engine's draft (docs/tools/17-register-switcher.md). */
export const PolishOut = z.object({
  text: z.string().describe('The whole text in the target register'),
  en: z.string().describe('A natural English translation of the text'),
  changes: z.array(z.object({
    from: z.string().describe('The span in the draft'),
    to: z.string().describe('What it became'),
    why: z.string().describe('At most 20 words, English'),
  })).describe('Only changes beyond the draft'),
});
export type PolishOut = z.infer<typeof PolishOut>;
