// Bolbol for Mac: a native window around the live Bolbol site.
//
// The window starts on a small bundled launcher page (launcher/index.html) that checks
// the network and then opens https://alirghase.github.io/bolbol/lab/. Loading the live
// site means every merge to main reaches the Mac app with no new download. Bolbol's own
// pages stay inside the app; any other link opens in the default browser.

use tauri::webview::{DownloadEvent, NewWindowResponse, PermissionKind, PermissionResponse};
use tauri::{Manager, Url, WebviewUrl, WebviewWindowBuilder};

const HOST: &str = "alirghase.github.io";
const PATH_PREFIX: &str = "/bolbol/";

fn is_bolbol(url: &Url) -> bool {
    url.scheme() == "https" && url.host_str() == Some(HOST) && url.path().starts_with(PATH_PREFIX)
}

fn is_launcher(url: &Url) -> bool {
    matches!(url.scheme(), "tauri" | "about" | "blob" | "data")
        || (url.scheme() == "http" && url.host_str() == Some("tauri.localhost"))
}

fn open_outside(url: &Url) {
    if matches!(url.scheme(), "https" | "http" | "mailto") {
        let _ = tauri_plugin_opener::open_url(url.as_str(), None::<&str>);
    }
}

fn main() {
    tauri::Builder::default()
        .setup(|app| {
            let downloads = app.path().download_dir().ok();
            WebviewWindowBuilder::new(app, "main", WebviewUrl::App("index.html".into()))
                .title("Bolbol")
                .inner_size(1200.0, 820.0)
                .min_inner_size(380.0, 560.0)
                // Top-level navigations only reach Bolbol; everything else goes to the browser.
                .on_navigation(|url| {
                    if is_bolbol(url) || is_launcher(url) {
                        return true;
                    }
                    open_outside(url);
                    false
                })
                // target="_blank" links and window.open: always the default browser.
                .on_new_window(|url, _features| {
                    open_outside(&url);
                    NewWindowResponse::Deny
                })
                // Speaking, Debrief and Sara record from the mic; only Bolbol's own pages may ask.
                .on_permission_request(|webview, kind| {
                    let ours = webview.url().map(|u| is_bolbol(&u)).unwrap_or(false);
                    match kind {
                        PermissionKind::Microphone if ours => PermissionResponse::Allow,
                        _ => PermissionResponse::Deny,
                    }
                })
                // Settings > Export saves the backup to ~/Downloads.
                .on_download(move |_webview, event| {
                    if let DownloadEvent::Requested { destination, .. } = event {
                        if let Some(dir) = &downloads {
                            let name = destination
                                .file_name()
                                .map(|n| n.to_os_string())
                                .unwrap_or_else(|| "bolbol-backup.json".into());
                            *destination = dir.join(name);
                        }
                    }
                    true
                })
                .build()?;
            Ok(())
        })
        .run(tauri::generate_context!())
        .expect("error while running Bolbol");
}
