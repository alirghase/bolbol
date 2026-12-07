import { normalise } from '../fa/normalise';

export interface Redaction { placeholder: string; original: string }

const LETTER = '[\\u0600-\\u06ffA-Za-z]';
const EMAIL = /[\w.+-]+@[\w-]+\.[\w.]+/g;
const PHONE = /(?:\+|00)?\d[\d\s-]{8,}\d/g;

function escape(s: string): string {
  return s.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

/**
 * Replace configured names (and phone numbers and emails) with placeholders before any text
 * leaves the device (privacy-and-sharing.md, rule 3). Names match at the start of a word, so
 * clitics and suffixes stay attached: «سارارو» → «[دوست]رو», «ساراست» → «[دوست]ست».
 * The mapping stays local and restores names in the UI.
 */
export function redact(text: string, names: string[], friendName?: string): { text: string; redactions: Redaction[] } {
  const redactions: Redaction[] = [];
  let out = normalise(text);
  const all = [...new Set([friendName, ...names].filter((n): n is string => !!n && n.trim().length > 1).map((n) => normalise(n.trim())))]
    .sort((a, b) => b.length - a.length); // longest first, so «سارا جان» wins over «سارا»
  let n = 0;
  for (const name of all) {
    const placeholder = name === (friendName && normalise(friendName.trim())) ? '[دوست]' : `[P${++n}]`;
    const re = new RegExp(`(?<!${LETTER})${escape(name)}`, 'giu');
    if (re.test(out)) {
      out = out.replace(re, placeholder);
      redactions.push({ placeholder, original: name });
    }
  }
  out = out.replace(EMAIL, (m) => { redactions.push({ placeholder: '[email]', original: m }); return '[email]'; });
  out = out.replace(PHONE, (m) => { redactions.push({ placeholder: '[phone]', original: m }); return '[phone]'; });
  return { text: out, redactions };
}

/** Put names back for display. Emails and phone numbers stay hidden. */
export function restore(text: string, redactions: Redaction[]): string {
  let out = text;
  for (const r of redactions) if (r.placeholder.startsWith('[P') || r.placeholder === '[دوست]') out = out.split(r.placeholder).join(r.original);
  return out;
}
