import { z } from 'zod';
import { ERROR_TYPES } from '../fa/taxonomy';

/**
 * Shared output shapes (docs/core/claude.md, Prompt conventions). Limits like "≤ 10 cards" are
 * stated in prompts and enforced after parsing, because structured outputs don't support
 * every JSON Schema constraint.
 */
export const CardDraft = z.object({
  fa: z.string().describe('Spoken Tehrani form, Persian letters, ZWNJ'),
  en: z.string(),
  formal: z.string().optional().describe('Only if it differs a lot from fa'),
  tr: z.string().describe('Finglish with vowels'),
  note: z.string().optional().describe('At most 15 words, English'),
  kind: z.enum(['phrase', 'fix', 'sentence']),
  wrong: z.string().optional().describe('For fix cards: what the learner said'),
  words: z.array(z.string()).describe('Content words taught, in Persian'),
  why: z.string().describe('One line: why this card'),
});
export type CardDraft = z.infer<typeof CardDraft>;

export const ErrorType = z.enum(ERROR_TYPES);

export const ErrorItem = z.object({
  type: ErrorType,
  wrong: z.string().describe("The learner's exact words"),
  right: z.string().describe('The natural correction in the target register'),
  context: z.string().describe('The whole sentence, corrected'),
  explanation: z.string().describe('At most 25 words, English'),
  severity: z.number().int().describe('1 minor, 2 noticeable, 3 meaning lost'),
  selfCorrected: z.boolean(),
  at: z.number().optional().describe('Seconds into the audio, if from audio'),
});
export type ErrorItem = z.infer<typeof ErrorItem>;

export function clampSeverity(n: number): 1 | 2 | 3 {
  return n <= 1 ? 1 : n >= 3 ? 3 : 2;
}
