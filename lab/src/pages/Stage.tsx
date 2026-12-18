import { useEffect, useState } from 'preact/hooks';
import { londonDate, type SessionRow } from '../core/db';
import { FLOOR, PASS_SPEAKING, STAGES, currentStage, daysUntil } from '../core/plan/stages';
import { createStageExam, examSessions, passedStages, speakingScore, stateOf } from '../tools/exam/logic';
import { go } from '../ui/router';
import { FaText } from '../ui/FaText';
import { Icon } from '../ui/Icon';

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** #/stage: the six stages, where you are by the calendar, and a practice run of the stage test. */
export function StagePage() {
  const [passed, setPassed] = useState<number[] | null>(null);
  const [tries, setTries] = useState<SessionRow[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    passedStages().then(setPassed);
    examSessions().then((rows) => setTries(rows.filter((r) => stateOf(r).kind === 'stage')));
  }, []);
  const date = londonDate();
  if (!passed) return <p class="muted">Loading…</p>;
  const cur = currentStage(passed, date);
  const open = tries.find((r) => stateOf(r).stageNo === cur.n && stateOf(r).stage !== 'done');
  const start = async () => {
    setBusy(true);
    const s = open ?? await createStageExam(cur.n);
    go(`/tool/exam/${s.id}`);
  };
  const left = daysUntil(date, cur.testDate);
  return (
    <>
      <section class="card stack">
        <div class="overline">Stage {cur.n} of 6 · test {day(cur.testDate)}{left > 0 ? `, in ${left} days` : ''}</div>
        <h2 style={{ margin: 0 }}>{cur.name} <FaText class="muted">{cur.fa}</FaText></h2>
        <ul class="small" style={{ margin: 0, paddingInlineStart: 20 }}>{cur.topics.map((t) => <li key={t}>{t}</li>)}</ul>
        <p class="small muted" style={{ margin: 0 }}>
          The real stage test is your tutor's sealed paper in the project chat on {day(cur.testDate)}: speaking, listening, a quiz and writing. This is a practice run on different prompts: {Object.keys(cur.prompts).length} tasks, about 15 minutes.
          Say your answers out loud: typed answers don't count as speaking. Sara marks each answer twice; a practice pass is speaking {PASS_SPEAKING} or more and no task below {FLOOR}. The next stage starts on its date either way.
        </p>
        <button class="btn" disabled={busy || passed.includes(cur.n)} onClick={start}><Icon name="exam" size={20} /> {open ? 'Carry on the practice test' : `Practise the stage ${cur.n} test`}</button>
      </section>

      <section class="card list" aria-label="All stages">
        {STAGES.map((s) => {
          const done = passed.includes(s.n);
          return (
            <div key={s.n} class={`habit${done ? ' done' : ''}`} aria-current={s.n === cur.n ? 'step' : undefined}>
              <span class="tick" aria-hidden="true">{done ? <Icon name="check" size={16} /> : <span class="small">{s.n}</span>}</span>
              <div class="grow">
                <div class="name">{s.name} <FaText class="muted">{s.fa}</FaText> {s.n === cur.n && <span class="pill next">Now</span>}</div>
                <div class="small muted">{s.topics.join(' · ')} · test {day(s.testDate)}</div>
              </div>
            </div>
          );
        })}
      </section>

      {tries.length > 0 && (
        <section class="card stack">
          <h3 style={{ margin: 0 }}>Your stage tests</h3>
          {tries.map((r) => {
            const st = stateOf(r);
            const sp = speakingScore(st);
            return (
              <a key={r.id} class="row" href={`#/tool/exam/${r.id}`} style={{ justifyContent: 'space-between' }}>
                <span>Stage {st.stageNo} · {new Date(r.startedAt).toLocaleDateString('en-GB', { day: 'numeric', month: 'short' })}</span>
                <span class="small muted">{st.stage !== 'done' ? 'not finished' : `${st.passed ? 'passed' : 'not yet'}${sp !== undefined ? `, speaking ${sp}` : ''}`}</span>
              </a>
            );
          })}
        </section>
      )}
    </>
  );
}
