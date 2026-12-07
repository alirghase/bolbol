import { useEffect, useRef, useState } from 'preact/hooks';
import type { CardRow, ToolSlug } from '../core/db';
import { dueCards, gradeCard } from '../core/srs/review';
import type { Grade } from '../core/srs/fsrs';
import { clipBlob } from '../core/speech/audio-store';
import { FaText } from './FaText';
import { Icon } from './Icon';
import { useSegmentPlayer } from './player';
import { settings } from './state';

const GRADES: { g: Grade; label: string }[] = [
  { g: 1, label: 'Again' }, { g: 2, label: 'Hard' }, { g: 3, label: 'Good' }, { g: 4, label: 'Easy' },
];

/**
 * Review of listening cards: hear the segment first (exactly its time range of the stored
 * audio, Clip Miner acceptance 5), say what it was, then see it and grade.
 */
export function ListenReview({ tool, back }: { tool: ToolSlug; back: string }) {
  const [queue, setQueue] = useState<CardRow[] | null>(null);
  const [shown, setShown] = useState(false);
  const [done, setDone] = useState(0);
  const [blob, setBlob] = useState<Blob | undefined>();
  const [busy, setBusy] = useState(false);
  const t0 = useRef(Date.now());
  const player = useSegmentPlayer(blob);
  useEffect(() => { dueCards(tool).then(setQueue); }, [tool]);
  const c = queue?.[0];
  useEffect(() => {
    setShown(false);
    t0.current = Date.now();
    setBlob(undefined);
    if (c?.clip) clipBlob(c.clip).then(setBlob);
  }, [c?.id]);
  useEffect(() => { if (player.ready && c?.clip) player.play(c.clip.start ?? 0, c.clip.end); }, [player.ready]);

  if (!queue) return <p class="muted">Loading…</p>;
  if (!c) {
    return (
      <section class="card stack">
        <h2 style={{ margin: 0 }}>{done ? `${done} reviewed` : 'Nothing due'}</h2>
        <a class="btn" href={back}>Back</a>
      </section>
    );
  }
  const grade = async (g: Grade) => {
    setBusy(true);
    await gradeCard(c, g, Date.now() - t0.current, tool);
    setDone(done + 1);
    setQueue(queue.slice(1));
    setBusy(false);
  };
  const play = () => c.clip && player.play(c.clip.start ?? 0, c.clip.end);

  return (
    <>
      <div class="row small muted" style={{ justifyContent: 'space-between' }}><span>{queue.length} to go</span><span>{done} done</span></div>
      <section class="card stack">
        {c.clip ? (
          <button class="btn ghost" onClick={play} disabled={!player.ready}><Icon name="play" size={20} /> {blob ? 'Play again' : 'Audio missing on this device'}</button>
        ) : <div class="small muted">No audio for this card.</div>}
        {!shown ? (
          <>
            <p class="muted" style={{ margin: 0 }}>Say what you heard, out loud, then check.</p>
            <button class="btn" onClick={() => setShown(true)}>Show</button>
          </>
        ) : (
          <>
            <FaText as="p" class="listen-fa">{c.fa}</FaText>
            <div class="muted">{c.en}</div>
            {c.note && <div class="small">{c.note}</div>}
            {settings.value.showFinglish && c.tr && <div class="small muted"><i>{c.tr}</i></div>}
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
