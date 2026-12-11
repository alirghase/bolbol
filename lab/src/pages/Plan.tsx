import { useEffect, useState } from 'preact/hooks';
import { db, londonDate } from '../core/db';
import { focusCounts, type FocusCount } from '../core/plan/focus';
import { INTENSIVE, LIGHT, PHASES, PLACEMENT, WEEKLY, WEEKS, speakShare, total, weekFor, type Block, type PlanWeek } from '../core/plan/plan';
import { toolBySlug } from '../tools/registry';
import { FaText } from '../ui/FaText';
import { Icon } from '../ui/Icon';
import { Mixed } from '../ui/Mixed';

const DAY = ['Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat', 'Sun'];

function toolLink(slug: string): { name: string; href: string } | null {
  const t = toolBySlug(slug);
  return t ? { name: t.name, href: t.href ?? `#/tool/${t.slug}` } : null;
}

function short(iso: string): string {
  return new Intl.DateTimeFormat('en-GB', { day: 'numeric', month: 'short', timeZone: 'UTC' }).format(new Date(`${iso}T00:00:00Z`));
}

/** Today: this week's focus from the personal plan, today's friend-chat topic and the drill. */
export function WeekCard() {
  const w = weekFor(londonDate());
  if (!w) return null;
  const { week, day, upcoming } = w;
  const tool = toolLink(week.tool);
  return (
    <section class="card stack plan-week" aria-label="This week's plan">
      <div>
        <div class="overline">{upcoming ? `Plan starts Monday ${short(week.start)}` : `Week ${week.n} of ${WEEKS.length}`}</div>
        <div class="headline"><Mixed text={week.title} /></div>
        {week.event && <div class="small muted"><Mixed text={week.event} /></div>}
      </div>
      {!upcoming && (
        <div>
          <div class="small faint">Today's chat with your friend</div>
          <div class="name"><Mixed text={week.topics[day]!} /></div>
        </div>
      )}
      <Drill w={week} />
      <div class="row" style={{ gap: 8 }}>
        {tool && <a class="btn sm" href={tool.href}>{tool.name}</a>}
        <a class="btn ghost sm" href="#/plan">Whole plan</a>
      </div>
    </section>
  );
}

function Drill({ w }: { w: PlanWeek }) {
  return (
    <div class="plan-drill">
      <div class="small muted"><Mixed text={w.drill.what} /></div>
      <FaText as="div" class="plan-fa">{w.drill.spoken}</FaText>
      <FaText as="div" class="small faint">{w.drill.formal}</FaText>
    </div>
  );
}

/** Me: the placement levels now and the June targets. */
export function LevelCard() {
  return (
    <section class="card stack" aria-label="Your level">
      <div class="row" style={{ justifyContent: 'space-between' }}>
        <h3 style={{ margin: 0 }}>Your level</h3>
        <a class="small" href={PLACEMENT.examUrl} target="_blank" rel="noopener">Exam results <Icon name="external" size={14} /></a>
      </div>
      <table class="levels">
        <thead><tr><th>Skill</th><th>Dec 2026</th><th>June goal</th></tr></thead>
        <tbody>
          {PLACEMENT.results.map((r) => (
            <tr key={r.skill}><td>{r.skill}</td><td><b>{r.now}</b></td><td>{r.target}</td></tr>
          ))}
        </tbody>
      </table>
      <a class="btn ghost sm" href="#/plan" style={{ justifySelf: 'start' }}>Your 6-month plan</a>
    </section>
  );
}

/**
 * Me: the speaking errors the placement exam found, counted from Debrief, Daftar, Fluency Mirror and
 * Verb Coach over the last two weeks against the two before. Down is good.
 */
export function FocusCard() {
  const [rows, setRows] = useState<FocusCount[] | null>(null);
  useEffect(() => {
    const since = Date.now() - 28 * 86_400_000;
    db.errors.where('at').above(since).toArray().then((es) => setRows(focusCounts(es, Date.now())));
  }, []);
  if (!rows) return null;
  const any = rows.some((r) => r.recent || r.before);
  return (
    <section class="card stack" aria-label="Speaking errors to fix">
      <div>
        <h3 style={{ margin: 0 }}>Errors to fix</h3>
        <div class="small muted">From the placement exam. Last 2 weeks, with the 2 weeks before.</div>
      </div>
      <table class="levels">
        <thead><tr><th>Error</th><th>Now</th><th>Before</th></tr></thead>
        <tbody>
          {rows.map((r) => (
            <tr key={r.id}>
              <td><Mixed text={r.label} />{r.week ? <span class="small faint"> · week {r.week}</span> : null}</td>
              <td class={r.recent < r.before ? 'good' : ''}><b>{r.recent}</b></td>
              <td>{r.before}</td>
            </tr>
          ))}
        </tbody>
      </table>
      {!any && <div class="small faint">Debrief a chat or write in Daftar and the counts start here.</div>}
    </section>
  );
}

function Blocks({ list }: { list: Block[] }) {
  return (
    <ul class="plan-daily">
      {list.map((d) => <li key={d.what}><b>{d.mins} min · {d.what}.</b> <Mixed text={d.how} /></li>)}
    </ul>
  );
}

/** #/plan: the whole plan, this week open. */
export function PlanPage() {
  const now = weekFor(londonDate());
  return (
    <div class="stack">
      <LevelCard />
      <section class="card stack">
        <h3 style={{ margin: 0 }}>Every day: up to {total(INTENSIVE)} min, in order of value</h3>
        <div class="small muted">Persian only. Stop anywhere and the most valuable part is done. {Math.round(speakShare(INTENSIVE) * 100)}% of the time is you speaking.</div>
        <Blocks list={INTENSIVE} />
        <div class="small faint">Every week</div>
        <ul class="plan-daily">
          {WEEKLY.map((w) => <li key={w.what}><b>{w.what}.</b> <Mixed text={w.how} />{w.link && <> <a href={w.link.href} target="_blank" rel="noopener">{w.link.label}</a></>}</li>)}
        </ul>
        <details>
          <summary class="small"><b>Short day? The {total(LIGHT)}-minute version (30 min: Daily Three plus a shorter mission; 10 min: Daily Three)</b></summary>
          <Blocks list={LIGHT} />
        </details>
      </section>
      {PHASES.map((p) => (
        <section class="stack" key={p.n}>
          <h3 class="section-title">Phase {p.n}: {p.name} <span class="faint">weeks {p.weeks}</span></h3>
          <div class="small muted">{p.aim}</div>
          {WEEKS.filter((w) => w.phase === p.n).map((w) => {
            const tool = toolLink(w.tool);
            return (
              <details class="card plan-item" key={w.n} open={now?.week.n === w.n}>
                <summary><span class="faint">Week {w.n} · {short(w.start)}</span> <Mixed text={w.title} /></summary>
                <div class="stack" style={{ marginBlockStart: 12 }}>
                  {w.event && <div class="small"><b><Mixed text={w.event} /></b></div>}
                  <Drill w={w} />
                  <div class="small faint">{w.drill.tr}</div>
                  <div><div class="small faint">Friend-chat topics</div>
                    <ol class="plan-topics">{w.topics.map((t, i) => <li key={i}><span class="faint">{DAY[i]}</span> <Mixed text={t} /></li>)}</ol></div>
                  <div class="small"><b>Listen:</b> <Mixed text={w.listen} /></div>
                  <div class="small"><b>Write:</b> <Mixed text={w.write} /></div>
                  <div class="row" style={{ gap: 8 }}>
                    {tool && <a class="btn sm" href={tool.href}>{tool.name}</a>}
                    {w.resource && <a class="btn ghost sm" href={w.resource.href} target="_blank" rel="noopener">{w.resource.label}</a>}
                  </div>
                </div>
              </details>
            );
          })}
        </section>
      ))}
    </div>
  );
}
