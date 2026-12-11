/**
 * The fixed error taxonomy (docs/core/persian.md §7). Every analysing prompt picks from
 * these IDs and the Error Dashboard groups by family. Add types only with a migration note.
 */
export const ERROR_TYPES = [
    'verb.ending', 'verb.tense', 'verb.stem', 'verb.subjunctive', 'verb.compound', 'verb.negation', 'verb.progressive',
    'ezafe.missing', 'ezafe.extra',
    'object.ra', 'pronoun.clitic', 'word.order', 'preposition', 'number.classifier', 'plural.after-number',
    'register.bookish', 'register.too-casual',
    'lexical.wrong-word', 'lexical.false-friend', 'lexical.english-fallback', 'lexical.calque',
    'pragmatics.taarof', 'connector',
    'orthography.zwnj', 'orthography.letters', 'orthography.homophone',
    'pronunciation.q-gh', 'pronunciation.long-a', 'pronunciation.stress', 'pronunciation.vowel', 'pronunciation.v-w',
];
/** Family used for colours and grouping (ui.md ErrorPill). */
export function errorFamily(t) {
    if (t.startsWith('verb.'))
        return 'verb';
    if (t.startsWith('ezafe.') || t === 'object.ra')
        return 'ezafe/ra';
    if (t.startsWith('register.'))
        return 'register';
    if (t.startsWith('lexical.') || t === 'pragmatics.taarof' || t === 'connector')
        return 'lexical';
    if (t.startsWith('orthography.'))
        return 'orthography';
    if (t.startsWith('pronunciation.'))
        return 'pronunciation';
    return 'grammar';
}
