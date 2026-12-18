"""Run:  uv run --with pytest --with httpx pytest   (no model download: transcription isn't called)."""
import os
import tempfile

os.environ["BOLBOL_CACHE"] = tempfile.mkdtemp()

from fastapi.testclient import TestClient  # noqa: E402

from bridge import main  # noqa: E402

c = TestClient(main.app, base_url="http://127.0.0.1:8765")


def test_pair_only_for_bolbol():
    ok = c.get("/pair", headers={"Origin": "https://alirghase.github.io"})
    assert ok.status_code == 200
    assert ok.json()["token"] == main.TOKEN
    assert ok.json()["model"] == main.DEFAULT_MODEL
    assert c.get("/pair", headers={"Origin": "https://evil.example"}).status_code == 403
    assert c.get("/pair").status_code == 403


def test_refuses_other_hosts():
    r = TestClient(main.app, base_url="http://rebind.example:8765").get("/health")
    assert r.status_code == 421


def test_transcribe_needs_the_code():
    r = c.post("/transcribe", files={"audio": ("a.webm", b"x", "audio/webm")})
    assert r.status_code == 401


def test_health():
    assert c.get("/health").json()["version"] == main.VERSION


def test_preflight_from_bolbol_passes_private_network_check():
    # Chrome and Brave send this preflight before POST /transcribe from github.io to localhost.
    r = c.options("/transcribe", headers={
        "Origin": "https://alirghase.github.io",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization",
        "Access-Control-Request-Private-Network": "true",
    })
    assert r.status_code == 200, r.text
    assert r.headers["access-control-allow-private-network"] == "true"
    assert r.headers["access-control-allow-origin"] == "https://alirghase.github.io"


def test_preflight_from_other_sites_still_refused():
    r = c.options("/transcribe", headers={
        "Origin": "https://evil.example",
        "Access-Control-Request-Method": "POST",
        "Access-Control-Request-Headers": "authorization",
        "Access-Control-Request-Private-Network": "true",
    })
    assert r.status_code == 400


def test_audio_decoding_works_with_installed_av():
    # PyAV 19 dropped an argument faster-whisper 1.2 passes, so every recording failed (Dec 2026).
    import struct
    import wave

    from faster_whisper.audio import decode_audio

    path = os.path.join(tempfile.mkdtemp(), "t.wav")
    with wave.open(path, "wb") as w:
        w.setnchannels(1)
        w.setsampwidth(2)
        w.setframerate(16000)
        w.writeframes(struct.pack("<1600h", *([1000, -1000] * 800)))
    assert len(decode_audio(path)) == 1600


def test_transcribe_errors_keep_cors_headers(monkeypatch):
    class Broken:
        def transcribe(self, *a, **k):
            raise TypeError("boom")

    monkeypatch.setattr(main, "model", lambda: Broken())
    r = c.post(
        "/transcribe",
        files={"audio": ("a.webm", b"x", "audio/webm")},
        headers={"Authorization": f"Bearer {main.TOKEN}", "Origin": "https://alirghase.github.io"},
    )
    assert r.status_code == 500
    assert "boom" in r.json()["detail"]
    assert r.headers["access-control-allow-origin"] == "https://alirghase.github.io"


def test_speak_needs_the_code():
    assert c.post("/speak", data={"text": "سلام"}).status_code == 401


def test_speak_returns_mp3(monkeypatch):
    import edge_tts

    seen = {}

    class Fake:
        def __init__(self, text, voice, rate="+0%"):
            seen.update(text=text, voice=voice, rate=rate)

        async def stream(self):
            yield {"type": "WordBoundary"}
            yield {"type": "audio", "data": b"ID3abc"}

    monkeypatch.setattr(edge_tts, "Communicate", Fake)
    auth = {"Authorization": f"Bearer {main.TOKEN}"}
    r = c.post("/speak", data={"text": " سلام، خوبی؟ ", "rate": "-10%"}, headers=auth)
    assert r.status_code == 200, r.text
    assert r.headers["content-type"] == "audio/mpeg"
    assert r.content == b"ID3abc"
    assert seen == {"text": "سلام، خوبی؟", "voice": "fa-IR-DilaraNeural", "rate": "-10%"}
    assert c.post("/speak", data={"text": "x", "voice": "en-US-Guy"}, headers=auth).status_code == 400
    assert c.post("/speak", data={"text": "x", "rate": "fast; rm"}, headers=auth).status_code == 200
    assert seen["rate"] == "+0%"
