import { useEffect, useState } from 'preact/hooks';
import { londonDate } from '../core/db';
import { baseline, dailyThrees, days, nextCheck, verdict, TARGETS, type Baseline, type DayScore, type MetricKey } from '../core/metrics/baseline';

const fmt = (k: MetricKey, v: number) => (k === 'wpm' ? Math.round(v).toString() : v.toFixed(1));
const short = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' });
const LABEL = { ahead: 'Ahead of the line', 'on-track': 'On track', retake: 'Below the line: retake, not a fail' } as const;

/** Your Daily Three against your own baseline: the line to June, the noise band, and the next check on the 9th. */
export function ScoreCard() {
  const [b, setB] = useState<Baseline>();
  const [last, setLast] = useState<DayScore>();
  useEffect(() => { dailyThrees().then((ts) => { setB(baseline(ts)); setLast(days(ts).at(-1)); }); }, []);
  if (!b) return null;
  const today = londonDate();
  return (
    <section class="card stack" aria-label="Your scores">
      <div class="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <h3 style={{ margin: 0 }}>Daily Three scores</h3>
        <span class="small faint">Next check {short(nextCheck(today))}</span>
      </div>
      {!b.ready ? (
        <>
          <p class="small muted" style={{ margin: 0 }}>
            Your baseline comes after {b.need} more Daily Three day{b.need === 1 ? '' : 's'} ({b.days} of 7 done). It's the middle of days 3 to 7, so a slow
            start or one good day doesn't set it. Then every score is measured against a line from you to June, not against anyone else.
          </p>
          <div class="week" aria-label={`${b.days} of 7 baseline days`}>{Array.from({ length: 7 }, (_, i) => <span key={i} class={i < b.days ? 'on' : ''} />)}</div>
          {last && <p class="small" style={{ margin: 0 }}>Latest: {fmt('wpm', last.wpm)} words a minute{last.epm !== undefined ? `, ${fmt('epm', last.epm)} errors a minute` : ''}.</p>}
        </>
      ) : (
        <div class="stack" style={{ gap: 10 }}>
          {(Object.keys(TARGETS) as MetricKey[]).map((k) => {
            const l = b.lines[k];
            if (!l) return null;
            const v = last?.[k];
            const r = v !== undefined ? verdict(l, v, last!.date) : undefined;
            return (
              <div key={k} class="score-row">
                <div class="row" style={{ justifyContent: 'space-between' }}>
                  <b class="small">{TARGETS[k].label}</b>
                  <span class="small">{v !== undefined ? fmt(k, v) : '–'} <span class="faint">/ line {r ? fmt(k, r.mark) : fmt(k, l.base)}</span></span>
                </div>
                <div class="small muted">
                  {r ? LABEL[r.verdict] : 'No score yet'} · baseline {fmt(k, l.base)} ± {fmt(k, l.band)} → June {TARGETS[k].higherIsBetter ? Math.max(TARGETS[k].june, l.base) : fmt(k, Math.min(TARGETS[k].june, l.base))}
                </div>
              </div>
            );
          })}
          <p class="small faint" style={{ margin: 0 }}>± is your noise band: how much the score moves on its own. Inside it counts as on track.</p>
        </div>
      )}
    </section>
  );
}
