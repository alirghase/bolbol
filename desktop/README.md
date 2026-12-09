# Bolbol for Mac

A small native Mac app (Tauri 2) that opens the live Bolbol site in its own window, with its
own Dock icon and no browser involved. See `docs/decisions.md` D-33.

**Download:** https://github.com/alirghase/bolbol/releases/latest/download/Bolbol.dmg

- `launcher/index.html` is bundled in the app: it checks the network, then opens
  `https://alirghase.github.io/bolbol/lab/`. Because the app loads the live site, merges to
  `main` reach it with no new download. Only changes in `desktop/` need a new build.
- `src-tauri/src/main.rs` keeps `/bolbol/` pages in the window, sends other links to the
  default browser, lets Bolbol use the microphone, and saves Export backups to Downloads.
- `src-tauri/Info.plist` and `Entitlements.plist` give the microphone prompt text and the
  audio-input entitlement the hardened runtime needs.
- The icon is `app-icon.svg` → `app-icon.png`; regenerate the sizes with `pnpm icons`
  (then delete the Android, iOS and Windows outputs).

`.github/workflows/mac-app.yml` builds a universal (Apple Silicon + Intel), ad-hoc-signed
`Bolbol.dmg` on `macos-latest` and replaces the `mac-app` release. It isn't notarised, so the
first launch needs System Settings → Privacy & Security → Open Anyway.

Local build on a Mac: `cd desktop && pnpm i && pnpm tauri build`.
