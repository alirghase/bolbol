# Bolbol bridge (optional)

Free, private speech-to-text on your own computer, using [faster-whisper](https://github.com/SYSTRAN/faster-whisper). Bolbol's Transcription test compares it with OpenAI and Azure; Debrief can use it for long friend sessions at home.

```bash
cd lab/bridge
uv run uvicorn bridge.main:app --port 8765
```

- It prints a **pairing code**. Paste it into Bolbol → Settings → Bridge pairing code. Requests without it are refused, so other websites can't use the bridge.
- The first run downloads the model (`large-v3`, about 3 GB) to `~/.cache/bolbol/`. Set `BOLBOL_MODEL=medium` for a smaller, faster one, or try a Persian fine-tune by its Hugging Face name.
- It listens on `127.0.0.1` only. Audio stays on this computer.
- On an Apple Silicon Mac, large-v3 runs at roughly real time on the CPU, so a 25-minute session takes 10 to 25 minutes.

If your browser refuses to let the website call `http://localhost`, use Chrome or Edge on the computer for bridge tests.

**Clip Miner links.** Paste a podcast episode's audio link into Clip Miner; if the podcast host blocks browsers from downloading it, Bolbol asks the bridge (`GET /fetch?url=…`), which downloads it and hands it straight back. Nothing is kept on the computer; the file is stored only in the browser on your device.
