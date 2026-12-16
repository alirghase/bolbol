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
