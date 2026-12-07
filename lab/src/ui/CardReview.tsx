import { useState } from 'preact/hooks';
import type { CardDraft } from '../core/claude/schemas';
import { settings } from './state';

/** Accept, edit or reject proposed cards. Nothing enters the deck without a tap (architecture.md, step 5). */
export function CardReview({ drafts, onSave, saving }: { drafts: CardDraft[]; onSave: (accepted: CardDraft[]) => void; saving?: boolean }) {
  const [items, setItems] = useState(drafts.map((d) => ({ d, on: true, editing: false })));
  const set = (i: number, patch: Partial<(typeof items)[number]>) => setItems(items.map((x, j) => (j === i ? { ...x, ...patch } : x)));
  const setD = (i: number, patch: Partial<CardDraft>) => setItems(items.map((x, j) => (j === i ? { ...x, d: { ...x.d, ...patch } } : x)));
  const n = items.filter((x) => x.on).length;
  return (
    <div class="stack">
      {items.map(({ d, on, editing }, i) => (
        <div class="card" style={{ padding: 12, opacity: on ? 1 : 0.5, borderColor: d.kind === 'fix' ? 'var(--saffron)' : undefined }}>
          <div class="row" style={{ alignItems: 'flex-start' }}>
            <div class="grow stack" style={{ gap: 2 }}>
              {editing ? (
                <>
                  <input type="text" dir="rtl" lang="fa" class="fa" value={d.fa} onInput={(e) => setD(i, { fa: e.currentTarget.value })} />
                  <input type="text" value={d.en} onInput={(e) => setD(i, { en: e.currentTarget.value })} />
                </>
              ) : (
                <>
                  <div class="fa" dir="rtl" lang="fa">{d.fa}</div>
                  {d.wrong && <div class="small fa" dir="rtl" lang="fa"><del style={{ color: 'var(--pomegranate)' }}>{d.wrong}</del></div>}
                  <div>{d.en}</div>
                  {settings.value.showFinglish && <div class="small muted"><i>{d.tr}</i></div>}
                  <div class="small muted">{d.kind === 'fix' ? 'Fix · ' : ''}{d.why}</div>
                </>
              )}
            </div>
            <div class="stack" style={{ gap: 6 }}>
              <button class="btn ghost" style={{ padding: '6px 10px' }} aria-pressed={on} onClick={() => set(i, { on: !on })}>{on ? '✓' : '✗'}</button>
              <button class="btn ghost" style={{ padding: '6px 10px' }} onClick={() => set(i, { editing: !editing })}>{editing ? 'Done' : 'Edit'}</button>
            </div>
          </div>
        </div>
      ))}
      <button class="btn" disabled={saving} onClick={() => onSave(items.filter((x) => x.on).map((x) => x.d))}>
        {saving ? 'Saving…' : n ? `Add ${n} card${n === 1 ? '' : 's'} and finish` : 'Finish without cards'}
      </button>
    </div>
  );
}
