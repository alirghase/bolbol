import { useEffect, useState } from 'preact/hooks';
import { londonDate, type SessionRow } from '../core/db';
import { FLOOR, PASS_SPEAKING, STAGES, currentStage, daysUntil } from '../core/plan/stages';
import { createStageExam, examSessions, passedStages, speakingScore, stateOf } from '../tools/exam/logic';
import { go } from '../ui/router';
import { FaText } from '../ui/FaText';
import { Icon } from '../ui/Icon';

const day = (d: string) => new Date(`${d}T12:00:00Z`).toLocaleDateString('en-GB', { weekday: 'short', day: 'numeric', month: 'short' });

/** #/stage: the six stages, where you are, and the stage test that opens the next one. */
export function StagePage() {
  const [passed, setPassed] = useState<number[] | null>(null);
  const [tries, setTries] = useState<SessionRow[]>([]);
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    passedStages().then(setPassed);
    examSessions().then((rows) => setTries(rows.filter((r) => stateOf(r).kind === 'stage')));
  }, []);
  if (!passed) return <p class="muted">Loading…</p>;
  const cur = currentStage(passed);
  const date = londonDate();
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
          Your tutor in the chat tells you when you're ready. The test is {Object.keys(cur.prompts).length} tasks on prompts you haven't seen, about 15 minutes, talked or typed in Persian.
          Sara marks each answer twice. Pass: speaking {PASS_SPEAKING} out of 5 or more, and no task below {FLOOR}. Then stage {Math.min(cur.n + 1, 6)} opens.
        </p>
        <button class="btn" disabled={busy || passed.includes(cur.n)} onClick={start}><Icon name="exam" size={20} /> {open ? 'Carry on the stage test' : `Take the stage ${cur.n} test`}</button>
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
