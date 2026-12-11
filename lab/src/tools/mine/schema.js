import { z } from 'zod';
/** Glosses for mined sentences (docs/tools/19-sentence-mining.md). One item per sentence, in order. */
export const MineOut = z.object({
    items: z.array(z.object({
        i: z.number().int().describe('The sentence number given in <sentences>'),
        register: z.enum(['spoken', 'formal']).describe('Register of the sentence as given'),
        spoken: z.string().describe('The sentence in spoken Tehrani; exactly the input if it is already spoken'),
        en: z.string().describe('Natural English translation'),
        tr: z.string().describe('Finglish of the spoken sentence, with vowels'),
        targets: z.array(z.object({
            word: z.string().describe('The target word exactly as it appears in the given sentence'),
            inSpoken: z.string().describe('The same word as it appears in the spoken sentence'),
            lemma: z.string().describe('Dictionary form (infinitive for verbs)'),
            gloss: z.string().describe('English meaning in this sentence, at most 5 words'),
            tr: z.string().describe('Finglish of inSpoken'),
        })),
    })),
});
