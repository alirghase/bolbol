import { z } from 'zod';
import { CardDraft, ErrorItem, ErrorType } from '../../core/claude/schemas';

/** Daftar output (docs/tools/03-daftar.md). Caps (top3 ≤ 3, cards ≤ 12) are enforced after parsing. */
export const DaftarOut = z.object({
  corrected: z.string().describe('The entry with the smallest changes that make it correct and natural in the register'),
  errors: z.array(ErrorItem),
  top3: z.array(z.object({ point: z.string(), type: ErrorType })),
  spoken: z.string().describe('The whole entry as a native Tehrani would naturally say it'),
  formal: z.string().describe('The whole entry in standard written Persian'),
  praise: z.string(),
  cards: z.array(CardDraft),
});
export type DaftarOut = z.infer<typeof DaftarOut>;
