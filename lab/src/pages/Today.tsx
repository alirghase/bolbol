import { useEffect, useState } from 'preact/hooks';
import { db, habitDay, londonDate, setHabit, type HabitNo } from '../core/db';
import { lastDates, streak } from '../core/metrics/streak';
import { HABITS, toolBySlug, type Habit, type ToolInfo } from '../tools/registry';
import { FaText } from '../ui/FaText';
import { Icon } from '../ui/Icon';

/** The habit order that fits the time of day (fluency plan: reviews in the morning, journal at night). */
function order(hour: number): HabitNo[] {
  if (hour < 12) return [2, 1, 3, 6, 4, 5, 8, 7];
  if (hour < 18) return [2, 5, 3, 6, 1, 4, 8, 7];
  return [2, 7, 3, 5, 8, 6, 4, 1];
}

function startOf(h: Habit): ToolInfo | undefined {
  return h.tools.map((s) => toolBySlug(s)).find((t) => t?.status === 'ready');
}

export function Today() {
  const date = londonDate();
  const [done, setDone] = useState<Partial<Record<HabitNo, number>>>({});
  const [days, setDays] = useState<string[]>([]);
  const load = async () => {
    setDone((await habitDay(date)).done);
    setDays((await db.habits.toArray()).filter((d) => Object.keys(d.done).length).map((d) => d.date));
  };
  useEffect(() => { load(); }, [date]);

  const toggle = async (n: HabitNo) => {
    await setHabit(n, !done[n], date);
    await load();
  };

  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: 'numeric', hour12: false }).format(new Date()));
  const count = Object.keys(done).length;
  const s = streak(days, date);
  const next = order(hour).map((n) => HABITS.find((h) => h.n === n)!).find((h) => !done[h.n]);
  const week = lastDates(date, 7);
  const daySet = new Set(days);

  return (
    <>
      {next && <UpNext h={next} onDone={() => toggle(next.n)} />}

      <section class="card today-head">
        <Ring value={count} max={8} />
        <div class="grow">
          <div class="headline">{count === 8 ? 'All 8 done. Lovely.' : count ? `${count} of 8 habits today` : 'Nothing yet today'}</div>
          <div class="small muted">
            {s.days ? <span class="streak"><Icon name="flame" size={16} />{s.days}-day streak</span> : 'Start a streak today'}
            {s.missedYesterday && s.days > (count ? 1 : 0) ? '. You missed yesterday: never miss twice.' : ''}
          </div>
          <div class="week" aria-label="Last 7 days">
            {week.map((d) => <span key={d} class={daySet.has(d) ? 'on' : d === date ? 'today' : ''} title={d} />)}
          </div>
        </div>
      </section>

      <h3 class="section-title">Daily habits · the minimum counts</h3>
      <section class="card list">
        {HABITS.map((h) => {
          const t = startOf(h);
          return (
            <div class={`habit${done[h.n] ? ' done' : ''}`} key={h.n}>
              <button class="tick" aria-label={`${h.name}: ${done[h.n] ? 'done' : 'not done'}`} aria-pressed={!!done[h.n]} onClick={() => toggle(h.n)}>
                {done[h.n] && <Icon name="check" size={16} />}
              </button>
              <div class="grow" onClick={() => toggle(h.n)}>
                <div class="name">{h.name}</div>
                <div class="small muted">{h.min}</div>
              </div>
              {t && <a class="open" href={t.href ?? `#/tool/${t.slug}`} aria-label={`Open ${t.name}`}><Icon name={t.slug} size={20} /></a>}
            </div>
          );
        })}
      </section>

      <h3 class="section-title">Phrase of the day</h3>
      <section class="card stack" style={{ gap: 6 }}>
        <FaText as="div" class="big-fa">دلم برات تنگ شده</FaText>
        <div class="muted">I miss you</div>
        <p class="small faint" style={{ margin: '6px 0 0' }}>
          Use it for real today: with your friend, in a text, or in your journal. The Use-It Tracker will pick 3 a day from your reviews.
        </p>
      </section>
    </>
  );
}

function UpNext({ h, onDone }: { h: Habit; onDone: () => void }) {
  const t = startOf(h);
  return (
    <section class="card hero up-next">
      <div>
        <div class="overline">Up next</div>
        <div class="title" style={{ marginBlockStart: 6 }}>{h.name}</div>
        <div class="muted" style={{ marginBlockStart: 2 }}>{h.min}</div>
      </div>
      {t ? (
        <div class="row" style={{ flexWrap: 'nowrap' }}>
          <a class="btn grow" href={t.href ?? `#/tool/${t.slug}`}><Icon name="play" size={18} />{t.name}</a>
          <button class="btn ghost" onClick={onDone}>Done</button>
        </div>
      ) : (
        <div class="row" style={{ flexWrap: 'nowrap' }}>
          {h.link && <a class="btn ghost grow" href={h.link.href} target="_blank" rel="noopener">{h.link.label}</a>}
          <button class={`btn${h.link ? '' : ' grow'}`} onClick={onDone}>I did it</button>
        </div>
      )}
    </section>
  );
}

function Ring({ value, max }: { value: number; max: number }) {
  const r = 26;
  const c = 2 * Math.PI * r;
  return (
    <svg class="ring" width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={`${value} of ${max}`} style={{ flex: 'none' }}>
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--surface-2)" stroke-width="6" />
      {value > 0 && <circle class="val" cx="32" cy="32" r={r} fill="none" stroke="var(--success)" stroke-width="6" stroke-linecap="round"
        stroke-dasharray={`${(value / max) * c} ${c}`} transform="rotate(-90 32 32)" />}
      <text x="32" y="38" text-anchor="middle" font-weight="650" font-size="18" fill="var(--ink)" style={{ fontVariantNumeric: 'tabular-nums' }}>{value}<tspan font-size="12" fill="var(--ink-3)">/{max}</tspan></text>
    </svg>
  );
}
