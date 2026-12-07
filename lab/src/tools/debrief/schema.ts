import { z } from 'zod';
import { CardDraft, ErrorItem, ErrorType } from '../../core/claude/schemas';

/** Cleanup (extract route): one turn per item; a long undiarised segment may become several turns. */
export const CleanupOut = z.object({
  turns: z.array(z.object({
    from: z.number().int().describe('Index of the input segment this turn comes from'),
    speaker: z.enum(['learner', 'partner']),
    clean: z.string(),
    english: z.array(z.string()).describe('English words or phrases used, in Latin script'),
    uncertain: z.array(z.string()).describe('Words you are unsure were heard right'),
  })),
});
export type CleanupOut = z.infer<typeof CleanupOut>;

/** Analysis (correct route). */
export const AnalysisOut = z.object({
  errors: z.array(ErrorItem.extend({ partnerCorrected: z.boolean() })),
  englishFallbacks: z.array(z.object({ en: z.string(), fa: z.string(), at: z.number() })),
  topFixes: z.array(z.object({ pattern: z.string(), type: ErrorType, examples: z.array(z.string()) })),
  partnerPhrases: z.array(z.object({ fa: z.string(), en: z.string(), at: z.number() })),
  markedMoments: z.array(z.object({ at: z.number(), suggestion: z.string(), en: z.string() })),
  cards: z.array(CardDraft),
  praise: z.string(),
});
export type AnalysisOut = z.infer<typeof AnalysisOut>;
