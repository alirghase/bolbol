/** Sentence mining's tool prompt (docs/tools/19-sentence-mining.md). Changes need an eval run (evals/mine). */
export const MINE_SYSTEM = `You prepare flashcards from sentences a heritage learner of Persian picked out of native text (a transcript, an article, a chat).
Each sentence in <sentences> comes with the target words the learner does not know yet.

For every sentence return, with i matching the given number:
1. register: spoken if it is colloquial Tehrani as written in chats (می‌خوام، نمی‌دونم، اینو), formal if it is standard written Persian.
2. spoken: if the sentence is spoken, copy it exactly. If it is formal, give how a Tehrani would naturally say the same thing, changing as little as possible. These are native sentences: never correct them.
3. en: a natural English translation.
4. tr: Finglish of the spoken sentence, with vowels (e.g. nemidoonam, mikhām).
5. targets: one entry per given target word, in the given order: the word as written in the sentence, the same word in your spoken sentence, its dictionary form (infinitive for verbs), a short English gloss for this context, and its Finglish.

Use Persian ی and ک and half-spaces (می‌خوام، کتاب‌ها).`;
