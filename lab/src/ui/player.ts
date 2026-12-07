import { useEffect, useRef, useState } from 'preact/hooks';

/**
 * A segment player over one <audio> element (ui.md, AudioPlayer segment mode): play a time
 * range, loop it, change speed with pitch kept. Seeks rather than cutting files, so a card or
 * a drill segment plays exactly its range of the stored audio.
 */
export interface SegmentPlayer {
  ready: boolean;
  playing: boolean;
  rate: number;
  duration: number;
  setRate(r: number): void;
  play(start?: number, end?: number, loop?: boolean): void;
  stop(): void;
  el(): HTMLAudioElement | undefined;
}

export function useSegmentPlayer(blob: Blob | undefined): SegmentPlayer {
  const audio = useRef<HTMLAudioElement | undefined>(undefined);
  const timer = useRef<number | undefined>(undefined);
  const [ready, setReady] = useState(false);
  const [playing, setPlaying] = useState(false);
  const [rate, setRateState] = useState(1);
  const [duration, setDuration] = useState(0);
  const rateRef = useRef(1);

  const clear = () => {
    if (timer.current) clearInterval(timer.current);
    timer.current = undefined;
  };

  useEffect(() => {
    if (!blob) return;
    const url = URL.createObjectURL(blob);
    const a = new Audio();
    a.preload = 'metadata';
    a.src = url;
    a.preservesPitch = true;
    a.onloadedmetadata = () => { setReady(true); if (Number.isFinite(a.duration)) setDuration(a.duration); };
    a.oncanplay = () => setReady(true);
    a.onplay = () => setPlaying(true);
    a.onpause = () => setPlaying(false);
    a.onended = () => setPlaying(false);
    audio.current = a;
    return () => {
      clear();
      a.pause();
      a.removeAttribute('src');
      a.load();
      URL.revokeObjectURL(url);
      audio.current = undefined;
      setReady(false);
    };
  }, [blob]);

  return {
    ready, playing, rate, duration,
    setRate(r) {
      rateRef.current = r;
      setRateState(r);
      if (audio.current) audio.current.playbackRate = r;
    },
    play(start = 0, end, loop = false) {
      const a = audio.current;
      if (!a) return;
      clear();
      a.currentTime = start;
      a.playbackRate = rateRef.current;
      void a.play().catch(() => setPlaying(false));
      if (end === undefined) return;
      timer.current = window.setInterval(() => {
        if (a.currentTime < end) return;
        if (loop) a.currentTime = start;
        else { a.pause(); clear(); }
      }, 30);
    },
    stop() {
      clear();
      audio.current?.pause();
    },
    el: () => audio.current,
  };
}
