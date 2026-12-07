import { z } from 'zod';
import { CardDraft, ErrorItem } from '../../core/claude/schemas';

/** Fluency Mirror output (docs/tools/05-fluency-mirror.md). Caps (fixes ≤ 3, cards ≤ 6) are enforced after parsing. */
export const MirrorOut = z.object({
  fixes: z.array(z.object({
    what: z.string().describe('What to do next time, one line'),
    why: z.string().describe('Why it matters, at most 25 words'),
    examples: z.array(z.object({ said: z.string(), better: z.string() })),
  })),
  errors: z.array(ErrorItem),
  rewrite: z.string().describe('Natural spoken Tehrani rewrite of the final round'),
  cards: z.array(CardDraft),
  praise: z.string(),
});
export type MirrorOut = z.infer<typeof MirrorOut>;
