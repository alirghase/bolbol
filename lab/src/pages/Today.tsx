import { useEffect, useState } from 'preact/hooks';
import { db, habitDay, londonDate, setHabit, type HabitNo } from '../core/db';
import { lastDates, streak } from '../core/metrics/streak';
import { HABITS, toolBySlug, type Habit, type ToolInfo } from '../tools/registry';
import { FaText } from '../ui/FaText';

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
      <section class="card today-head">
        <Ring value={count} max={8} />
        <div class="grow">
          <div style={{ fontWeight: 800, fontSize: '1.1rem' }}>{count === 8 ? 'All 8 done. Lovely.' : count ? `${count} of 8 habits today` : 'Nothing yet today'}</div>
          <div class="small muted">
            {s.days ? `🔥 ${s.days}-day streak` : 'Start a streak today'}
            {s.missedYesterday && s.days > (count ? 1 : 0) ? '. You missed yesterday: never miss twice.' : ''}
          </div>
          <div class="week" aria-label="Last 7 days">
            {week.map((d) => <span key={d} class={daySet.has(d) ? 'on' : d === date ? 'today' : ''} title={d} />)}
          </div>
        </div>
      </section>

      {next && <UpNext h={next} onDone={() => toggle(next.n)} />}

      <section class="card">
        <h3 style={{ margin: '0 0 4px' }}>Daily habits</h3>
        <p class="small muted" style={{ margin: 0 }}>On a bad day, the minimum counts.</p>
        {HABITS.map((h) => {
          const t = startOf(h);
          return (
            <div class={`habit${done[h.n] ? ' done' : ''}`} key={h.n}>
              <button class="tick" aria-label={`${h.name}: ${done[h.n] ? 'done' : 'not done'}`} aria-pressed={!!done[h.n]} onClick={() => toggle(h.n)}>
                {done[h.n] ? '✓' : ''}
              </button>
              <div class="grow" onClick={() => toggle(h.n)}>
                <div style={{ fontWeight: 800 }}>{h.name}</div>
                <div class="small muted">{h.min}</div>
              </div>
              {t && <a class="open" href={t.href ?? `#/tool/${t.slug}`} aria-label={`Open ${t.name}`}>{t.icon}</a>}
            </div>
          );
        })}
      </section>

      <section class="card">
        <h3 style={{ margin: '0 0 4px' }}>Phrases of the day</h3>
        <p class="small muted" style={{ margin: 0 }}>
          Coming with the Use-It Tracker. For now, pick 3 from today's reviews and use each one for real: with your friend, in a text and in your journal, e.g. <FaText>دلم برات تنگ شده</FaText> (I miss you).
        </p>
      </section>
    </>
  );
}

function UpNext({ h, onDone }: { h: Habit; onDone: () => void }) {
  const t = startOf(h);
  return (
    <section class="card up-next stack">
      <div class="small muted" style={{ fontWeight: 800, letterSpacing: '0.04em' }}>UP NEXT</div>
      <div>
        <div style={{ fontSize: '1.3rem', fontWeight: 800 }}>{h.name}</div>
        <div class="muted">{h.min}</div>
      </div>
      {t ? (
        <div class="row" style={{ flexWrap: 'nowrap' }}>
          <a class="btn grow" href={t.href ?? `#/tool/${t.slug}`}>Start: {t.name}</a>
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
    <svg width="64" height="64" viewBox="0 0 64 64" role="img" aria-label={`${value} of ${max}`} style={{ flex: 'none' }}>
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--line)" stroke-width="7" />
      <circle cx="32" cy="32" r={r} fill="none" stroke="var(--pistachio)" stroke-width="7" stroke-linecap="round"
        stroke-dasharray={`${(value / max) * c} ${c}`} transform="rotate(-90 32 32)" />
      <text x="32" y="38" text-anchor="middle" font-weight="800" font-size="17" fill="var(--ink)">{value}</text>
    </svg>
  );
}
