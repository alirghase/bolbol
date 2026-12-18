"""Bolbol bridge: free, private Persian speech-to-text on your own computer.

One step, in Terminal on the Mac:
  curl -fsSL https://raw.githubusercontent.com/alirghase/bolbol/main/lab/bridge/start.sh | sh
or from a checkout:  cd lab/bridge && uv run bolbol-bridge

Bolbol (in the browser or the Mac app) finds it by itself and pairs: GET /pair hands the pairing
code only to Bolbol's own origin, which a browser can't fake. Audio never leaves this computer.
Listens on 127.0.0.1 only and refuses other Host headers (no DNS rebinding).
"""

import inspect
import os
import secrets
import tempfile
import time
import urllib.parse
import urllib.request
from pathlib import Path

from fastapi import Depends, FastAPI, File, Form, Header, HTTPException, UploadFile
from fastapi.responses import FileResponse, JSONResponse
from starlette.background import BackgroundTask
from fastapi.middleware.cors import CORSMiddleware

# A Persian fine-tune of Whisper large-v3-turbo (givia), converted to CTranslate2 int8 for
# faster-whisper: about 0.8 GB on disk and 1.5 GB of memory, so it fits an 8 GB Mac. It reports
# 8.8% WER on FLEURS Persian; plain large-v3 is roughly 17-24%. CC-BY-4.0.
DEFAULT_MODEL = "MohammadBeigi/faster-whisper-large-v3-turbo-persian-int8"
MODEL = os.environ.get("BOLBOL_MODEL", DEFAULT_MODEL)
PORT = int(os.environ.get("BOLBOL_PORT", "8765"))
ORIGINS = ["https://alirghase.github.io", "http://localhost:5173", "http://localhost:4173"]
CACHE = Path(os.environ.get("BOLBOL_CACHE", Path.home() / ".cache" / "bolbol"))
CACHE.mkdir(parents=True, exist_ok=True)
TOKEN_FILE = CACHE / "pairing-code"
TOKEN = TOKEN_FILE.read_text().strip() if TOKEN_FILE.exists() else secrets.token_urlsafe(12)
TOKEN_FILE.write_text(TOKEN)
print(f"\n  Bolbol bridge on http://127.0.0.1:{PORT}\n  Model: {MODEL}\n  Bolbol pairs by itself (pairing code, if ever needed: {TOKEN})\n", flush=True)

app = FastAPI(title="Bolbol bridge")
# Chrome and Brave send "Access-Control-Request-Private-Network" in the preflight when a public
# site (Bolbol on github.io) calls localhost. Newer Starlette answers that preflight itself and
# refuses it with 400 unless allow_private_network is set, so GET /pair (no preflight) worked but
# POST /transcribe (Authorization header, so a preflight) failed as "could not reach". Older
# Starlette lacks the option; the middleware below adds the header for those.
_cors = dict(allow_origins=ORIGINS, allow_methods=["GET", "POST"], allow_headers=["Authorization"])
if "allow_private_network" in inspect.signature(CORSMiddleware.__init__).parameters:
    _cors["allow_private_network"] = True
app.add_middleware(CORSMiddleware, **_cors)



@app.middleware("http")
async def private_network(request, call_next):
    # Only answer to our own address, so a site can't reach us through a rebinding DNS name.
    host = request.headers.get("host", "").split(":")[0]
    if host not in ("127.0.0.1", "localhost"):
        return JSONResponse({"detail": "Unknown host"}, status_code=421)
    # Chrome's Private Network Access asks before a public site calls localhost.
    response = await call_next(request)
    if request.headers.get("access-control-request-private-network"):
        response.headers["Access-Control-Allow-Private-Network"] = "true"
    return response


_model = None
VERSION = "0.3.0"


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
    return {"model": MODEL, "version": VERSION, "ready": _model is not None, "speak": True}


@app.get("/pair")
def pair(origin: str = Header(default="")):
    """Bolbol pairs by itself. Browsers always send Origin and pages can't change it, so only Bolbol gets the code."""
    if origin not in ORIGINS:
        raise HTTPException(403, "Only Bolbol can pair")
    return {"token": TOKEN, "model": MODEL, "version": VERSION, "speak": True}


@app.post("/transcribe", dependencies=[Depends(paired)])
async def transcribe(audio: UploadFile = File(...), hint: str = Form(default="")):
    suffix = Path(audio.filename or "audio.webm").suffix or ".webm"
    with tempfile.NamedTemporaryFile(suffix=suffix, delete=False) as f:
        f.write(await audio.read())
        path = f.name
    try:
        t0 = time.time()
        try:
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
        except Exception as e:
            # An unhandled error becomes a bare 500 without CORS headers, which the browser reports
            # only as "Failed to fetch". As an HTTPException it keeps them, so Bolbol shows the cause.
            print(f"  Transcription failed: {type(e).__name__}: {e}", flush=True)
            raise HTTPException(500, f"The bridge couldn't transcribe this: {type(e).__name__}: {e}") from e
        return {
            "provider": "bridge",
            "model": f"faster-whisper {MODEL.split('/')[-1]}",
            "text": " ".join(s["text"] for s in out),
            "segments": out,
            "durationSec": info.duration,
            "elapsedSec": time.time() - t0,
        }
    finally:
        os.unlink(path)


# Sara's voice, free: Microsoft's Persian neural voices through edge-tts (the read-aloud voices in
# Edge), so Bolbol speaks without an Azure key. Text goes to Microsoft; audio comes back as MP3.
VOICES = {"fa-IR-DilaraNeural", "fa-IR-FaridNeural"}


@app.post("/speak", dependencies=[Depends(paired)])
async def speak(text: str = Form(...), voice: str = Form(default="fa-IR-DilaraNeural"), rate: str = Form(default="+0%")):
    """One sentence of Persian as MP3."""
    import re

    import edge_tts
    from fastapi.responses import Response

    text = text.strip()[:1000]
    if not text:
        raise HTTPException(400, "Nothing to say")
    if voice not in VOICES:
        raise HTTPException(400, f"Unknown voice: {voice}")
    if not re.fullmatch(r"[+-]\d{1,2}%", rate):
        rate = "+0%"
    audio = bytearray()
    try:
        async for chunk in edge_tts.Communicate(text, voice, rate=rate).stream():
            if chunk["type"] == "audio":
                audio += chunk["data"]
    except Exception as e:  # offline, Microsoft refused, a changed protocol
        print(f"  Speaking failed: {type(e).__name__}: {e}", flush=True)
        raise HTTPException(502, f"The bridge couldn't get the voice: {type(e).__name__}: {e}") from e
    if not audio:
        raise HTTPException(502, "The voice service sent no audio")
    return Response(bytes(audio), media_type="audio/mpeg")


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


def run():
    """Entry point for `bolbol-bridge`: load the model up front (first run downloads it), then serve."""
    import threading

    import uvicorn

    def warm():
        print("  Loading the Persian model (the first time downloads about 0.8 GB)...", flush=True)
        # A dropped download resumes where it stopped, so retry a few times before giving up.
        for attempt in range(1, 4):
            try:
                model()
                break
            except Exception as e:  # offline on first run, a dropped connection, disk full...
                if attempt == 3:
                    print(f"  Couldn't load the model yet: {e}\n  Bolbol will use the browser or OpenAI until it loads; it retries on the first recording.\n", flush=True)
                    return
                print(f"  Download interrupted ({e}); trying again ({attempt + 1} of 3)...", flush=True)
                time.sleep(5 * attempt)
        print("  Ready. Leave this window open; Bolbol on this Mac will use it by itself.\n", flush=True)

    threading.Thread(target=warm, daemon=True).start()
    uvicorn.run(app, host="127.0.0.1", port=PORT, log_level="warning")


if __name__ == "__main__":
    run()
