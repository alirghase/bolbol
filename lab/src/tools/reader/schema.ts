import { z } from 'zod';

/** A generated graded story (docs/tools/09-graded-reader.md), plus English per paragraph and the names used. */
export const StoryOut = z.object({
  title: z.string().describe('Short title in spoken Persian'),
  titleEn: z.string().describe('The title in English'),
  paragraphs: z.array(z.object({
    spoken: z.string().describe('Natural Tehrani as written in chats'),
    formal: z.string().describe('The same paragraph in standard written Persian'),
    en: z.string().describe('Natural English translation of the paragraph'),
  })),
  questions: z.array(z.object({ q: z.string(), a: z.string() })).describe('Exactly 3, in simple spoken Persian'),
  targetsUsed: z.array(z.string()).describe('Target words as they appear in the spoken text'),
  names: z.array(z.string()).describe('Names of people and places used'),
});
export type StoryOut = z.infer<typeof StoryOut>;

/** The shared library's story files (public/data/graded). */
export const LibraryStory = z.object({
  id: z.string(), level: z.enum(['A2', 'B1', 'B2']), theme: z.string(), title: z.string(), titleFa: z.string(),
  targets: z.array(z.string()),
  names: z.array(z.string()).default([]),
  paragraphs: z.array(z.object({ spoken: z.string(), formal: z.string(), en: z.string() })).min(1),
  questions: z.array(z.object({ q: z.string(), a: z.string() })),
});
export type LibraryStory = z.infer<typeof LibraryStory>;
