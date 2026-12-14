import { ulid } from '../core/db';
import { RELATIONS, type FamilyMember, type Relation } from '../core/plan/missions';
import { settings, updateSettings } from '../ui/state';

/**
 * Family Map (missions plan, build 3): the relatives you really talk to, as relations only. Each one makes
 * the weekly mission scenes sound like them: their city, شما or تو, how fast they talk, three facts.
 * No names: a name typed into a fact is hidden by "Other names to hide" before anything leaves the phone.
 */
export function FamilyMap() {
  const fam = settings.value.family ?? [];
  const save = (next: FamilyMember[]) => updateSettings({ family: next });
  const set = (id: string, patch: Partial<FamilyMember>) => save(fam.map((f) => (f.id === id ? { ...f, ...patch } : f)));
  const add = () => {
    const used = new Set(fam.map((f) => f.relation));
    const relation = (Object.keys(RELATIONS) as Relation[]).find((r) => !used.has(r)) ?? 'cousin';
    save([...fam, { id: ulid(), relation, address: relation === 'grandma' || relation === 'grandpa' ? 'shoma' : 'to', speed: 'normal', facts: ['', '', ''] }]);
  };
  return (
    <section class="card stack" id="key-family">
      <h2>Family Map</h2>
      <p class="small muted" style={{ margin: 0 }}>
        Who you want to talk to in Persian. Sara plays them in your weekly missions. <b>Relations only, no names</b>; facts like
        "retired teacher" or "loves gardening" make the scenes real. Up to 12.
      </p>
      {fam.map((f) => (
        <div key={f.id} class="stack fam-row" style={{ gap: 8 }}>
          <div class="row" style={{ gap: 8 }}>
            <select aria-label="Relation" value={f.relation} onChange={(e) => set(f.id, { relation: e.currentTarget.value as Relation })}>
              {(Object.keys(RELATIONS) as Relation[]).map((r) => <option key={r} value={r}>{RELATIONS[r].en}</option>)}
            </select>
            <input type="text" aria-label="City" placeholder="City (e.g. Shiraz)" value={f.city ?? ''} style={{ flex: 1, minWidth: 100 }}
              onChange={(e) => set(f.id, { city: e.currentTarget.value.trim() || undefined })} />
          </div>
          <div class="row" style={{ gap: 8 }}>
            <select aria-label="Age" value={f.age ?? ''} onChange={(e) => set(f.id, { age: (e.currentTarget.value || undefined) as FamilyMember['age'] })}>
              <option value="">Age?</option><option value="young">Young</option><option value="middle">Middle-aged</option><option value="older">Older</option>
            </select>
            <select aria-label="How you address them" value={f.address} onChange={(e) => set(f.id, { address: e.currentTarget.value as FamilyMember['address'] })}>
              <option value="shoma">شما (polite)</option><option value="to">تو (close)</option>
            </select>
            <select aria-label="How fast they talk" value={f.speed} onChange={(e) => set(f.id, { speed: e.currentTarget.value as FamilyMember['speed'] })}>
              <option value="slow">Talks slowly</option><option value="normal">Normal speed</option><option value="fast">Talks fast</option>
            </select>
          </div>
          {[0, 1, 2].map((i) => (
            <input key={i} type="text" dir="auto" aria-label={`Fact ${i + 1}`} placeholder={['A fact, e.g. retired teacher', 'Another, e.g. always asks when you will visit', 'One more'][i]}
              value={f.facts[i] ?? ''} onChange={(e) => { const facts = [...f.facts]; facts[i] = e.currentTarget.value; set(f.id, { facts }); }} />
          ))}
          <button class="btn ghost sm" style={{ alignSelf: 'flex-start' }} onClick={() => save(fam.filter((x) => x.id !== f.id))}>Remove</button>
        </div>
      ))}
      {fam.length < 12 && <button class="btn ghost" onClick={add}>Add a relative</button>}
    </section>
  );
}
