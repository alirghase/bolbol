import { useEffect, useMemo, useState } from 'preact/hooks';
import { key } from '../core/fa';
import { MISS_TAGS, check, type MissTag, type Quick, type SegResult } from '../core/listen/drill';
import { FaText } from './FaText';
import { Icon } from './Icon';
import { WordAlign } from './WordAlign';
import { Shadow } from './Shadow';
import type { SegmentPlayer } from './player';
import { settings } from './state';

export interface DrillSegment { start: number; end: number; fa: string; en?: string; speaker?: string }
export interface Gloss { gloss: string; tr?: string }

/**
 * The listening drill shared by Clip Miner and Graded Listening (docs/tools/07-clip-miner.md,
 * User flow 3): play a segment, type what you hear (or just say how it went), reveal the word
 * diff, tag each miss in one tap, tap words for glosses, star a segment to make a card.
 */
export function SegmentDrill(props: {
  segments: DrillSegment[];
  player: SegmentPlayer;
  known: Set<string>;
  glosses?: Map<string, Gloss>;
  results: SegResult[];
  onResult: (r: SegResult) => Promise<void>;
  onDone: () => void;
  /** Which tool is drilling, for the shadowing count. */
  tool?: 'listening' | 'clip-miner';
}) {
  const { segments, player, known, glosses, results } = props;
  const at = Math.min(results.length, segments.length - 1);
  const seg = segments[at]!;
  const [typed, setTyped] = useState('');
  const [loop, setLoop] = useState(false);
  const [shown, setShown] = useState<SegResult | undefined>();
  const [align, setAlign] = useState<ReturnType<typeof check>['align'] | undefined>();
  const [word, setWord] = useState<string | undefined>();

  useEffect(() => {
    setTyped(''); setShown(undefined); setAlign(undefined); setWord(undefined);
    if (player.ready) player.play(seg.start, seg.end, loop);
  }, [at, player.ready]);

  const play = () => player.play(seg.start, seg.end, loop);
  const reveal = () => {
    const c = check(seg.fa, typed, known);
    setAlign(c.align);
    setShown({ i: at, mode: 'typed', typed, s: c.s, d: c.d, ins: c.ins, n: c.n, misses: c.misses, starred: false });
  };
  const quick = (q: Quick) =>
    setShown({ i: at, mode: 'quick', quick: q, s: 0, d: 0, ins: 0, n: 0, misses: [], starred: false });
  const tag = (k: string, t: MissTag) => shown && setShown({ ...shown, misses: shown.misses.map((m) => (m.key === k ? { ...m, tag: t } : m)) });
  const [saving, setSaving] = useState(false);
  const next = async () => {
    if (!shown || saving) return;
    player.stop();
    setSaving(true);
    await props.onResult(shown); // saved before the summary reads it
    setSaving(false);
    if (at + 1 >= segments.length) props.onDone();
  };
  const words = useMemo(() => seg.fa.split(/\s+/).filter(Boolean), [seg.fa]);
  const g = word ? glosses?.get(key(word)) : undefined;

  return (
    <>
      <div class="row small muted" style={{ justifyContent: 'space-between' }}>
        <span>Segment {at + 1} of {segments.length}</span>
        <span>{(seg.end - seg.start).toFixed(0)} s</span>
      </div>
      <div style={{ blockSize: 6, borderRadius: 3, background: 'var(--hairline)' }}>
        <div style={{ blockSize: 6, borderRadius: 3, background: 'var(--accent)', inlineSize: `${(100 * results.length) / segments.length}%` }} />
      </div>

      <section class="card stack">
        <div class="row" style={{ gap: 8, flexWrap: 'nowrap' }}>
          <button class="btn ghost grow" onClick={play} disabled={!player.ready} aria-label="Play this segment">
            <Icon name="play" size={20} /> {player.playing ? 'Playing…' : 'Play'}
          </button>
          <button class="btn ghost sm" aria-pressed={loop} onClick={() => { setLoop(!loop); player.play(seg.start, seg.end, !loop); }}
            style={loop ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : undefined}>Loop</button>
        </div>
        <div class="seg" role="tablist" aria-label="Speed">
          {[0.75, 1].map((r) => (
            <button role="tab" aria-selected={player.rate === r} onClick={() => player.setRate(r)}>{r === 1 ? 'Full speed' : '0.75×'}</button>
          ))}
        </div>

        {!shown ? (
          <>
            <textarea dir="rtl" lang="fa" class="fa" style={{ minBlockSize: 90 }} placeholder="هرچی شنیدی بنویس…" value={typed}
              onInput={(e) => setTyped(e.currentTarget.value)} />
            <button class="btn" onClick={reveal} disabled={!typed.trim()}>Check</button>
            <div class="small muted">Or, without typing:</div>
            <div class="row" style={{ gap: 8 }}>
              <button class="btn ghost sm grow" onClick={() => quick('got')}>Got it</button>
              <button class="btn ghost sm grow" onClick={() => quick('partly')}>Partly</button>
              <button class="btn ghost sm grow" onClick={() => quick('lost')}>Lost</button>
            </div>
          </>
        ) : (
          <>
            {align && shown.n > 0 && (
              <div class="stack" style={{ gap: 4 }}>
                <div class="small muted">What you typed, against what was said ({shown.n - shown.s - shown.d} of {shown.n} words heard)</div>
                <WordAlign ops={align} />
              </div>
            )}
            <div class="stack" style={{ gap: 4 }}>
              <div class="small muted">What was said. Tap a word for its meaning.</div>
              <FaText as="p" class="listen-fa">
                {words.map((w, j) => (
                  <>{j ? ' ' : ''}<button class="word" aria-pressed={word === w} onClick={() => setWord(word === w ? undefined : w)}>{w}</button></>
                ))}
              </FaText>
              {word && (
                <div class="banner" style={{ background: 'var(--accent-soft)', color: 'var(--ink)' }}>
                  <FaText>{word}</FaText>{' '}
                  {g ? <>= {g.gloss}{settings.value.showFinglish && g.tr ? <i class="muted"> ({g.tr})</i> : null}</> : <span class="muted">no gloss: you probably know this one</span>}
                </div>
              )}
              {seg.en && <div class="muted">{seg.en}</div>}
            </div>

            {shown.misses.length > 0 && (
              <div class="stack" style={{ gap: 10 }}>
                <div class="small muted">Why did you miss each word? One tap each.</div>
                {shown.misses.map((m) => (
                  <div class="stack" style={{ gap: 6 }}>
                    <FaText as="div" style={{ fontWeight: 700 }}>{m.form}</FaText>
                    <div class="seg" role="radiogroup" aria-label={`Why you missed ${m.form}`}>
                      {MISS_TAGS.map((t) => (
                        <button role="radio" aria-selected={m.tag === t.id} title={t.hint} onClick={() => tag(m.key, t.id)}>{t.label}</button>
                      ))}
                    </div>
                  </div>
                ))}
              </div>
            )}

            <Shadow key={at} play={() => player.play(seg.start, seg.end, false)} tool={props.tool ?? 'listening'} />

            <button class="btn ghost" aria-pressed={shown.starred} onClick={() => setShown({ ...shown, starred: !shown.starred })}
              style={shown.starred ? { background: 'var(--accent-soft)', color: 'var(--accent)' } : undefined}>
              {shown.starred ? 'Will become a card' : 'Make this a card'}
            </button>
            <button class="btn" onClick={next} disabled={saving}>{at + 1 >= segments.length ? 'Finish' : 'Next segment'}</button>
          </>
        )}
      </section>
    </>
  );
}
