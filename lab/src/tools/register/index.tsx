import { useEffect, useMemo, useState } from 'preact/hooks';
import { metricSeries } from '../../core/db';
import { convert, FAMILY_LABEL, registerScore, RULES, type Converted, type Direction, type Family, type Lex, type Piece, type RegisterPair, type RuleId } from '../../core/fa';
import { estimateUsd } from '../../core/claude/models';
import { knownLex } from '../../core/srs/vocab';
import { wordDiff } from '../../core/metrics/wer';
import { settings } from '../../ui/state';
import { FaText } from '../../ui/FaText';
import { WordAlign } from '../../ui/WordAlign';
import { MetricTile } from '../../ui/Spark';
import { DIRS, SAMPLE, checkFlip, checkInput, polish, practiceSet, savePair, savePracticeRound, type Check, type Polished } from './logic';

const DRAFT = 'bolbol-register-draft';

/** One colour per rule family, from the status palette, so changes read at a glance. */
export const FAMILY_COLOR: Record<Family, string> = {
  verb: 'var(--accent)', pronoun: 'var(--lapis-tone, var(--accent))', ra: 'var(--warning)', vocab: 'var(--success)',
  copula: 'var(--danger)', prep: 'var(--ink-2)', plural: 'var(--warning)',
};

let lexCache: Promise<Lex> | undefined;
function useLex(): Lex | undefined {
  const [lex, setLex] = useState<Lex>();
  useEffect(() => { (lexCache ??= knownLex()).then(setLex, () => setLex({ has: () => false })); }, []);
  return lex;
}

export function RegisterSwitcher({ sub }: { sub?: string }) {
  const [tab, setTab] = useState<'convert' | 'practice'>(sub === 'practice' ? 'practice' : 'convert');
  return (
    <>
      <div class="seg" role="tablist" aria-label="Mode">
        <button role="tab" aria-selected={tab === 'convert'} onClick={() => setTab('convert')}>Switch</button>
        <button role="tab" aria-selected={tab === 'practice'} onClick={() => setTab('practice')}>Flip it yourself</button>
      </div>
      {tab === 'convert' ? <Convert /> : <Practice />}
    </>
  );
}

/** Text with each change marked in its family's colour; tap a change to see its rule. */
export function Marked({ pieces, onPick, picked, big }: { pieces: Piece[]; onPick?: (i: number) => void; picked?: number; big?: boolean }) {
  return (
    <FaText as="p" class={big ? 'reg-text big' : 'reg-text'}>
      {pieces.map((p, i) => {
        if (!p.rules?.length) return p.text;
        const color = FAMILY_COLOR[RULES[p.rules.at(-1)!].family];
        return (
          <button type="button" class="reg-mark" aria-pressed={picked === i} onClick={() => onPick?.(i)}
            style={{ '--c': color } as Record<string, string>} title={p.rules.map((r) => RULES[r].title).join(' · ')}>
            {p.text}
          </button>
        );
      })}
    </FaText>
  );
}

export function RuleCard({ id, from, to }: { id: RuleId; from?: string; to?: string }) {
  const r = RULES[id];
  return (
    <div class="rule-card" style={{ '--c': FAMILY_COLOR[r.family] } as Record<string, string>}>
      <div class="row" style={{ gap: 8 }}>
        <span class="pill" style={{ background: 'color-mix(in srgb, var(--c) 14%, transparent)', color: 'var(--c)' }}>{FAMILY_LABEL[r.family]}</span>
        <b class="grow">{r.title}</b>
      </div>
      {from !== undefined && to !== undefined && (
        <div class="row" style={{ gap: 8 }}><FaText class="muted">{from}</FaText><span class="faint">→</span><FaText>{to}</FaText></div>
      )}
      <div class="small muted">{r.rule}</div>
      <div class="small rule-eg"><span class="faint">Spoken</span><FaText>{r.spoken}</FaText></div>
      <div class="small rule-eg"><span class="faint">Written</span><FaText>{r.formal}</FaText></div>
    </div>
  );
}

function Convert() {
  const lex = useLex();
  const [text, setText] = useState(() => localStorage.getItem(DRAFT) ?? '');
  const [dir, setDir] = useState<Direction | undefined>();
  const [picked, setPicked] = useState<number | undefined>();
  const [polished, setPolished] = useState<Polished | undefined>();
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<string>();
  const [saved, setSaved] = useState<string>();
  const [online, setOnline] = useState(typeof navigator === 'undefined' || navigator.onLine);
  useEffect(() => {
    const on = () => setOnline(navigator.onLine);
    addEventListener('online', on);
    addEventListener('offline', on);
    return () => { removeEventListener('online', on); removeEventListener('offline', on); };
  }, []);

  const score = useMemo(() => (text.trim() && lex ? registerScore(text, lex) : undefined), [text, lex]);
  const d: Direction = dir ?? score?.suggest ?? 'toFormal';
  const result: Converted | undefined = useMemo(() => (text.trim() && lex ? convert(text, d, lex) : undefined), [text, d, lex]);
  useEffect(() => { setPicked(undefined); setPolished(undefined); setSaved(undefined); setError(undefined); }, [text, d]);

  const hasKey = !!settings.value.keys.anthropic;
  const runPolish = async () => {
    if (!result) return;
    setBusy(true);
    setError(undefined);
    try { setPolished(await polish(text, d, result, settings.value)); } catch (e) { setError(e instanceof Error ? e.message : String(e)); }
    setBusy(false);
  };
  const final = polished?.text ?? result?.text ?? '';
  const save = async () => {
    const spoken = d === 'toFormal' ? text : final;
    const formal = d === 'toFormal' ? final : text;
    const r = await savePair(spoken, formal, polished?.en ?? '');
    setSaved(r === 'saved' ? 'Saved as a card: spoken on the front, written on the back.' : 'You already have this one as a card.');
  };
  const pickedPiece = picked !== undefined ? result?.pieces[picked] : undefined;

  return (
    <>
      <section class="card stack">
        <div>
          <h2 style={{ margin: 0 }}>Switch register</h2>
          <p class="muted" style={{ marginBlock: '4px 0' }}>Spoken Tehrani and written Persian are two registers of one language. Paste either one; every change is explained.</p>
        </div>
        <textarea dir="rtl" lang="fa" class="fa" style={{ minBlockSize: 120 }} placeholder="یه جمله بنویس…" value={text}
          onInput={(e) => { setText(e.currentTarget.value); localStorage.setItem(DRAFT, e.currentTarget.value); }} />
        <div class="seg" role="tablist" aria-label="Direction">
          {DIRS.map((x) => <button role="tab" aria-selected={d === x.id} onClick={() => setDir(x.id)}>{x.label}</button>)}
        </div>
        {score && !dir && (score.spoken || score.formal) ? (
          <div class="small faint">This looks {score.suggest === 'toFormal' ? 'spoken' : 'written'}, so it goes {score.suggest === 'toFormal' ? 'to written' : 'to spoken'}.</div>
        ) : null}
        {!text.trim() && <button class="btn ghost sm" style={{ justifySelf: 'start' }} onClick={() => setText(SAMPLE)}>Try a sample</button>}
      </section>

      {result && checkInput(text) === undefined && (
        <section class="card stack">
          <div class="row" style={{ justifyContent: 'space-between' }}>
            <span class="overline">{d === 'toFormal' ? 'Written' : 'Spoken'}</span>
            <span class="small faint">{result.changes.length ? `${result.changes.length} change${result.changes.length === 1 ? '' : 's'}, tap one` : 'No rule changes'}</span>
          </div>
          <Marked pieces={result.pieces} picked={picked} onPick={(i) => setPicked(picked === i ? undefined : i)} big />
          {pickedPiece?.rules && pickedPiece.rules.map((r) => <RuleCard id={r} from={pickedPiece.from} to={pickedPiece.text} />)}

          {polished ? (
            <div class="stack" style={{ gap: 8 }}>
              <hr />
              <span class="overline">Polished by Claude</span>
              <FaText as="p" class="reg-text big">{polished.text}</FaText>
              {polished.en && <div class="muted">{polished.en}</div>}
              {polished.changes.length ? polished.changes.map((c) => (
                <div class="rule-card" style={{ '--c': 'var(--accent)' } as Record<string, string>}>
                  <div class="row" style={{ gap: 8 }}><FaText class="muted">{c.from}</FaText><span class="faint">→</span><FaText>{c.to}</FaText></div>
                  <div class="small muted">{c.why}</div>
                </div>
              )) : <div class="small muted">Claude kept the rules' version as it was.</div>}
            </div>
          ) : (
            <>
              {error && <div class="error-box">{error}</div>}
              <button class="btn" disabled={busy || !hasKey || !online} onClick={runPolish}>
                {busy ? 'Polishing…' : `Polish with Claude · about $${estimateUsd('correct', 4000 + text.length * 2, 400).toFixed(2)}`}
              </button>
              {(!hasKey || !online) && (
                <div class="small muted">
                  {!online ? "You're offline: the rules above still work. Polishing needs a connection." : <>Polishing fixes word order and idioms the rules can't. It needs your Anthropic key: <a href="#/settings">add it in Settings</a>.</>}
                </div>
              )}
            </>
          )}
          <button class="btn ghost" onClick={save}>Save as a card</button>
          {saved && <div class="small" style={{ color: 'var(--success)' }}>{saved}</div>}
        </section>
      )}
    </>
  );
}

// ---------- practice ----------

function Practice() {
  const lex = useLex();
  const [dir, setDir] = useState<Direction>('toFormal');
  const [set, setSet] = useState<RegisterPair[]>(() => practiceSet());
  const [at, setAt] = useState(0);
  const [answer, setAnswer] = useState('');
  const [check, setCheck] = useState<Check>();
  const [done, setDone] = useState<{ pair: RegisterPair; dir: Direction; answer: string; check: Check }[]>([]);
  const [series, setSeries] = useState<number[]>([]);
  useEffect(() => { metricSeries('register.practice').then((r) => setSeries(r.map((x) => x.value))); }, [done.length === set.length]);

  const pair = set[at];
  const finished = at >= set.length;
  useEffect(() => {
    if (finished && done.length) savePracticeRound(done).then(() => metricSeries('register.practice').then((r) => setSeries(r.map((x) => x.value))));
  }, [finished]);

  if (finished || !pair) {
    const right = done.filter((x) => x.check.correct).length;
    return (
      <>
        <section class="card stack">
          <h2 style={{ margin: 0 }}>{right} of {done.length} right</h2>
          <p class="muted" style={{ margin: 0 }}>
            {right === done.length ? 'Every flip matched. Try the other direction next.' : 'Missed rules are in your error log, so the dashboard can bring them back.'}
          </p>
          <button class="btn" onClick={() => { setSet(practiceSet()); setAt(0); setDone([]); setAnswer(''); setCheck(undefined); }}>Five more</button>
        </section>
        <MetricTile label="Flips right" value={series.at(-1)} unit="%" before={series.at(-2)} lowerIsBetter={false} series={series.slice(-20)} />
      </>
    );
  }

  const source = dir === 'toFormal' ? pair.spoken : pair.formal;
  const submit = () => setCheck(checkFlip(pair, dir, answer, lex));
  const next = () => {
    setDone([...done, { pair, dir, answer, check: check! }]);
    setAt(at + 1);
    setAnswer('');
    setCheck(undefined);
  };

  return (
    <>
      <div class="seg" role="tablist" aria-label="Direction">
        {DIRS.map((x) => <button role="tab" aria-selected={dir === x.id} disabled={!!done.length || !!check} onClick={() => setDir(x.id)}>{x.label}</button>)}
      </div>
      <div class="row small muted" style={{ justifyContent: 'space-between' }}>
        <span>{at + 1} of {set.length}</span>
        <span>{done.filter((x) => x.check.correct).length} right</span>
      </div>
      <section class="card stack">
        <span class="overline">Say it {dir === 'toFormal' ? 'in writing' : 'like a Tehrani'}</span>
        <FaText as="p" class="big-fa flat">{source}</FaText>
        <div class="muted">{pair.en}</div>
        <textarea dir="rtl" lang="fa" class="fa" style={{ minBlockSize: 96 }} placeholder={dir === 'toFormal' ? 'به فارسی نوشتاری…' : 'به زبون محاوره…'}
          value={answer} disabled={!!check} onInput={(e) => setAnswer(e.currentTarget.value)} />
        {!check ? (
          <button class="btn" disabled={!answer.trim()} onClick={submit}>Check</button>
        ) : (
          <>
            <div style={{ fontWeight: 650, color: check.correct ? 'var(--success)' : 'var(--danger)' }}>{check.correct ? 'Right' : 'Not quite'}</div>
            {!check.correct && <WordAlign ops={wordDiff(answer, check.target)} />}
            <FaText as="p" class="reg-text">{check.target}</FaText>
            {check.missed.map((m) => <RuleCard id={m.rule} from={m.from} to={m.to} />)}
            <button class="btn" onClick={next}>{at + 1 < set.length ? 'Next' : 'Finish'}</button>
          </>
        )}
      </section>
    </>
  );
}
