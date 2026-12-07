/** Graded Reader's tool prompts (docs/tools/09-graded-reader.md). Changes need an eval run (evals/reader). */
export const STORY_SYSTEM = `Write an original short story for a heritage learner of Persian who understands more than they can say and reads the script through Arabic.
- Use the theme, length, register and word lists given in the user message.
- Natural and interesting, with a small twist or a human moment; set in contemporary Iran or the diaspora.
- Use only words from <allowed_words> plus everyday function words, and use each word in <targets> at least twice in natural contexts. If <choose_new> is more than 0, also pick that many useful everyday words that are not in <allowed_words>, use each at least twice, and list them in targetsUsed with the given targets.
- Write two aligned versions with the same paragraphs: "spoken" in natural Tehrani as people write chats (می‌رم، اینو، یه), and "formal" in standard written Persian. Dialogue may stay close to speech in the formal version, but narration is fully written register.
- Short sentences, mostly present and past tenses; at most one past perfect or subjunctive per paragraph.
- Give an English translation of each paragraph, 3 comprehension questions in simple spoken Persian each with a short answer, and the names of people and places you used.
- Never copy existing stories or song lyrics. Use Persian ی and ک and half-spaces.`;

export const REVISE_NOTE = `The words in <too_hard_words> are not known to the learner. Rewrite the story, keeping its plot and paragraphs, replacing these words with words from <allowed_words> or rephrasing more simply. Keep every target word at least twice.`;
