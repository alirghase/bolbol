/** Minimal in-app recorder (MediaRecorder). OPFS chunking comes with Debrief (speech.md). */
export function pickMime() {
    const options = ['audio/webm;codecs=opus', 'audio/mp4', 'audio/webm'];
    return options.find((m) => typeof MediaRecorder !== 'undefined' && MediaRecorder.isTypeSupported(m)) ?? '';
}
export async function startRecording() {
    const stream = await navigator.mediaDevices.getUserMedia({ audio: { channelCount: 1, echoCancellation: true, noiseSuppression: true } });
    const mime = pickMime();
    const rec = new MediaRecorder(stream, mime ? { mimeType: mime, audioBitsPerSecond: 32000 } : undefined);
    const chunks = [];
    rec.ondataavailable = (e) => e.data.size && chunks.push(e.data);
    rec.start(10_000);
    const ctx = new AudioContext();
    const analyser = ctx.createAnalyser();
    analyser.fftSize = 512;
    ctx.createMediaStreamSource(stream).connect(analyser);
    const buf = new Uint8Array(analyser.fftSize);
    let wake;
    navigator.wakeLock?.request('screen').then((w) => (wake = w)).catch(() => undefined);
    const cleanup = () => {
        stream.getTracks().forEach((t) => t.stop());
        void ctx.close();
        void wake?.release();
    };
    return {
        level() {
            analyser.getByteTimeDomainData(buf);
            let peak = 0;
            for (const v of buf)
                peak = Math.max(peak, Math.abs(v - 128));
            return peak / 128;
        },
        stop() {
            return new Promise((resolve) => {
                rec.onstop = () => {
                    cleanup();
                    resolve(new Blob(chunks, { type: rec.mimeType || mime || 'audio/webm' }));
                };
                rec.stop();
            });
        },
        cancel() {
            rec.onstop = cleanup;
            rec.stop();
        },
    };
}
