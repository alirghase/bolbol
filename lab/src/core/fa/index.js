export * from './chars';
export { normalise, key, toFaDigits, mostlyLatin, hasArabicLetters } from './normalise';
export { repair } from './repair';
export { tokenise, wordCount, variantOf } from './tokenise';
export { ERROR_TYPES, errorFamily } from './taxonomy';
export { convert, registerScore, spokenOf, spokenKeys, RULES, FAMILY_LABEL } from './register';
export { REGISTER_PAIRS } from './register-corpus';
export { splitWord } from './lemma';
