import type { ComponentChildren } from 'preact';
import type { ReadParagraph, ReadWord } from '../core/read';

/**
 * A text where every Persian word is a tap target (`<FaText tap>` in the specs): known words plain,
 * seen words dotted, unknown words underlined in saffron, target words in the accent colour.
 */
export function ReadText({ paragraphs, onTap, active, aside, big }: {
  paragraphs: ReadParagraph[];
  onTap: (w: ReadWord) => void;
  active?: string;
  /** Something after each paragraph (e.g. a per-paragraph register toggle). */
  aside?: (i: number) => ComponentChildren;
  big?: boolean;
}) {
  return (
    <div class={`read-text${big ? ' big' : ''}`} dir="rtl" lang="fa">
      {paragraphs.map((p, i) => (
        <div class="read-para">
          <p class="fa">
            {p.sentences.map((s, si) => (
              <span class="read-sentence">
                {si > 0 && ' '}
                {s.parts.map((x) => typeof x === 'string' ? x : (
                  <button type="button" class={`w w-${x.state}`} aria-pressed={active === x.id} onClick={() => onTap(x)}>{x.text}</button>
                ))}
              </span>
            ))}
          </p>
          {aside?.(i)}
        </div>
      ))}
    </div>
  );
}
