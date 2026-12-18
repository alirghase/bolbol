import { useEffect, useRef, useState } from 'preact/hooks';
import { db, type CardRow, type SessionRow } from '../../core/db';
import { estimateUsd } from '../../core/claude/models';
import { dueCards } from '../../core/srs/review';
import type { Grade } from '../../core/srs/fsrs';
import { settings } from '../../ui/state';
import { go } from '../../ui/router';
import { FaText } from '../../ui/FaText';
import {
  MAX_MINE, SAMPLE, checkText, closeEmpty, clozeForms, clozeParts, createMine, decide, finishPicking, glossAndSave, mineSessions,
  openWords, review, saveReviewRound, type MineState, type Part,
} from './logic';

// Tokens from the redesign first, today's theme as the fallback, so this screen fits either.
const ACCENT = 'var(--accent, var(--lapis))';
const ACCENT_SOFT = 'var(--accent-soft, var(--lapis-soft))';
const DRAFT = 'bolbol-mine-draft';

export function Mine({ sub }: { sub?: string }) {
  if (sub === 'review') return <Review />;
  return sub ? <SessionView id={sub} /> : <Home />;
}

function hear(text: string) {
  if (typeof speechSynthesis === 'undefined') return;
  const v = speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith('fa'));
  if (!v) return;
  speechSynthesis.cancel();
  const u = new SpeechSynthesisUtterance(text);
  u.voice = v;
  u.lang = v.lang;
  speechSynthesis.speak(u);
}

/** A sentence with some words picked out: marked (new words) or blanked (cloze). */
function Sentence({ parts, blank, big }: { parts: Part[]; blank?: boolean; big?: boolean }) {
  return (
    <FaText as="p" class={big ? 'big-fa' : undefined}>
      {parts.map((p) => (!p.gap ? p.text : blank
        ? <span style={{ display: 'inline-block', minInlineSize: '3.5em', borderBlockEnd: `2px solid ${ACCENT}`, marginInline: 2 }} aria-label="blank">&nbsp;</span>
        : <mark style={{ background: ACCENT_SOFT, color: 'inherit', borderRadius: 6, paddingInline: 3 }}>{p.text}</mark>))}
    </FaText>
  );
}

function Home() {
  const [text, setText] = useState(() => localStorage.getItem(DRAFT) ?? '');
  const [title, setTitle] = useState('');
  const [url, setUrl] = useState('');
  const [problem, setProblem] = useState<string | undefined>();
  const [busy, setBusy] = useState(false);
  const [due, setDue] = useState<number | null>(null);
  const [total, setTotal] = useState(0);
  const [past, setPast] = useState<SessionRow[]>([]);
  useEffect(() => {
    dueCards('mine').then((c) => setDue(c.length));
    db.cards.where('source.tool').equals('mine').count().then(setTotal);
    mineSessions().then(setPast);
  }, []);

  const find = async () => {
    const why = checkText(text);
    setProblem(why);
    if (why) return;
    setBusy(true);
    const s = await createMine({ text, title, url });
    localStorage.removeItem(DRAFT);
    go(`/tool/mine/${s.id}`);
  };

  return (
    <>
      {total > 0 && (
        <section class="card row">
          <div class="grow">
            <div style={{ fontWeight: 800 }}>{due ? `${due} sentence${due === 1 ? '' : 's'} to review` : 'All caught up'}</div>
            <div class="small muted">{total} mined so far</div>
          </div>
          <a class="btn" href="#/tool/mine/review" aria-disabled={!due}>Review</a>
        </section>
      )}

      <section class="card stack">
        <div>
          <h2 style={{ margin: 0 }}>Mine sentences</h2>
          <p class="muted" style={{ marginBlock: '4px 0' }}>
            Paste Persian you came across: a video's transcript, a post, an article, a chat. Bolbol finds the sentences with just one word you don't know yet. Those are the easiest to learn from.
          </p>
        </div>
        <textarea dir="rtl" lang="fa" class="fa" style={{ minBlockSize: 160 }} placeholder="متن فارسی رو اینجا بذار…" value={text}
          onInput={(e) => { setText(e.currentTarget.value); localStorage.setItem(DRAFT, e.currentTarget.value); }} />
        <input type="text" placeholder="Where it's from (optional), e.g. a series, episode 3" value={title} onInput={(e) => setTitle(e.currentTarget.value)} />
        <input type="text" inputMode="url" placeholder="Link to the original (optional)" value={url} onInput={(e) => setUrl(e.currentTarget.value)} />
        {problem && <div class="error-box">{problem}</div>}
        <button class="btn" disabled={busy || !text.trim()} onClick={find}>{busy ? 'Looking…' : 'Find sentences'}</button>
        <div class="row small muted" style={{ justifyContent: 'space-between' }}>
          <span>The text stays on this phone.</span>
          {!text.trim() && <button class="btn ghost" style={{ padding: '4px 10px' }} onClick={() => setText(SAMPLE)}>Try a sample</button>}
        </div>
      </section>

      {past.length > 0 && (
        <section class="card stack">
          <h3 style={{ margin: 0 }}>Past hauls</h3>
          {past.slice(0, 10).map((s) => {
            const st = s.analysis as MineState;
            return (
              <a href={`#/tool/mine/${s.id}`} class="row" style={{ textDecoration: 'none', color: 'inherit' }}>
                <bdi dir="auto" class="grow">{st.title}</bdi>
                <span class="small muted">{st.stage === 'done' ? `${st.cardIds.length} cards` : 'unfinished'}</span>
              </a>
            );
          })}
        </section>
      )}
    </>
  );
}

function SessionView({ id }: { id: string }) {
  const [s, setS] = useState<SessionRow | null | undefined>(undefined);
  useEffect(() => { db.sessions.get(id).then((r) => setS(r ?? null)); }, [id]);
  if (s === undefined) return <p class="muted">Loading…</p>;
  if (s === null) return <div class="card">This haul is gone. <a href="#/tool/mine">Mine something new</a></div>;
  const st = s.analysis as MineState;
  if (st.stage === 'picking') return <Picking s={s} onChange={setS} />;
  if (st.stage === 'glossing') return <Glossing s={s} onChange={setS} />;
  return <Done s={s} onChange={setS} />;
}

function Picking({ s, onChange }: { s: SessionRow; onChange: (s: SessionRow) => void }) {
  const st = s.analysis as MineState;
  const item = st.items[st.at]!;
  const open = openWords(st, st.at);
  // One new word: it's picked already. Several: tap the ones you don't know; the rest count as known.
  const fresh = () => new Set(open.length === 1 ? [open[0]!.key] : []);
  const [on, setOn] = useState<Set<string>>(fresh);
  const [busy, setBusy] = useState(false);
  useEffect(() => setOn(fresh()), [st.at]);
  const chosen = open.filter((w) => on.has(w.key));
  const act = async (d: Parameters<typeof decide>[1]) => {
    setBusy(true);
    onChange(await decide(s, d));
    setBusy(false);
  };
  const toggle = (k: string) => {
    const n = new Set(on);
    if (n.has(k)) n.delete(k); else n.add(k);
    setOn(n);
  };

  return (
    <>
      <div class="row small muted" style={{ justifyContent: 'space-between' }}>
        <span>Sentence {st.at + 1} of {st.items.length}</span>
        <span>{st.picks.length} of {MAX_MINE} mined</span>
      </div>
      <div style={{ blockSize: 6, borderRadius: 3, background: 'var(--line)' }}>
        <div style={{ blockSize: 6, borderRadius: 3, background: ACCENT, inlineSize: `${(100 * st.picks.length) / MAX_MINE}%` }} />
      </div>

      <section class="card stack">
        <Sentence parts={clozeParts(item.fa, open.map((w) => w.form))} big />
        <div class="small muted">{open.length === 1 ? 'Tap the word if you already know it.' : "Tap the words you don't know. The rest count as known."}</div>
        <div class="row" style={{ flexWrap: 'wrap', gap: 8 }}>
          {open.map((w) => (
            <button class="btn ghost" aria-pressed={on.has(w.key)} onClick={() => toggle(w.key)}
              style={on.has(w.key) ? { padding: '6px 12px', background: ACCENT_SOFT, borderColor: ACCENT } : { padding: '6px 12px' }}>
              <FaText>{w.form}</FaText>
            </button>
          ))}
        </div>
        <button class="btn" disabled={busy || !chosen.length} onClick={() => act({ kind: 'mine', targets: chosen.map((w) => w.key) })}>
          {chosen.length ? `Mine it (${chosen.length} new word${chosen.length === 1 ? '' : 's'})` : 'Mine it'}
        </button>
        <div class="row" style={{ gap: 8 }}>
          <button class="btn ghost grow" disabled={busy} onClick={() => act({ kind: 'known' })}>I know these</button>
          <button class="btn ghost grow" disabled={busy} onClick={() => act({ kind: 'skip' })}>Skip</button>
        </div>
      </section>
      <button class="btn ghost" disabled={busy} onClick={async () => onChange(await finishPicking(s))}>
        {st.picks.length ? `Finish with ${st.picks.length}` : 'Stop here'}
      </button>
    </>
  );
}

function Glossing({ s, onChange }: { s: SessionRow; onChange: (s: SessionRow) => void }) {
  const st = s.analysis as MineState;
  const [busy, setBusy] = useState(false);
  const hasKey = !!settings.value.keys.anthropic;
  const run = async () => {
    setBusy(true);
    onChange(await glossAndSave(s, settings.value));
    setBusy(false);
  };
  const started = useRef(false);
  useEffect(() => {
    if (hasKey && !st.error && !started.current) { started.current = true; run(); }
  }, []);
  return (
    <section class="card stack">
      <h2 style={{ margin: 0 }}>{st.picks.length} sentence{st.picks.length === 1 ? '' : 's'} mined</h2>
      {!hasKey ? (
        <>
          <p style={{ margin: 0 }}>Translating them and glossing the new words needs your Anthropic key. Your picks are saved: come back after adding it.</p>
          <a class="btn" href="#/settings">Add it in Settings</a>
        </>
      ) : st.error && !busy ? (
        <>
          <div class="error-box">Couldn't make the cards: {st.error}</div>
          <button class="btn" onClick={run}>Try again</button>
        </>
      ) : (
        <p class="muted" style={{ margin: 0 }}>Translating and glossing… (about ${estimateUsd('extract', 3000, 1500).toFixed(3)})</p>
      )}
    </section>
  );
}

function Done({ s, onChange }: { s: SessionRow; onChange: (s: SessionRow) => void }) {
  const st = s.analysis as MineState;
  const [cards, setCards] = useState<CardRow[]>([]);
  useEffect(() => {
    db.cards.bulkGet(st.cardIds).then((r) => setCards(r.filter((c): c is CardRow => !!c)));
    if (s.status !== 'done') closeEmpty(s).then(onChange);
  }, [s.id]);
  const remove = async (id: string) => {
    await db.cards.delete(id);
    setCards(cards.filter((c) => c.id !== id));
  };
  const words = st.picks.reduce((n, p) => n + p.targets.length, 0);

  return (
    <>
      <section class="card stack">
        <h2 style={{ margin: 0 }}>{cards.length ? `${cards.length} new card${cards.length === 1 ? '' : 's'}` : 'Nothing new to mine'}</h2>
        <div class="muted">
          You knew {Math.round(st.coverage * 100)}% of the words in “<bdi dir="auto">{st.title}</bdi>”.
          {words > 0 && ` ${words} new word${words === 1 ? '' : 's'} to learn.`}
          {st.markedKnown > 0 && ` ${st.markedKnown} marked as known, so they won't come up again.`}
          {st.knownAll > 0 && ` ${st.knownAll} sentence${st.knownAll === 1 ? ' was' : 's were'} all known.`}
          {st.tooHard > 0 && ` ${st.tooHard} had more than 3 new words and were left out.`}
        </div>
        {cards.length > 0 && <a class="btn" href="#/tool/mine/review">Review them now</a>}
        <a class="btn ghost" href="#/tool/mine">Mine more</a>
        {st.url && <a class="small" href={st.url} target="_blank" rel="noopener">Open the original</a>}
      </section>
      {cards.map((c) => (
        <section class="card stack" style={{ gap: 4 }}>
          <Sentence parts={clozeParts(c.fa, clozeForms(c))} />
          <div>{c.en}</div>
          {c.note && <div class="small muted">{c.note}</div>}
          {c.formal && <div class="small muted">Written: <FaText>{c.formal}</FaText></div>}
          {settings.value.showFinglish && c.tr && <div class="small muted"><i>{c.tr}</i></div>}
          <button class="btn ghost" style={{ padding: '4px 10px', alignSelf: 'flex-start' }} onClick={() => remove(c.id)}>Remove</button>
        </section>
      ))}
    </>
  );
}

const GRADES: { g: Grade; label: string }[] = [
  { g: 1, label: 'Again' }, { g: 2, label: 'Hard' }, { g: 3, label: 'Good' }, { g: 4, label: 'Easy' },
];

function Review() {
  const [queue, setQueue] = useState<CardRow[] | null>(null);
  const [shown, setShown] = useState(false);
  const [grades, setGrades] = useState<Grade[]>([]);
  const [busy, setBusy] = useState(false);
  const [retried, setRetried] = useState<Set<string>>(new Set());
  const t0 = useRef(Date.now());
  useEffect(() => { dueCards('mine').then(setQueue); }, []);
  useEffect(() => { t0.current = Date.now(); setShown(false); }, [queue?.[0]?.id]);

  if (!queue) return <p class="muted">Loading…</p>;
  const c = queue[0];
  if (!c) {
    const right = grades.filter((g) => g > 1).length;
    return (
      <section class="card stack">
        <h2 style={{ margin: 0 }}>{grades.length ? `${grades.length} reviewed` : 'Nothing due'}</h2>
        {grades.length > 0 && <div class="muted">You recalled {right} of {grades.length}.</div>}
        <a class="btn" href="#/tool/mine">Mine more sentences</a>
      </section>
    );
  }
  const grade = async (g: Grade) => {
    setBusy(true);
    const next = await review(c, g, Date.now() - t0.current);
    const all = [...grades, g];
    setGrades(all);
    // A missed sentence comes back once at the end of this round, like a missed verb in the ladder.
    const rest = queue.slice(1);
    const again = g === 1 && !retried.has(c.id);
    if (again) setRetried(new Set([...retried, c.id]));
    const q = again ? [...rest, next] : rest;
    if (!q.length) await saveReviewRound(all);
    setQueue(q);
    setShown(false);
    setBusy(false);
  };
  const forms = clozeForms(c);

  return (
    <>
      <div class="row small muted" style={{ justifyContent: 'space-between' }}>
        <span>{queue.length} to go</span>
        <span>{grades.length} done</span>
      </div>
      <section class="card stack">
        <Sentence parts={clozeParts(c.fa, forms)} blank={!shown} big />
        <div class="muted">{c.en}</div>
        {!shown ? (
          <button class="btn" onClick={() => { setShown(true); hear(c.fa); }}>Show</button>
        ) : (
          <>
            {c.note && <div style={{ fontWeight: 700 }}>{c.note}</div>}
            {c.formal && <div class="small muted">Written: <FaText>{c.formal}</FaText></div>}
            {settings.value.showFinglish && c.tr && <div class="small muted"><i>{c.tr}</i></div>}
            <button class="btn ghost" style={{ padding: '4px 10px', alignSelf: 'flex-start' }} onClick={() => hear(c.fa)}>Hear it</button>
            <div class="row" style={{ gap: 6 }}>
              {GRADES.map((x) => (
                <button class={`btn${x.g === 3 ? '' : ' ghost'} grow`} style={{ paddingInline: 4 }} disabled={busy} onClick={() => grade(x.g)}>{x.label}</button>
              ))}
            </div>
          </>
        )}
      </section>
      {c.source.url && <a class="small" href={c.source.url} target="_blank" rel="noopener">From: {c.source.note ?? 'the original'}</a>}
    </>
  );
}
