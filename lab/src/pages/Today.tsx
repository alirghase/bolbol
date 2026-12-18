import { useEffect, useState } from 'preact/hooks';
import { db, londonDate } from '../core/db';
import { streak } from '../core/metrics/streak';
import { currentStage, daysUntil, type Stage } from '../core/plan/stages';
import { passedStages } from '../tools/exam/logic';
import { MODES } from '../tools/registry';
import { FaText } from '../ui/FaText';
import { Icon } from '../ui/Icon';

/**
 * Today: three modes and your stage, nothing else (B3, 18 Dec). The tutor in the chat sets the
 * evening's work; the app is where you do it. Every other tool is one tap away under More.
 */
export function Today() {
  const date = londonDate();
  const [stage, setStage] = useState<Stage>();
  const [days, setDays] = useState<string[]>([]);
  useEffect(() => {
    passedStages().then((p) => setStage(currentStage(p, date)));
    db.habits.toArray().then((rows) => setDays(rows.filter((d) => Object.keys(d.done).length).map((d) => d.date)));
  }, [date]);
  const s = streak(days, date);
  const left = stage ? daysUntil(date, stage.testDate) : 0;

  return (
    <div class="stack" style={{ gap: 16 }}>
      <section class="card list" aria-label="Modes">
        {MODES.map((m) => (
          <a key={m.id} class="tool today-mode" href={m.href}>
            <span class="icon"><Icon name={m.icon} size={24} /></span>
            <span class="grow">
              <span class="row" style={{ gap: 8 }}><span class="name">{m.name}</span> <FaText class="muted">{m.fa}</FaText></span>
              <span class="small muted" style={{ display: 'block' }}>{m.line}</span>
            </span>
            <span class="go"><Icon name="chevron" size={20} /></span>
          </a>
        ))}
      </section>

      {stage && (
        <a class="card tool stage-card" href="#/stage">
          <span class="icon"><Icon name="flag" size={22} /></span>
          <span class="grow">
            <span class="overline" style={{ display: 'block' }}>Stage {stage.n} of 6</span>
            <span class="name">{stage.name} <FaText class="muted">{stage.fa}</FaText></span>
            <span class="small muted" style={{ display: 'block' }}>
              {stage.topics.join(' · ')}. Test {left > 0 ? `in ${left} day${left === 1 ? '' : 's'}` : left === 0 ? 'today' : 'when your tutor says go'}.
            </span>
          </span>
          <span class="go"><Icon name="chevron" size={20} /></span>
        </a>
      )}

      <div class="row small muted" style={{ justifyContent: 'space-between' }}>
        <span>{s.days ? <span class="streak"><Icon name="flame" size={16} />{s.days}-day streak</span> : 'Do one mode today to start a streak.'}</span>
        <a href="#/more">More tools</a>
      </div>
    </div>
  );
}
