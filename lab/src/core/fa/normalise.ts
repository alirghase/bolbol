import { HARAKAT, ZWNJ } from './chars';

const LETTERS: Record<string, string> = {
  'ي': 'ی', // Arabic yeh
  'ى': 'ی', // alef maksura
  'ك': 'ک', // Arabic kaf
  'ة': 'ه', // teh marbuta
  'أ': 'ا',
  'إ': 'ا',
  'ٱ': 'ا',
  'ۀ': 'هٔ', // heh with yeh above → heh + hamza above (single form)
};
const LETTER_RE = new RegExp(`[${Object.keys(LETTERS).join('')}]`, 'g');

/** Arabic-Indic ٠–٩ and Persian ۰–۹ → ASCII. */
const DIGITS = /[٠-٩۰-۹]/g;
function asciiDigit(d: string): string {
  const c = d.charCodeAt(0);
  return String(c >= 0x06f0 ? c - 0x06f0 : c - 0x0660);
}

/**
 * Safe, deterministic normalisation for anything stored or compared.
 * Letters, digits and invisible characters only. It never changes words, so it is
 * safe on learner text (see CLAUDE.md, rule 6). Idempotent.
 */
export function normalise(s: string): string {
  return s
    .normalize('NFC')
    .replace(LETTER_RE, (ch) => LETTERS[ch] ?? ch)
    .replace(/ـ/g, '') // tatweel
    .replace(DIGITS, asciiDigit)
    .replace(/[‍‎‏﻿]/g, '') // ZWJ, LRM, RLM, BOM
    .replace(/[ \t]*‌[‌ \t]*/g, ZWNJ) // spaces around ZWNJ, doubled ZWNJ
    .replace(new RegExp(`^${ZWNJ}+|${ZWNJ}+$`, 'gm'), ''); // ZWNJ at the start or end of a line
}

/**
 * Lookup key: normalise, strip harakat and ZWNJ, lowercase Latin.
 * Matches how Persian 1000's glossary.json keys are built.
 */
export function key(s: string): string {
  return normalise(s).replace(HARAKAT, '').split(ZWNJ).join('').toLowerCase().trim();
}

/** ASCII digits → Persian digits, for display of Persian content only. */
export function toFaDigits(s: string | number): string {
  return String(s).replace(/[0-9]/g, (d) => String.fromCharCode(0x06f0 + Number(d)));
}

/** True when more than half the letters are Latin (Finglish or English input). */
export function mostlyLatin(s: string): boolean {
  const latin = (s.match(/[A-Za-z]/g) ?? []).length;
  const persian = (s.match(/[؀-ۿ]/g) ?? []).length;
  return latin + persian > 0 && latin / (latin + persian) > 0.5;
}

/** Find letters that should never be stored (Arabic ي/ك). Used by post-processing checks. */
export function hasArabicLetters(s: string): boolean {
  return /[يك]/.test(s);
}
