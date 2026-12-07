import { useEffect, useState } from 'preact/hooks';
import { ALL_STEPS, FAMILIES, formatMeasure, nextStep, type FamilyId, type Measures } from '../core/milestones/defs';
import { cancel, newTopic, NUDGE_IDS, publish } from '../core/notify/ntfy';
import { Bird } from '../ui/Bird';
import { Icon } from '../ui/Icon';
import { appLink, checkNow, measures, milestoneSettings, notifySettings, syncNudge } from '../ui/milestones';
import { updateSettings } from '../ui/state';

export const FAMILY_ICON: Record<FamilyId, string> = {
  streak: 'flame', phrases: 'phrases', used: 'use-it', verbs: 'verb-ladder', pace: 'speak', speaking: 'mirror', writing: 'daftar', tests: 'flag',
};

const NTFY_APP = 'https://apps.apple.com/gb/app/ntfy/id1625396347';

function when(at: number): string {
  return new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', day: 'numeric', month: 'short' }).format(at);
}

/** Milestones: what you've reached, what's next in each family, and how you're told about it. */
export function MilestonesPage() {
  useEffect(() => { void checkNow(); }, []);
  const m = measures.value;
  const ms = milestoneSettings();
  const reached = ms.reached;
  const off = ms.off;
  const count = ALL_STEPS.filter((s) => reached[s.id]).length;
  const latest = ALL_STEPS.filter((s) => reached[s.id]).sort((a, b) => reached[b.id]! - reached[a.id]!)[0];

  const toggle = (id: FamilyId, on: boolean) =>
    updateSettings({ milestones: { ...ms, reached, off: on ? off.filter((x) => x !== id) : [...off, id] } });

  return (
    <>
      <section class="card ms-hero">
        <Bird size={64} />
        <div class="grow">
          <div class="headline">{count ? `${count} of ${ALL_STEPS.length} milestones reached` : 'Your first milestone is close'}</div>
          <div class="small muted">
            {latest ? `Latest: ${latest.title}, ${when(reached[latest.id]!)}.` : 'Tick one habit today: a 3-day streak is the first one.'}
          </div>
        </div>
      </section>

      <h3 class="section-title">On the way <span class="faint">lined up with your self-tests</span></h3>
      <section class="card list">
        {FAMILIES.filter((f) => !off.includes(f.id)).map((f) => <FamilyRow key={f.id} id={f.id} m={m} reached={reached} />)}
      </section>

      <NotifyCard />

      <h3 class="section-title">What to celebrate</h3>
      <section class="card stack" style={{ gap: 4 }}>
        {FAMILIES.map((f) => (
          <label class="switch-row" key={f.id}>
            <input type="checkbox" checked={!off.includes(f.id)} onChange={(e) => toggle(f.id, e.currentTarget.checked)} />
            <span class="grow">
              <span style={{ fontWeight: 600 }}>{f.name}</span>
              <span class="small muted" style={{ display: 'block' }}>{f.blurb}</span>
            </span>
          </label>
        ))}
      </section>
    </>
  );
}

function FamilyRow({ id, m, reached }: { id: FamilyId; m: Measures | null; reached: Record<string, number> }) {
  const f = FAMILIES.find((x) => x.id === id)!;
  const next = m ? nextStep(id, m, reached) : undefined;
  const done = f.steps.filter((s) => reached[s.id]);
  const value = id === 'tests' ? undefined : (m?.[id] as number | undefined);
  return (
    <div class="ms-row">
      <div class="head">
        <span class="icon"><Icon name={FAMILY_ICON[id]} size={22} /></span>
        <div class="grow">
          <div class="name">{f.name}</div>
          <div class="small muted">
            {id === 'tests'
              ? `${done.length} of 4 passed`
              : `Now ${formatMeasure(id, value)}`}
            {next ? ` · next: ${next.step.title}` : ' · all reached'}
          </div>
        </div>
      </div>
      {next && id !== 'tests' && (
        <div class="bar" role="progressbar" aria-label={`${f.name}: progress to ${next.step.title}`} aria-valuemin={0} aria-valuemax={100} aria-valuenow={Math.round(next.progress * 100)}>
          <span style={{ inlineSize: `${Math.round(next.progress * 100)}%` }} />
        </div>
      )}
      {done.length > 0 && (
        <div class="chips">
          {done.map((s) => <span class="chip" key={s.id} title={`Reached ${when(reached[s.id]!)}`}><Icon name="check" size={14} />{s.title}</span>)}
        </div>
      )}
    </div>
  );
}

/** Phone notifications through the free ntfy app (D-30): set up, test, nudge time, turn off. */
function NotifyCard() {
  const n = notifySettings();
  const [msg, setMsg] = useState<{ ok: boolean; text: string } | null>(null);
  const [busy, setBusy] = useState(false);
  const set = async (patch: Partial<typeof n>, resync = false) => {
    await updateSettings({ notify: { ...notifySettings(), ...patch } });
    if (resync) await syncNudge();
  };

  const test = async () => {
    setBusy(true);
    try {
      await publish(notifySettings(), { title: 'Bolbol · سلام!', body: 'Phone notifications work. Milestones and the evening nudge will arrive here.', click: appLink('/milestones') });
      setMsg({ ok: true, text: 'Sent. It should be on your phone within a few seconds.' });
    } catch (e) {
      setMsg({ ok: false, text: e instanceof Error ? `${e.message} Check you're online and try again.` : 'Could not reach ntfy. Try again.' });
    } finally {
      setBusy(false);
    }
  };

  const turnOff = async () => {
    const cur = notifySettings();
    try { for (const id of NUDGE_IDS) await cancel(cur, id); } catch { /* offline: the queued nudges simply arrive once more */ }
    await updateSettings({ notify: { ...cur, topic: undefined, scheduled: [] } });
    setMsg(null);
  };

  const copy = async () => {
    try { await navigator.clipboard.writeText(n.topic ?? ''); setMsg({ ok: true, text: 'Topic copied.' }); } catch { /* the topic text is selectable */ }
  };

  const queued = (n.scheduled ?? [])[0];

  return (
    <>
      <h3 class="section-title">On your phone <span class="faint">optional</span></h3>
      <section class="card stack">
        {!n.topic ? (
          <>
            <p class="muted" style={{ margin: 0 }}>
              Get a notification when you reach a milestone, and a gentle nudge in the evening if you haven't done anything yet that day.
              It uses <b>ntfy</b>, a free notification app, because Bolbol has no server of its own and your progress stays on this phone.
            </p>
            <button class="btn" onClick={() => set({ topic: newTopic() }, true)}>Set up phone notifications</button>
          </>
        ) : (
          <>
            <ol class="steps">
              <li>Install the free <a href={NTFY_APP} target="_blank" rel="noopener">ntfy app</a> and allow notifications.</li>
              <li>In ntfy, tap <b>+</b>, paste this topic and tap <b>Subscribe</b>. Keep it to yourself: anyone with it could read your nudges.</li>
            </ol>
            <div class="row" style={{ flexWrap: 'nowrap' }}>
              <div class="topic grow">{n.topic}</div>
              <button class="btn ghost sm" onClick={copy}>Copy</button>
            </div>
            <button class="btn ghost" disabled={busy} onClick={test}>{busy ? 'Sending…' : 'Send a test'}</button>
            {msg && <p class={msg.ok ? 'ok-box' : 'error-box'} style={{ margin: 0 }} role="status">{msg.text}</p>}
            <hr />
            <label class="switch-row">
              <input type="checkbox" checked={n.milestones} onChange={(e) => set({ milestones: e.currentTarget.checked })} />
              <span class="grow">Tell me when I reach a milestone</span>
            </label>
            {n.milestones && (
              <label class="switch-row">
                <input type="checkbox" checked={n.details} onChange={(e) => set({ details: e.currentTarget.checked })} />
                <span class="grow">
                  Say which milestone
                  <span class="small muted" style={{ display: 'block' }}>Off: the notification only says you reached one. On: it names it, so ntfy's server sees that line.</span>
                </span>
              </label>
            )}
            <label class="switch-row">
              <input type="checkbox" checked={n.nudge} onChange={(e) => set({ nudge: e.currentTarget.checked }, true)} />
              <span class="grow">
                Evening nudge if nothing's ticked
                <span class="small muted" style={{ display: 'block' }}>
                  {n.nudge && queued ? `Next one queued for ${new Intl.DateTimeFormat('en-GB', { timeZone: 'Europe/London', weekday: 'long', hour: 'numeric', minute: '2-digit', hour12: true }).format(queued)}; it's cancelled as soon as you tick a habit.` : 'Never miss twice.'}
                </span>
              </span>
            </label>
            {n.nudge && (
              <label class="field">
                Nudge time (UK)
                <input type="time" value={n.nudgeTime} onChange={(e) => e.currentTarget.value && set({ nudgeTime: e.currentTarget.value }, true)} />
              </label>
            )}
            <p class="small muted" style={{ margin: 0 }}>
              ntfy.sh only ever sees this topic and the message text, never your phrases, recordings or numbers. The nudge is queued there
              in advance, which is how it reaches you when Bolbol is closed.
            </p>
            <button class="btn ghost" onClick={turnOff}>Turn off phone notifications</button>
          </>
        )}
      </section>
    </>
  );
}
