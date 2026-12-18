import type { Settings } from '../../core/db';
import { deviceVoices, speakAzure, speakBridge, speakDevice, VOICES, type Voice } from '../../core/speech/tts';
import { bridgeCanSpeak } from '../../core/speech/bridge';

export type VoiceKind = 'azure' | 'bridge' | 'device' | 'none';

/**
 * Which voice Sara can use on this device: Azure's Dilara if set up, else the same voice free through
 * the bridge on the Mac, else a Persian device voice, else text only.
 */
export function voiceKind(s: Settings): VoiceKind {
  if (s.keys.azureSpeech?.key) return 'azure';
  if (bridgeCanSpeak(s)) return 'bridge';
  return deviceVoices().length ? 'device' : 'none';
}

export function saraVoice(s: Settings): Voice {
  return s.ttsVoice === 'fa-IR-FaridNeural' ? VOICES.male : VOICES.female;
}

/**
 * Plays Sara's reply sentence by sentence while it is still streaming. Each Azure render starts as
 * soon as its sentence is complete, so the next one is usually ready before the current one ends
 * (acceptance criterion 2: no gaps over 400 ms). One <audio> element is reused, and unlocked on
 * the first tap, so iPhone Safari lets it play later without a tap.
 */
export class SpeechQueue {
  private chain: Promise<void> = Promise.resolve();
  private stopped = false;
  private ctrl = new AbortController();
  firstAudioAt?: number;
  onError?: (message: string) => void;

  constructor(private el: HTMLAudioElement, private settings: Settings, private kind: VoiceKind, private rate = 1) {}

  add(sentence: string): void {
    if (this.kind === 'none' || !sentence.trim()) return;
    if (this.kind === 'device') {
      this.chain = this.chain.then(() => {
        if (this.stopped) return;
        this.firstAudioAt ??= performance.now();
        return speakDevice(sentence, { rate: this.rate });
      });
      return;
    }
    const render = this.kind === 'bridge'
      ? speakBridge(sentence, saraVoice(this.settings), { url: this.settings.bridgeUrl, token: this.settings.bridgeToken }, { signal: this.ctrl.signal })
      : speakAzure(sentence, saraVoice(this.settings), this.settings.keys.azureSpeech, { tool: 'sara', signal: this.ctrl.signal });
    render.catch(() => undefined); // handled in the chain
    this.chain = this.chain.then(async () => {
      if (this.stopped) return;
      let blob: Blob;
      try {
        blob = (await render).blob;
      } catch (e) {
        if (!this.stopped) this.onError?.(e instanceof Error ? e.message : String(e));
        return;
      }
      if (this.stopped) return;
      await playBlob(this.el, blob, this.rate, () => { this.firstAudioAt ??= performance.now(); });
    });
  }

  /** Resolves when everything queued so far has played. */
  done(): Promise<void> {
    return this.chain;
  }

  stop(): void {
    this.stopped = true;
    this.ctrl.abort();
    this.el.pause();
    if (typeof speechSynthesis !== 'undefined') speechSynthesis.cancel();
  }
}

function playBlob(el: HTMLAudioElement, blob: Blob, rate: number, onStart: () => void): Promise<void> {
  return new Promise((resolve) => {
    const url = URL.createObjectURL(blob);
    const end = () => {
      el.onended = null;
      el.onerror = null;
      el.onpause = null;
      URL.revokeObjectURL(url);
      resolve();
    };
    el.onended = end;
    el.onerror = end;
    el.src = url;
    el.playbackRate = rate;
    (el as HTMLAudioElement & { preservesPitch?: boolean }).preservesPitch = true;
    el.play().then(() => { onStart(); el.onpause = () => { if (!el.ended) end(); }; }, end);
  });
}

/** A silent play inside a tap, so later plays without a tap are allowed on iOS. */
export function unlockAudio(el: HTMLAudioElement): void {
  el.muted = true;
  el.src = 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQxAADB8AhSmxhIIEVCSiJrDCQBTcu3UrAIwUdkRgQbFAZC1CQEwTJ9mjRvBA4UOLD8nKVOWfh+UlK3z/177OXrfOdKl7pyn3Xf//WreyTRUoAWgBgkOAGbZHBgG1OF6zM82DWbZaUmMBptgQhGjsyYqc9ae9XFz280948NMBWInljyzsNRFLPWdnZGWrddDsjK1unuSrVN9jJsK8KuQtQCtMBjCEtImISdNKJOopIpBFpNSMbIHCSRpRR5iakjTiyzLhchUUBwCgyKiweBv/7UsQbg8isVNoMPMjAAAA0gAAABEVFGmgqK////9bP/6XCykxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq';
  el.play().then(() => { el.pause(); el.muted = false; }, () => { el.muted = false; });
}
