import { useEffect, useState } from 'preact/hooks';
import { loadP1000, p1000Progress } from '../core/srs/p1000';
import { PhraseAudio } from './PhraseAudio';
import { deckStats, isCore, type DeckStats } from '../core/srs/p1000-stats';

const BANDS = [
  { key: 'fresh', label: 'New', color: 'var(--surface-2)' },
  { key: 'learning', label: 'Learning', color: 'var(--danger)' },
  { key: 'young', label: 'Young', color: 'var(--warning)' },
  { key: 'mature', label: 'Mature', color: 'var(--success)' },
] as const;

const LAST = [
  { key: 'again', label: 'Again', tone: 'danger' },
  { key: 'hard', label: 'Hard', tone: 'warning' },
  { key: 'good', label: 'Good', tone: 'accent' },
  { key: 'easy', label: 'Easy', tone: 'success' },
] as const;

/** Me tab: where the Persian 1000 phrases stand, Anki-style (new, learning, young, mature) and how each was last answered. */
export function PhraseStats() {
  const [s, setS] = useState<DeckStats | null>(null);
  const [core, setCore] = useState<DeckStats | null>(null);
  const [failed, setFailed] = useState(false);
  useEffect(() => {
    loadP1000().then((ps) => {
      const prog = p1000Progress();
      setS(deckStats(ps.map((p) => p.id), prog));
      // The 754-phrase core set (ids c-…): the June goal is every one mastered (goals.md).
      setCore(deckStats(ps.filter((p) => isCore(p.id)).map((p) => p.id), prog));
    }).catch(() => setFailed(true));
  }, []);

  if (failed) return <section class="card small muted">Couldn’t load the phrase deck. Check your connection and reopen this tab.</section>;
  if (!s) return <section class="card small muted">Loading the phrase deck…</section>;
  const started = s.total - s.fresh;
  const answered = s.last.again + s.last.hard + s.last.good + s.last.easy;

  return (
    <section class="card stack phrase-stats">
      <div class="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h3 style={{ margin: 0 }}>Phrase deck</h3>
        <span class="small muted">{started.toLocaleString()} of {s.total.toLocaleString()} started</span>
      </div>

      {core && core.total > 0 && (
        <div class="ps-core" aria-label="Core set">
          <div class="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
            <span class="name">Core set</span>
            <span class="small"><b>{core.mature}</b> mastered · <b>{core.young + core.mature}</b> known <span class="muted">of {core.total}</span></span>
          </div>
          <div class="ps-bar" role="img" aria-label={`${core.mature} mastered, ${core.young} known, ${core.learning} learning of ${core.total} core phrases`}>
            {core.mature > 0 && <span style={{ flexGrow: core.mature, background: 'var(--success)' }} />}
            {core.young > 0 && <span style={{ flexGrow: core.young, background: 'var(--warning)' }} />}
            {core.learning > 0 && <span style={{ flexGrow: core.learning, background: 'var(--danger)' }} />}
            {core.fresh > 0 && <span style={{ flexGrow: core.fresh, background: 'var(--surface-2)' }} />}
          </div>
          <div class="small faint">June goal: all {core.total} mastered. Known = remembered; mastered = remembered 21 days or more.</div>
        </div>
      )}

      <div class="overline">Whole deck</div>
      <div class="ps-bar" role="img" aria-label={BANDS.map((b) => `${s[b.key]} ${b.label.toLowerCase()}`).join(', ')}>
        {BANDS.map((b) => s[b.key] > 0 && <span key={b.key} style={{ flexGrow: s[b.key], background: b.color }} />)}
      </div>
      <div class="ps-legend">
        {BANDS.map((b) => (
          <div key={b.key}>
            <b>{s[b.key].toLocaleString()}</b>
            <span class="muted lbl"><span class="dot" style={{ background: b.color }} />{b.label}</span>
          </div>
        ))}
      </div>

      <div>
        <div class="overline" style={{ marginBlockEnd: 6 }}>Last answer</div>
        {answered ? (
          <div class="ps-last">
            {LAST.map((x) => <div key={x.key} class={`tone-${x.tone}`}><b>{s.last[x.key]}</b><span>{x.label}</span></div>)}
          </div>
        ) : <div class="small muted">Shows after your first review with the new scheduler.</div>}
      </div>

      <div class="row" style={{ justifyContent: 'space-between' }}>
        <div class="small"><b>{s.dueToday}</b> due today <span class="muted">· {s.dueTomorrow} tomorrow</span></div>
        <a class="btn sm" href="phrases/">Review</a>
      </div>
      <PhraseAudio />
      <div class="small faint">Young means remembered for under 21 days; mature means 21 days or more.</div>
    </section>
  );
}
