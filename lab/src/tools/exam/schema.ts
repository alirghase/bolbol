import { z } from 'zod';
import { ErrorItem } from '../../core/claude/schemas';

const Criterion = z.object({
  score: z.number().int().describe('0–5, using the band descriptors'),
  evidence: z.string().describe("A short quote of the learner's own words that justifies the score, then at most 15 words of English"),
});

/** One examiner's marking of one answer (correct route). Each answer is marked twice, independently. */
export const MarkOut = z.object({
  criteria: z.object({
    task: Criterion.describe('Task achievement'),
    range: Criterion.describe('Range of grammar and vocabulary'),
    accuracy: Criterion.describe('Accuracy'),
    coherence: Criterion.describe('Coherence and fluency'),
    register: Criterion.describe('Register and form'),
  }),
  englishWords: z.number().int().describe('English words the learner used in place of Persian'),
  summary: z.string().describe('Two sentences, English: what the answer did and what held it back'),
  topFix: z.object({ wrong: z.string(), right: z.string(), why: z.string().describe('At most 20 words, English') }),
  errors: z.array(ErrorItem).describe('At most 8, the ones that cost the most marks'),
});
export type MarkOut = z.infer<typeof MarkOut>;

/** A fresh prompt of the same task type and level, for practice (generate route). */
export const SiblingOut = z.object({
  task: z.string().describe('The instruction, English, same length and level as the original'),
  lines: z.array(z.string()).describe('Persian lines the examiner says, same count as the original (empty if none)'),
});
export type SiblingOut = z.infer<typeof SiblingOut>;
