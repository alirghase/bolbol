/**
 * Read Persian aloud with the device's own voice (Web Speech). Azure neural TTS comes with the
 * speech keys; until then this is the free fallback. Returns false when no Persian voice exists.
 */
export function hear(text, rate = 1) {
    if (typeof speechSynthesis === 'undefined')
        return false;
    const v = speechSynthesis.getVoices().find((x) => x.lang.toLowerCase().startsWith('fa'));
    if (!v)
        return false;
    speechSynthesis.cancel();
    const u = new SpeechSynthesisUtterance(text);
    u.voice = v;
    u.lang = v.lang;
    u.rate = rate;
    speechSynthesis.speak(u);
    return true;
}
export function canHear() {
    return typeof speechSynthesis !== 'undefined' && speechSynthesis.getVoices().some((x) => x.lang.toLowerCase().startsWith('fa'));
}
