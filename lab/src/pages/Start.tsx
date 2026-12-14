import { useEffect, useState } from 'preact/hooks';
import { db, habitDay, londonDate, type HabitNo } from '../core/db';
import { episodeOn, watchUrl, MAJID_CHANNEL } from '../core/plan/majid';
import { goalsFor, missionOn, nextMission, savedMissionRuns, RELATIONS } from '../core/plan/missions';
import { rampFor, totalMins, LEVELS, type Level, type Ramp, type Round, type RoundId } from '../core/plan/start';
import { activate, begin, current, finish, rounds, run, setLevel, skip, today, undo, type RunState } from '../ui/startRun';
import { Icon } from '../ui/Icon';
import { Mixed } from '../ui/Mixed';
import { settings } from '../ui/state';

/** Rounds already done today some other way (the tool ticked its block, or the mission run was saved). */
export async function autoDone(date = londonDate()): Promise<Set<RoundId>> {
  const done = (await habitDay(date)).done;
  const out = new Set<RoundId>();
  const by: [RoundId, HabitNo][] = [['daily3', 4], ['listen', 6], ['write', 7], ['talk', 5]];
  for (const [id, h] of by) if (done[h]) out.add(id);
  const runs = (await savedMissionRuns()).filter((r) => r.date === date);
  if (runs.some((r) => r.run === 'rehearse')) out.add('rehearse');
  if (runs.some((r) => r.run === 'hard')) out.add('hard');
  return out;
}

/** Date → blocks done, for the ramp. */
export async function habitHistory(): Promise<Record<string, HabitNo[]>> {
  const rows = await db.habits.toArray();
  return Object.fromEntries(rows.map((r) => [r.date, Object.keys(r.done).map(Number) as HabitNo[]]));
}

export function useStart(): { ramp?: Ramp; r?: RunState; auto: Set<RoundId>; reload: () => void } {
  const [ramp, setRamp] = useState<Ramp>();
  const [auto, setAuto] = useState<Set<RoundId>>(new Set());
  const [, tick] = useState(0);
  const load = async () => {
    const rp = rampFor(londonDate(), await habitHistory());
    setRamp(rp);
    setAuto(await autoDone());
    tick((x) => x + 1);
  };
  useEffect(() => { void load(); }, []);
  const r = ramp ? (run.value && run.value.date === londonDate() ? run.value : today(ramp.mins)) : undefined;
  return { ramp, r, auto, reload: () => void load() };
}

const isDone = (r: RunState, auto: Set<RoundId>, id: RoundId) => r.done.includes(id) || auto.has(id);

/** The Start card on Today: one button that runs the day. */
export function StartCard() {
  const { ramp, r, auto } = useStart();
  if (!ramp || !r) return null;
  const rs = rounds(r);
  const n = rs.filter((x) => isDone(r, auto, x.id)).length;
  const c = current(r, auto);
  return (
    <section class="card stack start-card" aria-label="Start your day">
      <div class="row" style={{ justifyContent: 'space-between', alignItems: 'baseline' }}>
        <div class="overline">{r.level === ramp.mins ? 'Today' : 'Today, your pick'} · {totalMins(rs)} min · {n} of {rs.length} rounds</div>
        <a class="small" href="#/start">Rounds</a>
      </div>
      <div class="headline">{c ? (n ? `Next: ${c.name}` : 'Your day, one round after another') : 'All rounds done. Lovely.'}</div>
      <div class="small muted">{c ? c.how : 'Anything more today is a bonus.'}</div>
      {c && <button class="btn start-btn" onClick={() => begin(r, auto)}><Icon name="play" size={20} /> {n ? 'Carry on' : 'Start'}</button>}
    </section>
  );
}

/** #/start: the day's rounds, the level, and the two inline rounds (Majid, next mission). */
export function StartPage({ sub }: { sub?: string }) {
  if (sub === 'majid') return <MajidRound />;
  if (sub === 'mission') return <NextMissionRound />;
  return <Rounds />;
}

function Rounds() {
  const { ramp, r, auto, reload } = useStart();
  if (!ramp || !r) return <p class="muted">Loading…</p>;
  const rs = rounds(r);
  const c = current(r, auto);
  const ep = episodeOn(r.date);
  return (
    <>
      <section class="card stack">
        <div class="overline">Today · {totalMins(rs)} minutes</div>
        <div class="small muted">{ramp.why}</div>
        <div class="seg" role="radiogroup" aria-label="How long today">
          {LEVELS.map((l) => (
            <button key={l} role="radio" aria-checked={r.level === l} onClick={() => setLevel(l as Level, r)}>
              {l}{l === ramp.mins ? ' ★' : ''}
            </button>
          ))}
        </div>
        <p class="small faint" style={{ margin: 0 }}>★ is what you've earned. Short on time? Pick less: the first rounds matter most.</p>
        {c ? <button class="btn start-btn" onClick={() => begin(r, auto)}><Icon name="play" size={20} /> {r.done.length || auto.size ? `Carry on: ${c.name}` : 'Start'}</button>
          : <p class="banner" style={{ margin: 0 }}>All rounds done for today.</p>}
      </section>
      <section class="card list" aria-label="Rounds">
        {rs.map((x, i) => {
          const done = isDone(r, auto, x.id);
          const skipped = r.skipped.includes(x.id);
          return (
            <div key={x.id} class={`habit${done ? ' done' : ''}`}>
              <button class="tick" aria-label={`${x.name}: ${done ? 'done' : 'not done'}`} aria-pressed={done}
                onClick={async () => { if (done) undo(r, x.id); else await finish(r, x.id, auto, false); reload(); }}>
                {done ? <Icon name="check" size={16} /> : <span class="small">{i + 1}</span>}
              </button>
              <div class="grow">
                <div class="name">{x.name} <span class="small faint">{x.mins} min{skipped ? ' · skipped' : ''}</span></div>
                <div class="small muted"><Mixed text={x.how} /></div>
                {x.id === 'listen' && ep && <div class="small muted">Warm-up, optional: 10 minutes of Majid, <a href={watchUrl(ep.id)} target="_blank" rel="noopener">{ep.title}</a>.</div>}
                {x.id === 'talk' && <div class="small"><a href="#/tool/sara/mission/rerun">No friend today? Rerun an old mission with Sara</a></div>}
              </div>
              <a class="open" href={x.href} onClick={() => activate(r)} aria-label={`Open ${x.name}`}><Icon name="chevron" size={20} /></a>
            </div>
          );
        })}
      </section>
      {c && <button class="btn ghost sm" onClick={() => skip(r, c.id, auto)}>Skip {c.name} today</button>}
    </>
  );
}

/** Sunday: this week's Majid episode, on YouTube (never embedded or copied). */
function MajidRound() {
  const ep = episodeOn(londonDate());
  return (
    <section class="card stack">
      <div class="overline">Majid · week {ep?.week ?? '–'}</div>
      {ep ? (
        <>
          <div class="headline">{ep.title}</div>
          <p class="small muted" style={{ margin: 0 }}><Mixed text={ep.why} /></p>
          <ol class="small" style={{ margin: 0, paddingInlineStart: 20 }}>
            <li>Watch it once at normal speed with no subtitles.</li>
            <li>Pause after each example and say it before he does.</li>
            <li>Then the next round: tell it back in Persian for 2 minutes.</li>
          </ol>
          <a class="btn" href={watchUrl(ep.id)} target="_blank" rel="noopener"><Icon name="external" size={18} /> Watch on YouTube</a>
          {ep.also && <a class="small" href={watchUrl(ep.also.id)} target="_blank" rel="noopener">Want more? {ep.also.title}</a>}
        </>
      ) : <a class="btn" href={MAJID_CHANNEL} target="_blank" rel="noopener">Open Majid's channel</a>}
      <p class="small faint" style={{ margin: 0 }}>Opens Majid's own video on YouTube. Bolbol never copies it.</p>
    </section>
  );
}

/** Sunday: next week's mission card, so the week starts ready. */
function NextMissionRound() {
  const m = nextMission(londonDate()) ?? missionOn(londonDate());
  const fam = settings.value.family ?? [];
  if (!m) return <section class="card">The plan's missions are finished. Lovely work.</section>;
  const missing = [m.rehearse.relation, m.hard.relation].filter((x, i, a) => a.indexOf(x) === i && !fam.some((f) => f.relation === x));
  return (
    <section class="card stack mission-card">
      <div class="overline">Next week's mission · week {m.week}</div>
      <div class="headline">{m.title}</div>
      <div class="small muted"><Mixed text={`Grammar: ${m.target}`} /></div>
      <ol class="mission-goals small">{goalsFor(m).map((g) => <li key={g}><Mixed text={g} /></li>)}</ol>
      <div class="small muted">Rehearse: <b>{m.rehearse.title}</b>. Hard run: <b>{m.hard.title}</b>.</div>
      {missing.length > 0 && <p class="small" style={{ margin: 0 }}>Add {missing.map((x) => `your ${(RELATIONS[x].en.split(' (')[0] ?? '').toLowerCase()}`).join(' and ')} to the <a href="#/settings/family">Family Map</a> so Sara plays them as they really are.</p>}
    </section>
  );
}

/**
 * The bar that chains the rounds: while a Start run is going, every tool shows "Round 3 of 6 · Fix ×3"
 * with Done → next. Hidden on Today and the Start page, which have their own button.
 */
export function StartBar({ path }: { path: string }) {
  const [auto, setAuto] = useState<Set<RoundId>>(new Set());
  useEffect(() => { autoDone().then(setAuto); }, [path]);
  const r = run.value;
  if (!r || !r.active || r.date !== londonDate() || path === '/' || path.startsWith('/today') || path.startsWith('/start')) return null;
  const rs = rounds(r);
  const c = current(r, auto);
  if (!c) return null;
  // The round on screen, if it is one of today's (you may have opened one out of order); else the next one.
  const open = (x: Round) => !r.done.includes(x.id) && !auto.has(x.id);
  // A tool's own session page (#/tool/sara/<id>) belongs to that tool's first open round.
  const session = path.match(/^\/tool\/([\w-]+)\/[0-9A-Z]{20,}/)?.[1];
  const at = rs.find((x) => open(x) && (path === x.href.slice(1) || (!!session && x.href.startsWith(`#/tool/${session}/`))));
  const shown = at ?? c;
  const i = rs.indexOf(shown);
  return (
    <div class="start-bar" role="region" aria-label="Today's rounds">
      <a class="grow start-bar-text" href="#/start">
        <span class="overline">Round {i + 1} of {rs.length}</span>
        <span class="name">{shown.name}</span>
      </a>
      {at ? <button class="btn sm" onClick={() => finish(r, shown.id, auto)}>Done, next</button>
        : <a class="btn sm" href={shown.href}>Go</a>}
    </div>
  );
}
