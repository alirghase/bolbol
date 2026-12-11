/** Audio length in seconds, read from the file's metadata in the browser. */
export function audioDuration(blob) {
    return new Promise((resolve) => {
        const url = URL.createObjectURL(blob);
        const a = new Audio();
        const done = (v) => {
            URL.revokeObjectURL(url);
            resolve(v);
        };
        a.preload = 'metadata';
        a.onloadedmetadata = () => {
            if (Number.isFinite(a.duration))
                done(a.duration);
            else {
                // webm from MediaRecorder reports Infinity until seeked
                a.currentTime = 1e9;
                a.ontimeupdate = () => done(Number.isFinite(a.duration) ? a.duration : undefined);
            }
        };
        a.onerror = () => done(undefined);
        a.src = url;
        setTimeout(() => done(undefined), 5000);
    });
}
