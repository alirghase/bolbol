import { deviceVoices, speakAzure, speakDevice, VOICES } from '../../core/speech/tts';
/** Which voice Sara can use on this device: Azure's Dilara if set up, else a Persian device voice, else text only. */
export function voiceKind(s) {
    if (s.keys.azureSpeech?.key)
        return 'azure';
    return deviceVoices().length ? 'device' : 'none';
}
export function saraVoice(s) {
    return s.ttsVoice === 'fa-IR-FaridNeural' ? VOICES.male : VOICES.female;
}
/**
 * Plays Sara's reply sentence by sentence while it is still streaming. Each Azure render starts as
 * soon as its sentence is complete, so the next one is usually ready before the current one ends
 * (acceptance criterion 2: no gaps over 400 ms). One <audio> element is reused, and unlocked on
 * the first tap, so iPhone Safari lets it play later without a tap.
 */
export class SpeechQueue {
    el;
    settings;
    kind;
    rate;
    chain = Promise.resolve();
    stopped = false;
    ctrl = new AbortController();
    firstAudioAt;
    onError;
    constructor(el, settings, kind, rate = 1) {
        this.el = el;
        this.settings = settings;
        this.kind = kind;
        this.rate = rate;
    }
    add(sentence) {
        if (this.kind === 'none' || !sentence.trim())
            return;
        if (this.kind === 'device') {
            this.chain = this.chain.then(() => {
                if (this.stopped)
                    return;
                this.firstAudioAt ??= performance.now();
                return speakDevice(sentence, { rate: this.rate });
            });
            return;
        }
        const render = speakAzure(sentence, saraVoice(this.settings), this.settings.keys.azureSpeech, { tool: 'sara', signal: this.ctrl.signal });
        render.catch(() => undefined); // handled in the chain
        this.chain = this.chain.then(async () => {
            if (this.stopped)
                return;
            let blob;
            try {
                blob = (await render).blob;
            }
            catch (e) {
                if (!this.stopped)
                    this.onError?.(e instanceof Error ? e.message : String(e));
                return;
            }
            if (this.stopped)
                return;
            await playBlob(this.el, blob, this.rate, () => { this.firstAudioAt ??= performance.now(); });
        });
    }
    /** Resolves when everything queued so far has played. */
    done() {
        return this.chain;
    }
    stop() {
        this.stopped = true;
        this.ctrl.abort();
        this.el.pause();
        if (typeof speechSynthesis !== 'undefined')
            speechSynthesis.cancel();
    }
}
function playBlob(el, blob, rate, onStart) {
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
        el.preservesPitch = true;
        el.play().then(() => { onStart(); el.onpause = () => { if (!el.ended)
            end(); }; }, end);
    });
}
/** A silent play inside a tap, so later plays without a tap are allowed on iOS. */
export function unlockAudio(el) {
    el.muted = true;
    el.src = 'data:audio/mp3;base64,SUQzBAAAAAAAI1RTU0UAAAAPAAADTGF2ZjU4Ljc2LjEwMAAAAAAAAAAAAAAA//tQxAADB8AhSmxhIIEVCSiJrDCQBTcu3UrAIwUdkRgQbFAZC1CQEwTJ9mjRvBA4UOLD8nKVOWfh+UlK3z/177OXrfOdKl7pyn3Xf//WreyTRUoAWgBgkOAGbZHBgG1OF6zM82DWbZaUmMBptgQhGjsyYqc9ae9XFz280948NMBWInljyzsNRFLPWdnZGWrddDsjK1unuSrVN9jJsK8KuQtQCtMBjCEtImISdNKJOopIpBFpNSMbIHCSRpRR5iakjTiyzLhchUUBwCgyKiweBv/7UsQbg8isVNoMPMjAAAA0gAAABEVFGmgqK////9bP/6XCykxBTUUzLjEwMKqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqqq';
    el.play().then(() => { el.pause(); el.muted = false; }, () => { el.muted = false; });
}
