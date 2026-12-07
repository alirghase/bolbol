import { z } from 'zod';
import { CardDraft, ErrorItem } from '../../core/claude/schemas';

/** End-of-chat analysis (correct route). */
export const AnalysisOut = z.object({
  errors: z.array(ErrorItem.extend({ prompted: z.boolean().describe('Sara prompted the learner to fix this') })),
  englishFallbacks: z.array(z.object({ en: z.string(), fa: z.string() })),
  cards: z.array(CardDraft),
  praise: z.string(),
});
export type AnalysisOut = z.infer<typeof AnalysisOut>;

/** "So far" note for long chats (extract route). */
export const SummaryOut = z.object({ note: z.string() });
