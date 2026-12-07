import { useEffect, useState } from 'preact/hooks';
import { db, metricSeries, type CardRow, type UsageDayRow } from '../../core/db';
import { FaText } from '../../ui/FaText';
import { MetricTile } from '../../ui/Spark';
import { UseItCard } from '../../ui/UseItCard';

const WHERE: Record<string, string> = { text: 'text', friend: 'friend', journal: 'journal', monologue: 'retelling', sara: 'Sara', other: 'other' };

/** Use-It Tracker page: today's 3, the phrases you've made your own, and the two numbers. */
export function UseIt() {
  const [active, setActive] = useState<CardRow[]>([]);
  const [usage, setUsage] = useState<UsageDayRow[]>([]);
  const [hits, setHits] = useState<number[]>([]);
  const [act, setAct] = useState<number[]>([]);
  const load = async () => {
    setActive(await db.cards.where('ladder').equals('active').toArray());
    setUsage(await db.usage.toArray());
    const lastPerDay = (rows: { value: number; tags?: Record<string, string> }[]) => [...new Map(rows.map((r) => [r.tags?.date, r.value])).values()];
    setHits(lastPerDay(await metricSeries('use.dailyHits')));
    setAct(lastPerDay(await metricSeries('use.activePhrases')));
  };
  useEffect(() => { load(); }, []);
  const placesOf = (id: string) => [...new Set(usage.flatMap((d) => d.uses).filter((u) => u.cardId === id && u.correct !== false).map((u) => WHERE[u.where] ?? u.where))];

  return (
    <>
      <UseItCard onChange={load} />
      <div style={{ display: 'grid', gridTemplateColumns: '1fr 1fr', gap: 10 }}>
        <MetricTile label="Phrases you own" value={act.at(-1) ?? active.length} lowerIsBetter={false} series={act.slice(-30)} />
        <MetricTile label="Used today" value={hits.at(-1) ?? 0} unit="/ 3" lowerIsBetter={false} series={hits.slice(-30)} />
      </div>
      <section class="card stack">
        <h3 style={{ margin: 0 }}>Phrases you own ({active.length})</h3>
        <p class="small muted" style={{ margin: 0 }}>A phrase is yours after 3 correct uses in at least 2 places (say, a text and your journal).</p>
        {active.map((c) => (
          <div key={c.id} class="row" style={{ flexWrap: 'nowrap', borderBlockStart: '1px solid var(--line)', paddingBlockStart: 6 }}>
            <FaText class="grow">{c.fa}</FaText>
            <span class="small muted">{placesOf(c.id).join(', ')}</span>
          </div>
        ))}
      </section>
    </>
  );
}
