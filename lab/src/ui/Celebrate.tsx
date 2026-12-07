import { useEffect, useRef } from 'preact/hooks';
import { familyOf, nextStep } from '../core/milestones/defs';
import { Bird } from './Bird';
import { FaText } from './FaText';
import { celebrations, dismissCelebration, measures } from './milestones';
import { settings } from './state';

/**
 * The milestone celebration: a warm sheet with the bolbol, «آفرین!», what you reached and what's
 * next. One at a time; a small burst plays once (none with reduced motion). design.md §6, Celebration.
 */
export function Celebrate() {
  const step = celebrations.value[0];
  const btn = useRef<HTMLButtonElement>(null);
  useEffect(() => {
    if (!step) return;
    // Focus the button for keyboard and screen-reader users without drawing a ring for touch.
    btn.current?.focus({ focusVisible: false } as FocusOptions);
    const onKey = (e: KeyboardEvent) => { if (e.key === 'Escape') dismissCelebration(); };
    addEventListener('keydown', onKey);
    return () => removeEventListener('keydown', onKey);
  }, [step?.id]);
  if (!step) return null;

  const more = celebrations.value.length - 1;
  const m = measures.value;
  const next = m ? nextStep(step.family, m, settings.value.milestones?.reached ?? {}) : undefined;

  return (
    <div class="celebrate" onClick={(e) => { if (e.target === e.currentTarget) dismissCelebration(); }}>
      <div class="celebrate-card" role="dialog" aria-modal="true" aria-labelledby="celebrate-title" key={step.id}>
        <div class="burst" aria-hidden="true">
          {Array.from({ length: 10 }, (_, i) => <i key={i} style={{ '--a': `${i * 36}deg` } as Record<string, string>} />)}
          <Bird size={76} />
        </div>
        <div class="overline">Milestone · {familyOf(step.family).name}</div>
        <FaText class="cheer">آفرین!</FaText>
        <h2 id="celebrate-title">{step.title}</h2>
        <p class="muted" style={{ margin: 0 }}>{step.line}</p>
        {step.passMark && <span class="pill next">Pass mark for {step.passMark}</span>}
        {next && <p class="small faint" style={{ margin: 0 }}>Next: {next.step.title}</p>}
        <div class="stack" style={{ inlineSize: '100%', marginBlockStart: 6 }}>
          <button ref={btn} class="btn" onClick={dismissCelebration}>{more ? `Lovely · ${more} more` : 'Lovely'}</button>
          {!more && <a class="btn ghost" href="#/milestones" onClick={dismissCelebration}>All milestones</a>}
        </div>
      </div>
    </div>
  );
}
