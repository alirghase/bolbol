import { pickUrl, SUBS_LABEL, WATCH, WATCH_ROUTINE } from '../core/plan/watch';
import { FaText } from './FaText';
import { Icon } from './Icon';

/** Series to watch on YouTube, easiest first, with the weekly routine. Links open the originals only. */
export function WatchList() {
  return (
    <section class="card stack">
      <div>
        <h2 style={{ margin: 0 }}>Series to watch</h2>
        <p class="muted" style={{ marginBlock: '4px 0' }}>
          Free on YouTube from the makers' or distributors' own channels. Easiest first: move down when you follow most of an episode.
        </p>
      </div>
      <details>
        <summary class="small"><b>Your week</b></summary>
        <ol class="small" style={{ marginBlock: '8px 0', paddingInlineStart: 20 }}>
          {WATCH_ROUTINE.map((r) => <li key={r}>{r}</li>)}
        </ol>
      </details>
      <div class="list">
        {WATCH.map((p, i) => (
          <a key={p.start} class="tool ready" href={pickUrl(p)} target="_blank" rel="noopener">
            <div class="icon"><Icon name="majid" /></div>
            <div class="grow">
              <div class="name">{i + 1}. {p.title}</div>
              <FaText as="div" class="small faint">{p.fa}</FaText>
              <div class="small muted">{p.why}</div>
              <div class="small faint">{p.channel} · {p.length} · {p.subs.map((s) => SUBS_LABEL[s]).join(', ')}</div>
            </div>
            <span class="go"><Icon name="external" size={18} /></span>
          </a>
        ))}
      </div>
      <p class="small faint" style={{ margin: 0 }}>
        Turn on Persian subtitles in YouTube: the CC button, or Settings → Subtitles → Persian. Bolbol only links to the originals.
      </p>
    </section>
  );
}
