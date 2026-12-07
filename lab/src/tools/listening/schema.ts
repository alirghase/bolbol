import { z } from 'zod';

/**
 * A generated dialogue (docs/tools/15-graded-listening.md, Generation). Counts the spec fixes
 * (2 speakers, 3 questions, 3 options) are asked for in the prompt and checked after parsing,
 * because structured outputs don't take tuple or length constraints.
 */
export const DialogueOut = z.object({
  title: z.string().describe('Short English title'),
  speakers: z.array(z.string()).describe('Exactly two first names: a woman (speaker 0) and a man (speaker 1)'),
  turns: z.array(z.object({
    s: z.number().int().describe('0 or 1: who speaks'),
    fa: z.string().describe('The line in spoken Tehrani, written as said'),
    en: z.string().describe('English translation of the line'),
  })),
  questions: z.array(z.object({
    q: z.string().describe('Gist question in simple spoken Persian'),
    options: z.array(z.string()).describe('Exactly three short answers in Persian'),
    answer: z.number().int().describe('Index 0–2 of the right option'),
  })).describe('Exactly three'),
  targets: z.array(z.object({
    word: z.string().describe('A target word as it appears in the dialogue'),
    gloss: z.string().describe('English meaning, at most 5 words'),
    tr: z.string().describe('Finglish with vowels'),
  })),
});
export type DialogueOut = z.infer<typeof DialogueOut>;
