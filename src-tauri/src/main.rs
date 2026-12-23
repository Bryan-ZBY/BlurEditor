#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod storage;
use std::path::PathBuf;
use storage::*;
use tauri::{Emitter, Manager};

fn web_url(input: &str) -> Result<tauri::Url> {
    let invalid = "网页地址格式无效，请检查链接";
    let input = input.trim_matches([' ', '\t', '\r', '\n']);
    let (scheme, rest) = input.split_once("://").ok_or(invalid)?;
    // Like a browser, Url::parse ignores literal tabs and line breaks in a
    // wrapped path or query. Never join a split hostname or accept other controls.
    let authority = rest.split(['/', '?', '#']).next().unwrap_or_default();
    if !(scheme.eq_ignore_ascii_case("http") || scheme.eq_ignore_ascii_case("https"))
        || authority.is_empty()
        || authority.contains(['\\', '\r', '\n', '\t'])
        || rest
            .chars()
            .any(|c| c.is_control() && !matches!(c, '\t' | '\r' | '\n'))
    {
        return Err(invalid.into());
    }
    let url = tauri::Url::parse(input).map_err(|_| invalid)?;
    if !url.has_host() {
        return Err(invalid.into());
    }
    Ok(url)
}

#[cfg(windows)]
fn shell_open(url: &tauri::Url) -> isize {
    use windows::core::{HSTRING, PCWSTR};
    use windows::Win32::UI::{Shell::ShellExecuteW, WindowsAndMessaging::SW_SHOWNORMAL};

    let target = HSTRING::from(url.as_str());
    // SAFETY: the validated, NUL-terminated URL stays alive for the call.
    // Let Windows choose the registered verb. Never construct a command line.
    unsafe {
        ShellExecuteW(
            None,
            None,
            PCWSTR(target.as_ptr()),
            None,
            None,
            SW_SHOWNORMAL,
        )
        .0 as isize
    }
}

#[cfg(windows)]
#[tauri::command]
async fn open_web_url(app: tauri::AppHandle, url: String) -> Result<()> {
    use windows::{
        core::HSTRING,
        Foundation::Uri,
        System::{Launcher, LauncherOptions},
    };

    let url = web_url(&url)?;
    let (send, mut receive) = tauri::async_runtime::channel(1);
    // Start both APIs on the foreground UI thread, but wait for WinRT off it.
    app.run_on_main_thread(move || {
        let code = shell_open(&url);
        let retry = (code <= 32).then(|| {
            let uri = Uri::CreateUri(&HSTRING::from(url.as_str()))?;
            let options = LauncherOptions::new()?;
            options.SetIgnoreAppUriHandlers(true)?;
            Launcher::LaunchUriWithOptionsAsync(&uri, &options)
        });
        let _ = send.try_send((code, retry));
    })
    .map_err(|_| "无法调用系统浏览器")?;
    let (code, retry) = receive.recv().await.ok_or("无法调用系统浏览器")?;
    let Some(operation) = retry else {
        return Ok(());
    };
    let result = match operation {
        Ok(pending) => pending.await,
        Err(err) => Err(err),
    };
    match result {
        Ok(true) => Ok(()),
        Ok(false) => Err(format!("请检查 Windows 默认浏览器设置（错误 {code}）")),
        Err(err) => Err(format!(
            "无法打开默认浏览器（错误 {code} / 0x{:08X}）",
            err.code().0
        )),
    }
}

#[cfg(not(windows))]
#[tauri::command]
fn open_web_url(url: String) -> Result<()> {
    web_url(&url)?;
    Err("当前系统不支持启动默认浏览器".into())
}

#[cfg(test)]
mod tests {
    use super::web_url;

    #[test]
    fn only_web_links_can_be_sent_to_the_browser() {
        for invalid in [
            "file:///C:/notes.md",
            "javascript:alert(1)",
            "mailto:me@example.com",
            "custom://open",
            "//example.com",
            "https:///no-host",
            "http://",
            "https://example.com/\0more",
            "https://exam\r\nple.com/path",
            "https://example.com/\u{1f}more",
        ] {
            assert!(web_url(invalid).is_err());
        }
        let url = web_url("HTTPS://example.com/文档?q=1&lang=zh#intro").unwrap();
        assert_eq!(
            url.as_str(),
            "https://example.com/%E6%96%87%E6%A1%A3?q=1&lang=zh#intro"
        );
        assert!(web_url("http://localhost:8080/").is_ok());
    }

    #[test]
    fn wrapped_urls_keep_the_target_and_encoded_parameters() {
        let url = web_url("\t https://example.com/docs\r\n?q=1&\tb=%0A%2B#part\r\n").unwrap();
        assert_eq!(url.as_str(), "https://example.com/docs?q=1&b=%0A%2B#part");
    }
}

fn enqueue(app: &tauri::AppHandle, paths: impl IntoIterator<Item = PathBuf>) {
    let access = app.state::<Access>();
    let files: Vec<_> = paths
        .into_iter()
        .filter(|p| p.is_file() || p.is_dir())
        .filter_map(|p| access.grant(app, &p).ok())
        .collect();
    access.pending.lock().unwrap().extend(files);
    let _ = app.emit("open-files", ());
}

fn main() {
    let mut context = tauri::generate_context!();
    // Keep files and single-instance messages in the same WebView2 profile.
    // The normal desktop identifier stays stable across portable builds.
    if let Some(profile) = std::env::var_os("WEBVIEW2_USER_DATA_FOLDER") {
        use std::hash::{DefaultHasher, Hash, Hasher};
        let mut hash = DefaultHasher::new();
        profile.hash(&mut hash);
        context
            .config_mut()
            .identifier
            .push_str(&format!(".p{:x}", hash.finish()));
    }
    tauri::Builder::default()
        .manage(Access::default())
        .plugin(tauri_plugin_single_instance::init(|app, args, cwd| {
            if let Some(window) = app.get_webview_window("main") {
                let _ = window.unminimize();
                let _ = window.set_focus();
            }
            enqueue(
                app,
                args.into_iter()
                    .skip(1)
                    .map(|p| PathBuf::from(&cwd).join(p)),
            );
        }))
        .plugin(
            tauri::plugin::Builder::<tauri::Wry>::new("local-navigation")
                .on_navigation(|_, url| {
                    url.host_str() == Some("tauri.localhost")
                        && matches!(url.scheme(), "http" | "https")
                })
                .build(),
        )
        .setup(|app| {
            app.state::<Access>().load(app.handle());
            let cwd = std::env::current_dir()?;
            enqueue(
                app.handle(),
                std::env::args_os().skip(1).map(|p| cwd.join(p)),
            );
            Ok(())
        })
        .on_window_event(|window, event| {
            if let tauri::WindowEvent::DragDrop(tauri::DragDropEvent::Drop { paths, .. }) = event {
                let (images, files): (Vec<_>, Vec<_>) =
                    paths.iter().cloned().partition(|p| is_image(p));
                if !images.is_empty() {
                    let _ = window.emit("image-drop", dropped_images(images));
                }
                if !files.is_empty() {
                    enqueue(window.app_handle(), files);
                }
            }
        })
        .invoke_handler(tauri::generate_handler![
            open_web_url,
            choose,
            take_files,
            list_dir,
            catalog_dir,
            stamp,
            read_bytes,
            source::read_source,
            source::open_source_editor,
            write_bytes,
            paste_image,
            manage,
            reveal_link,
            new_folder
        ])
        .run(context)
        .expect("MDViewer startup failed");
}
