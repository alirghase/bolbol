import { useEffect, useState } from 'preact/hooks';
import { habitDay, londonDate, setHabit, type HabitNo } from '../core/db';
import { HABITS, toolBySlug } from '../tools/registry';
import { ToolCard } from './ToolList';
import { FaText } from '../ui/FaText';

function suggestion(hour: number): string {
  if (hour < 12) return 'Morning: start with your phrase reviews, then 5 minutes of verbs.';
  if (hour < 18) return 'Afternoon: a good time for your friend session, or 15 minutes of listening.';
  return 'Evening: 3 sentences in your journal before bed.';
}

export function Today() {
  const [done, setDone] = useState<Partial<Record<HabitNo, number>>>({});
  const date = londonDate();
  useEffect(() => {
    habitDay(date).then((d) => setDone(d.done));
  }, [date]);

  const toggle = async (n: HabitNo) => {
    const on = !done[n];
    await setHabit(n, on, date);
    setDone((await habitDay(date)).done);
  };
  const count = Object.keys(done).length;
  const hour = Number(new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', hour: 'numeric', hour12: false }).format(new Date()));
  const useIt = toolBySlug('use-it');

  return (
    <>
      <div class="banner">{suggestion(hour)}</div>
      <section class="card">
        <div class="row">
          <h2 class="grow">Daily habits</h2>
          <span class="pill ready">{count} / 8</span>
        </div>
        <p class="small muted" style={{ marginBlockStart: 0 }}>Tap when done. On a bad day, the minimum counts. Never miss twice.</p>
        {HABITS.map((h) => (
          <div class={`habit${done[h.n] ? ' done' : ''}`} role="checkbox" aria-checked={!!done[h.n]} tabIndex={0}
            onClick={() => toggle(h.n)} onKeyDown={(e) => (e.key === ' ' || e.key === 'Enter') && toggle(h.n)}>
            <div class="tick">{done[h.n] ? '✓' : h.n}</div>
            <div>
              <div style={{ fontWeight: 800 }}>{h.name}</div>
              <div class="small muted">{h.min}</div>
            </div>
          </div>
        ))}
      </section>
      <section class="card">
        <h2>Phrases of the day</h2>
        <p class="small muted" style={{ margin: 0 }}>
          Your 3 phrases will appear here once the Use-It Tracker is built. For now, pick 3 from today's reviews and use each one with your friend, in a text and in your journal, e.g. <FaText>دلم برات تنگ شده</FaText> (I miss you).
        </p>
      </section>
      {useIt && <ToolCard t={useIt} />}
    </>
  );
}
