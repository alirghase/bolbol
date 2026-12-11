import { useEffect, useRef, useState } from 'preact/hooks';
import { recordMetric } from '../core/db';
import { startRecording, type Recording } from '../core/speech';
import { Icon } from './Icon';

/**
 * Shadowing for one segment (docs/tools/12-shadow-coach.md, the offline core of it): play the line,
 * say it straight after with the same rhythm, then hear the original and yourself back to back.
 * Nothing leaves the device and nothing is stored; it only counts a rep (`listen.shadowReps`).
 */
export function Shadow({ play, tool }: { play: () => void; tool: 'listening' | 'clip-miner' }) {
  const rec = useRef<Recording | null>(null);
  const [recording, setRecording] = useState(false);
  const [mine, setMine] = useState<string | undefined>();
  const [reps, setReps] = useState(0);
  const [err, setErr] = useState('');
  useEffect(() => () => { rec.current?.cancel(); if (mine) URL.revokeObjectURL(mine); }, [mine]);

  const start = async () => {
    setErr('');
    try {
      rec.current = await startRecording();
      setRecording(true);
      play(); // say it over / straight after the original
    } catch {
      setErr('The microphone is not available. Allow it in your browser to shadow.');
    }
  };
  const stop = async () => {
    const r = rec.current;
    rec.current = null;
    setRecording(false);
    if (!r) return;
    const blob = await r.stop();
    setMine(URL.createObjectURL(blob));
    setReps(reps + 1);
    void recordMetric('listen.shadowReps', 1, { tool });
  };
  const hearMine = () => { if (mine) void new Audio(mine).play(); };

  return (
    <div class="stack" style={{ gap: 8 }}>
      <div class="small muted">Shadow it: press record, say it with the voice, same rhythm. Then compare. Three reps is a good line.</div>
      <div class="row" style={{ gap: 8 }}>
        {recording
          ? <button class="btn danger sm grow" onClick={stop}>■ Stop</button>
          : <button class="btn ghost sm grow" onClick={start}><Icon name="speak" size={18} /> {reps ? `Again (${reps})` : 'Shadow it'}</button>}
        {mine && !recording && <>
          <button class="btn ghost sm" onClick={play}>Original</button>
          <button class="btn ghost sm" onClick={hearMine}>Yours</button>
        </>}
      </div>
      {err && <div class="small" style={{ color: 'var(--danger)' }}>{err}</div>}
    </div>
  );
}
