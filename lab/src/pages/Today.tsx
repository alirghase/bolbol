import { useEffect, useState } from 'preact/hooks';
import { db, habitDay, londonDate, setHabit, type HabitNo } from '../core/db';
import { lastDates, streak } from '../core/metrics/streak';
import { hourFor, type HourBlock } from '../core/plan/plan';
import { toolBySlug } from '../tools/registry';
import { Mixed } from '../ui/Mixed';
import { Icon } from '../ui/Icon';
import { UseItCard } from '../ui/UseItCard';
import { RelistenCard } from '../ui/RelistenCard';
import { Modes } from './Modes';
import { SetupNudge } from './KeySetup';
import { WeekCard } from './Plan';

function hrefOf(b: HourBlock): string {
  const t = toolBySlug(b.tool);
  return t?.href ?? `#/tool/${b.tool}`;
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

  // The plan's daily hour (26-week plan): five blocks, this week's version of each.
  const hour = hourFor(date);
  const count = hour.filter((b) => done[b.habit]).length;
  const s = streak(days, date);
  const next = hour.find((b) => !done[b.habit]);
  const week = lastDates(date, 7);
  const daySet = new Set(days);

  return (
    <>
      <Modes />

      <div class="today-grid">
        <div class="col">
        <h3 class="section-title">Today</h3>
        <section class="card stack" style={{ gap: 16 }}>
          <div class="today-head">
            <Ring value={count} max={hour.length} />
            <div class="grow">
              <div class="headline">{count === hour.length ? 'Your hour is done. Lovely.' : count ? `${count} of ${hour.length} done today` : 'Your hour: nothing yet'}</div>
              <div class="small muted">
                {s.days ? <span class="streak"><Icon name="flame" size={16} />{s.days}-day streak</span> : 'Start a streak today'}
                {s.missedYesterday && s.days > (count ? 1 : 0) ? '. You missed yesterday: never miss twice.' : ''}
              </div>
              <div class="week" aria-label="Last 7 days">
                {week.map((d) => <span key={d} class={daySet.has(d) ? 'on' : d === date ? 'today' : ''} title={d} />)}
              </div>
            </div>
          </div>
          {next && <UpNext b={next} onDone={() => toggle(next.habit)} />}
        </section>

        <h3 class="section-title">Your daily hour <span class="faint">one block at a time</span></h3>
        <section class="card list">
          {hour.map((b) => (
            <div class={`habit${done[b.habit] ? ' done' : ''}`} key={b.habit}>
              <button class="tick" aria-label={`${b.what}: ${done[b.habit] ? 'done' : 'not done'}`} aria-pressed={!!done[b.habit]} onClick={() => toggle(b.habit)}>
                {done[b.habit] && <Icon name="check" size={16} />}
              </button>
              <div class="grow" onClick={() => toggle(b.habit)}>
                <div class="name">{b.what} <span class="small faint">{b.mins} min</span></div>
                <div class="small muted"><Mixed text={b.detail} /></div>
              </div>
              <a class="open" href={hrefOf(b)} aria-label={`Open ${toolBySlug(b.tool)?.name ?? b.what}`}><Icon name={b.tool} size={20} /></a>
            </div>
          ))}
        </section>
        </div>
        <div class="col">
        <WeekCard />
        <SetupNudge />
        <UseItCard onChange={load} />
        <RelistenCard />
        </div>
      </div>
    </>
  );
}

/** The next block of the hour, as one line with a small Start and Done (the modes above are the big buttons). */
function UpNext({ b, onDone }: { b: HourBlock; onDone: () => void }) {
  return (
    <div class="up-next">
      <div class="grow">
        <div class="overline">Up next · {b.mins} min</div>
        <div class="name">{b.what}</div>
      </div>
      <div class="row" style={{ flexWrap: 'nowrap', gap: 8 }}>
        <button class="btn ghost sm" onClick={onDone}>Done</button>
        <a class="btn sm" href={hrefOf(b)}>Start</a>
      </div>
    </div>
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
