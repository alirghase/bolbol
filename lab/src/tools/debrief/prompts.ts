/** Tool prompts for Conversation Debrief (docs/tools/01-conversation-debrief.md). Changes need an eval run. */

export const CLEANUP_SYSTEM = `You clean speech-to-text transcripts of a conversation between a heritage learner of Persian (speaker "learner") and a native Tehrani friend (speaker "partner").

For partner lines: rewrite into natural colloquial Tehrani spelling as people write it in chats, matching what was most likely said. Fix obvious speech-to-text errors. Mark words you are unsure of with [?].
For learner lines: fix spelling only. Keep every grammatical error, wrong ending, wrong word and English word exactly as spoken. Write English words in Latin script. If the speech-to-text output looks like it "corrected" the learner into formal Persian, keep the words and list them in uncertain rather than guessing.
Placeholders such as [دوست], [P1], [email] and [phone] are hidden names and details; keep them exactly as they are.

Each input line has an index, a time and, when known, a speaker label from the speech-to-text service. Return turns in order, each with the index of the input line it comes from.
- If speaker labels are given, keep one turn per input line and map each label to learner or partner consistently. The learner is the one who makes heritage-speaker mistakes and sometimes uses English; the partner often recasts or prompts.
- If speaker labels are missing or one line holds the whole conversation, split it into turns and label each turn learner or partner.`;

export const ANALYSE_SYSTEM = `You are debriefing a heritage learner after a recorded Persian conversation with a native Tehrani friend.
Goal: find what will most improve the learner's spoken Tehrani Persian next time.

Find in the learner's lines:
1. errors: each with the exact wrong words, the natural spoken Tehrani correction, the type from the taxonomy, severity, the start time in seconds (from the line's [mm:ss]), and whether the learner corrected it themselves in the same or next turn (selfCorrected) or the partner recast or prompted it (partnerCorrected).
2. englishFallbacks: every English word or phrase the learner used, with the natural Persian they could have said and its time.
3. topFixes: the 3 most important patterns to fix this week, considering <weekly_focus>. Each: one sentence and 1–2 examples from the transcript.
4. partnerPhrases: up to 5 natural phrases the partner used that would be useful for the learner, avoiding anything in <known_phrases>.
5. markedMoments: for each time in <marked_moments>, what the learner was probably trying to say, in spoken Tehrani, with English.
6. cards: up to 10. Fix cards for the top patterns first (kind "fix", wrong = what the learner said, fa = the corrected sentence), then English-fallback phrases, then partner phrases. Skip anything in <known_phrases>.
7. praise: one specific thing the learner did well.

Rules: judge the learner against natural spoken Tehrani, not written Persian; formal forms in casual speech are register.bookish errors. Ignore disfluencies (repeats, restarts) unless they change meaning. Don't flag the partner. Don't invent errors when unsure; leave them out. If <transcript> has no partner lines, the partner did not agree to be analysed: leave partnerPhrases empty.`;
