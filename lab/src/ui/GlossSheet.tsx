import { useEffect, useState } from 'preact/hooks';
import { createPortal } from 'preact/compat';
import { localGloss, lookupOne, translateSentence, sentenceCard, saveSentenceCard, type Gloss, type ReadWord, type SentenceOut } from '../core/read';
import { spokenOf, splitWord, type Lex } from '../core/fa';
import { markKnown } from '../core/srs/vocab';
import type { ToolSlug } from '../core/db';
import { settings } from './state';
import { FaText } from './FaText';
import { Icon } from './Icon';
import { hear } from './speak';

export interface SheetContext {
  tool: ToolSlug;
  sentence: string;
  lex?: Lex;
  url?: string;
  title?: string;
  sessionId?: string;
}

/**
 * Tap a word → its meaning in context, vowels, Finglish, parts, ezafe, notes for Arabic readers and
 * the spoken form; hear it, save the sentence (both registers) or mark the word known.
 */
export function GlossSheet({ word, ctx, prefetched, onClose, onKnown }: {
  word: ReadWord;
  ctx: SheetContext;
  prefetched?: Gloss;
  onClose: () => void;
  onKnown?: (w: ReadWord) => void;
}) {
  const [g, setG] = useState<Gloss | undefined>(prefetched);
  const [loading, setLoading] = useState(!prefetched);
  const [error, setError] = useState<string>();
  const [tr, setTr] = useState(settings.value.showFinglish);
  const [sent, setSent] = useState<SentenceOut>();
  const [sentBusy, setSentBusy] = useState(false);
  const [saved, setSaved] = useState<string>();
  const hasKey = !!settings.value.keys.anthropic;

  const load = async () => {
    setError(undefined);
    let got = prefetched ?? (await localGloss(word));
    setG(got);
    setLoading(!got);
    // The glossary has the meaning only: ask Claude for vowels, Finglish and ezafe when we can.
    if ((!got || got.from === 'glossary') && hasKey && navigator.onLine) {
      setLoading(true);
      try { got = await lookupOne(word, ctx.sentence, settings.value, ctx.tool); setG(got); } catch (e) { if (!got) setError(e instanceof Error ? e.message : String(e)); }
    }
    setLoading(false);
  };
  useEffect(() => { setSent(undefined); setSaved(undefined); setG(prefetched); load(); }, [word.id]);
  useEffect(() => {
    const esc = (e: KeyboardEvent) => e.key === 'Escape' && onClose();
    addEventListener('keydown', esc);
    return () => removeEventListener('keydown', esc);
  }, []);

  const split = splitWord(word.text, (k) => !!ctx.lex?.has(k));
  const spoken = spokenOf(word.text, ctx.lex);

  const whole = async () => {
    setSentBusy(true);
    try { setSent(await translateSentence(ctx.sentence, settings.value, ctx.tool)); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setSentBusy(false);
  };
  const save = async () => {
    setSentBusy(true);
    try {
      const s = sent ?? (await translateSentence(ctx.sentence, settings.value, ctx.tool));
      setSent(s);
      const card = sentenceCard({ ...s, original: ctx.sentence }, { tool: ctx.tool, ...(ctx.url ? { url: ctx.url } : {}), ...(ctx.title ? { title: ctx.title } : {}), ...(ctx.sessionId ? { sessionId: ctx.sessionId } : {}), word: { form: word.text, ...(g?.gloss ? { gloss: g.gloss } : {}) } });
      setSaved((await saveSentenceCard(card)) === 'saved' ? 'Saved: a sentence card with both registers.' : 'This sentence is already a card.');
    } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setSentBusy(false);
  };
  const known = async () => {
    await markKnown([{ form: word.text, key: word.key }]);
    onKnown?.(word);
    onClose();
  };

  // Rendered into <body> so it sits above the nav dock (main's animation makes its own stacking context).
  return createPortal(
    <>
      <div class="sheet-backdrop" onClick={onClose} />
      <section class="sheet" role="dialog" aria-label={`Meaning of ${word.text}`}>
        <div class="sheet-grip" aria-hidden="true" />
        <div class="row" style={{ alignItems: 'flex-start' }}>
          <div class="grow">
            <FaText as="div" class="sheet-word">{g?.vowelled || word.text}</FaText>
            {g?.vowelled && g.vowelled !== word.text && <div class="small faint">as written: <FaText>{word.text}</FaText></div>}
          </div>
          <button class="icon-btn" aria-label="Close" onClick={onClose}><Icon name="close" /></button>
        </div>

        {loading && !g ? <div class="muted">Looking it up…</div> : g ? (
          <>
            <div class="sheet-gloss">{g.gloss}</div>
            {g.tr && (tr ? <div class="finglish">{g.tr}</div> : <button class="link-btn small" onClick={() => setTr(true)}>Show Finglish</button>)}
          </>
        ) : (
          <div class="small muted">
            {error ?? (hasKey ? "You're offline. The meaning comes when you're back online." : <>Not in your word list yet. <a href="#/settings">Add your Anthropic key</a> to look up any word (about $0.001 each).</>)}
          </div>
        )}
        {error && g && <div class="error-box">{error}</div>}

        <div class="sheet-facts">
          {split.parts.length > 1 && (
            <div><span class="faint small">Parts</span> <FaText>{split.parts.join(' + ')}</FaText>{split.labels.length > 0 && <span class="small muted"> · {split.labels.join(', ')}</span>}</div>
          )}
          {(g?.lemma || split.verb) && (g?.lemma ?? split.lemma) !== word.text && (
            <div><span class="faint small">Dictionary form</span> <FaText>{g?.lemma ?? split.lemma}</FaText>{split.verb && <span class="small muted"> · {split.verb.en}</span>}</div>
          )}
          {g?.ezafe && <div><span class="faint small">Ezafe here</span> <FaText>{word.text}ِ</FaText> <span class="small muted">(‑e: “… of …”)</span></div>}
          {spoken && <div><span class="faint small">In speech</span> <FaText>{spoken}</FaText></div>}
          {g?.note && <div class="small"><span class="faint">For Arabic readers</span> · {g.note}</div>}
        </div>

        {sent && (
          <div class="rule-card" style={{ '--c': 'var(--accent)' } as Record<string, string>}>
            <div>{sent.en}</div>
            <div class="small"><span class="faint">Spoken</span> <FaText>{sent.spoken}</FaText></div>
            {sent.formal !== sent.spoken && <div class="small"><span class="faint">Written</span> <FaText>{sent.formal}</FaText></div>}
            {(tr || settings.value.showFinglish) && <div class="finglish">{sent.tr}</div>}
          </div>
        )}
        {saved && <div class="small" style={{ color: 'var(--success)' }}>{saved}</div>}

        <div class="row" style={{ gap: 8 }}>
          <button class="btn ghost sm" onClick={() => hear(word.text)}>Hear</button>
          <button class="btn ghost sm" onClick={() => hear(ctx.sentence, 0.85)}>Hear sentence</button>
          {!sent && hasKey && <button class="btn ghost sm" disabled={sentBusy} onClick={whole}>{sentBusy ? '…' : 'Whole sentence'}</button>}
        </div>
        <div class="row" style={{ gap: 8 }}>
          <button class="btn grow" disabled={sentBusy || !hasKey || !!saved} onClick={save}>Save sentence</button>
          <button class="btn ghost" onClick={known}>I know it</button>
        </div>
      </section>
    </>,
    document.body,
  );
}
