/** A failure the UI can explain in one line. */
export class TranscribeError extends Error {
    provider;
    kind;
    constructor(provider, kind, message) {
        super(message);
        this.provider = provider;
        this.kind = kind;
    }
}
