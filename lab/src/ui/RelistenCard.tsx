import { useEffect, useState } from 'preact/hooks';
import type { ContentRow } from '../core/db';
import { dueRelistens } from '../core/listen/relisten';
import { Icon } from './Icon';

/** Today: yesterday's clips to hear once more at full speed, no text (Clip Miner, User flow 5). */
export function RelistenCard() {
  const [due, setDue] = useState<ContentRow[]>([]);
  useEffect(() => { dueRelistens().then(setDue).catch(() => setDue([])); }, []);
  if (!due.length) return null;
  return (
    <section class="card list" aria-label="Re-listen">
      {due.slice(0, 3).map((c) => {
        const tool = c.kind === 'dialogue' ? 'listening' : 'clip-miner';
        return (
          <a class="tool ready" href={`#/tool/${tool}/${c.id}/relisten`} style={{ textDecoration: 'none', color: 'inherit' }}>
            <div class="icon"><Icon name="listening" /></div>
            <div class="grow">
              <div class="name">Re-listen: <bdi dir="auto">{c.title}</bdi></div>
              <div class="small muted">Full speed, no text. How clear is it now?</div>
            </div>
            <span class="go"><Icon name="chevron" size={20} /></span>
          </a>
        );
      })}
    </section>
  );
}
