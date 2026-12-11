import { normalise } from '../fa/normalise';
function ctor() {
    const w = globalThis;
    return w.SpeechRecognition ?? w.webkitSpeechRecognition;
}
export function canRecognise() {
    return !!ctor();
}
export class RecogniseError extends Error {
    kind;
    constructor(kind, message) {
        super(message);
        this.kind = kind;
    }
}
/** Listen for one turn. `onInterim` gets the words heard so far, for a live caption. */
export function listen(onInterim) {
    const C = ctor();
    if (!C) {
        return { stop() { }, cancel() { }, done: Promise.reject(new RecogniseError('unsupported', "This browser can't recognise speech. Type instead, or add a speech key in Settings.")) };
    }
    const rec = new C();
    rec.lang = 'fa-IR';
    rec.continuous = true; // we stop it ourselves after a pause, so short hesitations don't cut you off
    rec.interimResults = true;
    rec.maxAlternatives = 1;
    let finals = '';
    let interim = '';
    let cancelled = false;
    const done = new Promise((resolve, reject) => {
        rec.onresult = (e) => {
            interim = '';
            for (let i = e.resultIndex; i < e.results.length; i++) {
                const r = e.results[i];
                if (r.isFinal)
                    finals += `${r[0].transcript} `;
                else
                    interim += r[0].transcript;
            }
            onInterim?.(normalise(`${finals}${interim}`.trim()));
        };
        rec.onerror = (e) => {
            if (cancelled || e.error === 'aborted')
                return;
            if (e.error === 'no-speech')
                return; // onend follows with an empty result
            const kind = e.error === 'not-allowed' || e.error === 'service-not-allowed' ? 'denied' : e.error === 'network' ? 'network' : e.error === 'language-not-supported' ? 'unsupported' : 'other';
            const msg = kind === 'denied' ? 'Microphone access was blocked. Allow it in the browser, or type instead.'
                : kind === 'network' ? "Couldn't reach the browser's speech service. Check your connection, or type instead."
                    : kind === 'unsupported' ? "This browser doesn't recognise Persian. Type instead, or add an OpenAI or Azure key in Settings."
                        : `Speech recognition stopped (${e.error}). Try again or type.`;
            reject(new RecogniseError(kind, msg));
        };
        rec.onend = () => resolve(cancelled ? '' : normalise(`${finals}${interim}`.trim()));
    });
    rec.start();
    return {
        stop: () => rec.stop(),
        cancel: () => { cancelled = true; rec.abort(); },
        done,
    };
}
