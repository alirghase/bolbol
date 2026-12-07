import { useEffect, useState } from 'preact/hooks';
import type { Phrase, Where } from '../core/srs/useit-today';
import { londonDate } from '../core/db';
import { FaText } from './FaText';
import { settings } from './state';

// Loaded on first use: it reads Persian 1000's files with zod, which the start-up bundle doesn't need.
const lib = () => import('../core/srs/useit-today');

const PLACES: { id: Where; label: string }[] = [
  { id: 'text', label: 'In a text' },
  { id: 'friend', label: 'With my friend' },
  { id: 'other', label: 'Somewhere else' },
];

function hear(text: string) {
  if (typeof speechSynthesis === 'undefined') return;
  const v = speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith('fa'));
  if (!v) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = v;
  u.lang = v.lang;
  speechSynthesis.speak(u);
}

/** Today's 3 phrases: say or write each one for real today (habit 3). Used on Today and the Use-It page. */
export function UseItCard({ onChange }: { onChange?: () => void }) {
  const [phrases, setPhrases] = useState<(Phrase & { used: boolean })[] | null>(null);
  const [asking, setAsking] = useState<string | null>(null);
  const [copied, setCopied] = useState<string | null>(null);
  const load = async () => setPhrases((await (await lib()).todaysThree(londonDate())).phrases);
  useEffect(() => { load(); }, []);

  if (!phrases) return null;
  const used = phrases.filter((p) => p.used).length;
  const tick = async (id: string, where: Where) => {
    await (await lib()).recordUses([{ cardId: id, where, auto: false, correct: true }]);
    setAsking(null);
    await load();
    onChange?.();
  };

  return (
    <section class="card stack">
      <div class="row" style={{ justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0 }}>Today's 3 phrases</h3>
        <span class="pill ready">{used} / 3 used</span>
      </div>
      {!phrases.length && <p class="small muted" style={{ margin: 0 }}>Review a few phrases in the Phrase deck first, and they'll show up here.</p>}
      <p class="small muted" style={{ margin: 0 }}>Use each one for real today: in a chat, a call or your journal. Debrief and Daftar spot them for you.</p>
      {phrases.map((p) => (
        <div key={p.id} class="stack" style={{ gap: 6, borderBlockStart: '1px solid var(--line)', paddingBlockStart: 8 }}>
          <div class="row" style={{ flexWrap: 'nowrap', alignItems: 'flex-start' }}>
            <div class="grow">
              <FaText as="div" class={p.used ? 'muted' : ''}>{p.used ? '✓ ' : ''}{p.fa}</FaText>
              <div class="small">{p.en}</div>
              {settings.value.showFinglish && p.tr && <div class="small muted"><i>{p.tr}</i></div>}
            </div>
          </div>
          {asking === p.id ? (
            <div class="row small">
              {PLACES.map((x) => <button key={x.id} class="btn ghost" style={{ padding: '6px 10px' }} onClick={() => tick(p.id, x.id)}>{x.label}</button>)}
            </div>
          ) : (
            <div class="row small" style={{ gap: 6 }}>
              <button class="btn ghost" style={{ padding: '6px 10px' }} onClick={() => hear(p.fa)} aria-label="Hear it">🔊</button>
              <button class="btn ghost" style={{ padding: '6px 10px' }} onClick={async () => { await navigator.clipboard?.writeText(p.fa); setCopied(p.id); setTimeout(() => setCopied(null), 1500); }}>{copied === p.id ? 'Copied' : 'Copy'}</button>
              {!p.used && <button class="btn ghost" style={{ padding: '6px 10px' }} onClick={async () => { await (await lib()).swap(p.id); await load(); }}>Swap</button>}
              {!p.used && <button class="btn" style={{ padding: '6px 12px' }} onClick={() => setAsking(p.id)}>I used it</button>}
            </div>
          )}
        </div>
      ))}
    </section>
  );
}
