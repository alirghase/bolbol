import { useEffect, useState } from 'preact/hooks';
import { db, habitDay, londonDate, setHabit, type HabitNo } from '../core/db';
import { lastDates, streak } from '../core/metrics/streak';
import { dayFor, total, INTENSIVE, LIGHT, type DayBlock, type Track } from '../core/plan/plan';
import { toolBySlug } from '../tools/registry';
import { Mixed } from '../ui/Mixed';
import { Icon } from '../ui/Icon';
import { RelistenCard } from '../ui/RelistenCard';
import { SetupNudge } from './KeySetup';
import { WeekCard } from './Plan';

function hrefOf(b: DayBlock): string {
  const t = toolBySlug(b.tool);
  // The Daily Three is the story ladder (1 → 3 → 6 sentences → 3 minutes, then a retell).
  if (b.tool === 'mirror' && b.what.startsWith('Daily Three')) return '#/tool/mirror/story';
  return t?.href ?? `#/tool/${b.tool}`;
}

export function Today() {
  const date = londonDate();
  const [done, setDone] = useState<Partial<Record<HabitNo, number>>>({});
  const [days, setDays] = useState<string[]>([]);
  // A short day switches to the light hour, for today only (26-week plan: the hour is the fallback).
  const shortKey = `bolbol.short.${date}`;
  const [track, setTrack] = useState<Track>(() => (localStorage.getItem(shortKey) ? 'light' : 'intensive'));
  const switchTrack = () => {
    const t: Track = track === 'light' ? 'intensive' : 'light';
    if (t === 'light') localStorage.setItem(shortKey, '1'); else localStorage.removeItem(shortKey);
    setTrack(t);
  };
  const load = async () => {
    setDone((await habitDay(date)).done);
    setDays((await db.habits.toArray()).filter((d) => Object.keys(d.done).length).map((d) => d.date));
  };
  useEffect(() => { load(); }, [date]);

  const toggle = async (n: HabitNo) => {
    await setHabit(n, !done[n], date);
    await load();
  };

  // The plan's day (26-week plan): this week's version of each block.
  const hour = dayFor(date, track);
  const count = hour.filter((b) => done[b.habit]).length;
  const s = streak(days, date);
  const next = hour.find((b) => !done[b.habit]);
  const week = lastDates(date, 7);
  const daySet = new Set(days);

  return (
    <>
      <div class="today-grid">
        <div class="col">
        <h3 class="section-title">Today</h3>
        <section class="card stack" style={{ gap: 16 }}>
          <div class="today-head">
            <Ring value={count} max={hour.length} />
            <div class="grow">
              <div class="headline">{count === hour.length ? 'All done today. Lovely.' : count ? `${count} of ${hour.length} done today` : 'Nothing yet today'}</div>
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

        <div class="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
          <h3 class="section-title">{track === 'light' ? 'Short day' : 'Your day'} <span class="faint">{total(track === 'light' ? LIGHT : INTENSIVE)} min</span></h3>
          <button class="btn ghost sm" onClick={switchTrack}>{track === 'light' ? 'Back to the full day' : 'Short day? 1 hour'}</button>
        </div>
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
        <RelistenCard />
        </div>
      </div>
    </>
  );
}

/** The next block of the day, as one line with a small Start and Done . */
function UpNext({ b, onDone }: { b: DayBlock; onDone: () => void }) {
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
