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

/** A family mission run adds goal ticks and target-structure counts to the same analysis. */
export const MissionAnalysisOut = AnalysisOut.extend({
  goals: z.array(z.object({ met: z.boolean(), evidence: z.string() })).describe('One per line of <mission_goals>, same order'),
  structure: z.object({ right: z.number().int(), wrong: z.number().int() }).describe('Learner uses of <target_structure>'),
});
export type MissionAnalysisOut = z.infer<typeof MissionAnalysisOut>;

/** "So far" note for long chats (extract route). */
export const SummaryOut = z.object({ note: z.string() });
