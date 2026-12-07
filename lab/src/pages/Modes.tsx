import { toolBySlug } from '../tools/registry';
import { FaText } from '../ui/FaText';
import { Icon } from '../ui/Icon';

/**
 * The four modes on Today: each a small game of its own (design.md §6, Mode tile).
 * A mode opens its first built tool; until one is built it says "Soon".
 */
interface Mode {
  id: 'phrases' | 'mining' | 'verbs' | 'speaking';
  name: string;
  fa: string;
  line: string;
  icon: string;
  /** Tools that play this mode, best first. The first ready one opens. */
  tools: string[];
}

export const MODES: Mode[] = [
  { id: 'phrases', name: 'Phrases', fa: 'هزار جمله', line: 'Everyday phrases, say and grade', icon: 'phrases', tools: ['phrases'] },
  { id: 'mining', name: 'Sentence mining', fa: 'شکار جمله', line: 'Catch real lines from Majid and clips', icon: 'clip-miner', tools: ['mine', 'clip-miner', 'majid'] },
  { id: 'verbs', name: 'Verbs', fa: 'نردبان فعل', line: 'Fast spoken conjugation', icon: 'verb-ladder', tools: ['verb-ladder'] },
  { id: 'speaking', name: 'Speaking', fa: 'حرف زدن', line: 'Debrief chats and calls', icon: 'speak', tools: ['mirror', 'debrief', 'sara'] },
];

export function Modes() {
  return (
    <section class="modes" aria-label="Modes">
      {MODES.map((m) => {
        const ready = m.tools.map((s) => toolBySlug(s)).find((t) => t?.status === 'ready');
        const first = m.tools.map((s) => toolBySlug(s)).find(Boolean);
        const href = ready ? ready.href ?? `#/tool/${ready.slug}` : `#/tool/${first?.slug ?? ''}`;
        return (
          <a key={m.id} class={`mode mode-${m.id}${ready ? '' : ' soon'}`} href={href}>
            <div class="mode-top">
              <span class="mode-icon"><Icon name={m.icon} size={22} /></span>
              {!ready && <span class="mode-soon">Soon</span>}
            </div>
            <FaText as="div" class="mode-fa">{m.fa}</FaText>
            <div class="mode-name">{m.name}</div>
            <div class="mode-line">{m.line}</div>
          </a>
        );
      })}
    </section>
  );
}
