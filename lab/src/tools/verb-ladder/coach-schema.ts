import { z } from 'zod';
import { ErrorType } from '../../core/claude/schemas';
import { FORMS, PERSONS } from '../../core/fa/verbs';
import { KINDS, PATTERNS } from './coach-prompts';

/** One Persian line with its Finglish and English. */
export const Line = z.object({
  fa: z.string().describe('Persian script, spoken Tehrani unless asked otherwise, Persian ی/ک, ZWNJ'),
  tr: z.string().describe('Transliteration: aa long a, oo long u, gh, kh, sh, \' for ع'),
  en: z.string(),
});
export type Line = z.infer<typeof Line>;

export const Feedback = z.object({
  verdict: z.enum(['correct', 'almost', 'wrong']),
  heard: z.string().describe("The learner's answer, in Persian script (or their English for fa-en)"),
  right: Line,
  formal: z.string().describe('Written form if it differs from right.fa, else ""'),
  note: z.string().describe('Correct: a few words. Wrong/almost: the one rule, 1–2 sentences'),
  parts: z.array(z.string()).describe('Breakdown of the key verb in reading order, e.g. ["ب","رس","یم"]; [] when correct'),
  example: Line.nullable().describe('When correct: one short related example sentence'),
  errorType: ErrorType.nullable(),
});
export type Feedback = z.infer<typeof Feedback>;

export const Summary = z.object({
  mastered: z.array(z.string()),
  review: z.array(z.string()),
  line: z.string(),
});
export type Summary = z.infer<typeof Summary>;

export const Question = z.object({
  kind: z.enum(KINDS),
  ask: z.string().describe('The instruction in English, short'),
  fa: z.string().describe('Persian sentence to show large, ___ for a blank, or ""'),
  faTr: z.string(),
  hint: z.string(),
  answers: z.array(Line).describe('Accepted answers, most natural spoken first'),
  verb: z.string(),
  form: z.enum([...FORMS, 'other']),
  person: z.enum([...PERSONS, 'none']),
  pattern: z.enum(PATTERNS),
});
export type Question = z.infer<typeof Question>;

export const CoachTurn = z.object({
  feedback: Feedback.nullable(),
  summary: Summary.nullable(),
  question: Question,
});
export type CoachTurn = z.infer<typeof CoachTurn>;
