"""Bolbol bridge: free, private speech-to-text on your own computer.

Run:  cd lab/bridge && uv run uvicorn bridge.main:app --port 8765
It prints a pairing code; paste it into Bolbol → Settings → Bridge pairing code.
Audio never leaves this computer. Listens on 127.0.0.1 only.
"""

import os
import secrets
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse
from starlette.background import BackgroundTask
from fastapi.middleware.cors import CORSMiddleware

MODEL = os.environ.get("BOLBOL_MODEL", "large-v3")
CACHE = Path(os.environ.get("BOLBOL_CACHE", Path.home() / ".cache" / "bolbol"))
CACHE.mkdir(parents=True, exist_ok=True)
TOKEN_FILE = CACHE / "pairing-code"
TOKEN = TOKEN_FILE.read_text().strip() if TOKEN_FILE.exists() else secrets.token_urlsafe(12)
TOKEN_FILE.write_text(TOKEN)
print(f"\n  Bolbol bridge pairing code: {TOKEN}\n  Model: {MODEL} (first run downloads it to {CACHE})\n")

app = FastAPI(title="Bolbol bridge")
app.add_middleware(
    CORSMiddleware,
    allow_origins=["https://alirghase.github.io", "http://localhost:5173", "http://localhost:4173"],
    allow_methods=["GET", "POST"],
    allow_headers=["Authorization"],
)



@app.middleware("http")
async def private_network(request, call_next):
    # Chrome's Private Network Access asks before a public site calls localhost.
    response = await call_next(request)
    if request.headers.get("access-control-request-private-network"):
        response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response


_model = None


def model():
    global _model
    if _model is None:
        from faster_whisper import WhisperModel

        _model = WhisperModel(MODEL, device="auto", compute_type="int8", download_root=str(CACHE / "models"))
    return _model


def paired(authorization: str = Header(default="")):
    if not secrets.compare_digest(authorization.removeprefix("Bearer ").strip(), TOKEN):
        raise HTTPException(401, "Wrong pairing code")


@app.get("/health")
def health():
    return {"model": MODEL, "version": "0.1.0"}


@app.post("/transcribe", dependencies=[Depends(paired)])
async def transcribe(audio: UploadFile = File(...), hint: str = Form(default="")):
    suffix = Path(audio.filename or "audio.webm").suffix or ".webm"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as f:
        f.write(await audio.read())
        path = f.name
    try:
        t0 = time.time()
        segments, info = model().transcribe(
            path, language="fa", word_timestamps=True, vad_filter=True, initial_prompt=hint or None
        )
        out = []
        for s in segments:
            out.append({
                "start": s.start,
                "end": s.end,
                "text": s.text.strip(),
                "words": [{"w": w.word.strip(), "start": w.start, "end": w.end, "p": w.probability} for w in (s.words or [])],
            })
        return {
            "provider": "bridge",
            "model": f"faster-whisper {MODEL}",
            "text": " ".join(s["text"] for s in out),
            "segments": out,
            "durationSec": info.duration,
            "elapsedSec": time.time() - t0,
        }
    finally:
        os.unlink(path)


MAX_FETCH = 500 * 1024 * 1024


@app.get("/fetch", dependencies=[Depends(paired)])
def fetch(url: str):
    """Download an audio file for Clip Miner when the browser can't (CORS). Saved nowhere: streamed back and deleted."""
    if urllib.parse.urlparse(url).scheme not in ("http", "https"):
        raise HTTPException(400, "Only http and https links")
    req = urllib.request.Request(url, headers={"User-Agent": "Mozilla/5.0 (Bolbol bridge)"})
    f = tempfile.NamedTemporaryFile(delete=False)
    try:
        with urllib.request.urlopen(req, timeout=60) as r, f:
            kind = r.headers.get("Content-Type", "audio/mpeg").split(";")[0]
            size = 0
            while chunk := r.read(1 << 20):
                size += len(chunk)
                if size > MAX_FETCH:
                    raise HTTPException(413, "File over 500 MB")
                f.write(chunk)
    except Exception as e:  # network, 404, timeout, too big
        os.unlink(f.name)
        if isinstance(e, HTTPException):
            raise
        raise HTTPException(502, f"Couldn't download: {e}") from e
    path = f.name
    return FileResponse(path, media_type=kind, background=BackgroundTask(os.unlink, path))
