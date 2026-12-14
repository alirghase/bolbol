import { useEffect, useState } from 'preact/hooks';
import { db, londonDate, metricSeries, type HabitDayRow } from '../core/db';
import { spendThisCycle, type Spend } from '../core/claude/budget';
import { lastDates, streak } from '../core/metrics/streak';
import { dayFor } from '../core/plan/plan';
import { settings } from '../ui/state';
import { MetricTile } from '../ui/Spark';
import { SectionList } from './ToolList';
import { Icon } from '../ui/Icon';
import { PhraseStats } from './PhraseStats';
import { FocusCard, LevelCard } from './Plan';
import { ScoreCard } from '../ui/ScoreCard';

/** Me: the few numbers that matter, the habit grid, and settings. */
export function Progress() {
  const [habits, setHabits] = useState<HabitDayRow[]>([]);
  const [series, setSeries] = useState<Record<string, number[]>>({});
  const [spend, setSpend] = useState<Spend | null>(null);
  useEffect(() => {
    db.habits.toArray().then(setHabits);
    const names = ['verbs.medianMs', 'verbs.accuracy', 'speech.errorsPer100', 'speech.englishPerMin'];
    Promise.all(names.map((n) => metricSeries(n))).then((rs) =>
      setSeries(Object.fromEntries(rs.map((r, i) => [names[i]!, r.filter((x) => !x.tags?.form).map((x) => x.value)]))));
    spendThisCycle(settings.value.monthlyBudgetUsd, settings.value.creditCycleDay).then(setSpend);
  }, []);

  const today = londonDate();
  const dates = lastDates(today, 14);
  const byDate = new Map(habits.map((h) => [h.date, h.done]));
  const s = streak(habits.filter((h) => Object.keys(h.done).length).map((h) => h.date), today);
  const last = (n: string) => series[n]?.at(-1);
  const prev = (n: string) => series[n]?.at(-2);

  return (
    <>
      <ScoreCard />
      <LevelCard />
      <FocusCard />

      <section class="card stack">
        <div class="row" style={{ justifyContent: 'space-between' }}>
          <h3 style={{ margin: 0 }}>Last 2 weeks</h3>
          {s.days ? <span class="small streak"><Icon name="flame" size={16} />{s.days} day{s.days === 1 ? '' : 's'}</span> : null}
        </div>
        <div class="habit-grid" role="table" aria-label="Your daily hour over the last 14 days">
          {dayFor(today).map((h) => (
            <div class="hg-row" role="row" key={h.habit}>
              <span class="hg-name small" role="rowheader">{h.what.split(/[ ,]/)[0]}</span>
              {dates.map((d) => <span key={d} role="cell" class={byDate.get(d)?.[h.habit] ? 'on' : ''} title={`${d} ${h.what}`} />)}
            </div>
          ))}
        </div>
      </section>

      <h3 class="section-title">Phrases</h3>
      <PhraseStats />

      <h3 class="section-title">Your numbers</h3>
      <section class="stats">
        <MetricTile label="Verb answer time" value={last('verbs.medianMs') === undefined ? undefined : last('verbs.medianMs')! / 1000} unit="s"
          before={prev('verbs.medianMs') === undefined ? undefined : prev('verbs.medianMs')! / 1000} series={series['verbs.medianMs']?.slice(-20).map((x) => x / 1000)} empty="Do one Verb Ladder session" />
        <MetricTile label="Verb accuracy" value={last('verbs.accuracy') === undefined ? undefined : last('verbs.accuracy')! * 100} unit="%" lowerIsBetter={false}
          series={series['verbs.accuracy']?.slice(-20).map((x) => x * 100)} empty="Do one Verb Ladder session" />
        <MetricTile label="Errors per 100 words" value={last('speech.errorsPer100')} before={prev('speech.errorsPer100')} series={series['speech.errorsPer100']?.slice(-20)} empty="Debrief one chat" />
        <MetricTile label="English words a minute" value={last('speech.englishPerMin')} before={prev('speech.englishPerMin')} series={series['speech.englishPerMin']?.slice(-20)} empty="Debrief one call" />
      </section>

      <h3 class="section-title">Settings and tools</h3>
      <div class="card list">
        <a class="tool ready" href="#/settings">
          <div class="icon"><Icon name="settings" /></div>
          <div class="grow">
            <div class="name">Settings</div>
            <div class="small muted">
              Keys, speech, names to hide, backup.
              {spend && ` API credit $${spend.usd.toFixed(2)} of $${settings.value.monthlyBudgetUsd}.`}
            </div>
          </div>
          <span class="go"><Icon name="chevron" size={20} /></span>
        </a>
        <a class="tool ready" href="#/milestones">
          <div class="icon"><Icon name="flag" /></div>
          <div class="grow">
            <div class="name">Milestones</div>
            <div class="small muted">Checkpoints on the way to your self-tests, and phone notifications.</div>
          </div>
          <span class="go"><Icon name="chevron" size={20} /></span>
        </a>
        <SectionList section="progress" />
      </div>
    </>
  );
}
