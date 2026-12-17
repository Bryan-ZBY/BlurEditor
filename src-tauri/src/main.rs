#![cfg_attr(not(debug_assertions), windows_subsystem = "windows")]

mod storage;
use std::path::PathBuf;
use storage::*;
use tauri::{Emitter, Manager};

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
            choose,
            take_files,
            list_dir,
            catalog_dir,
            stamp,
            read_bytes,
            write_bytes,
            paste_image,
            manage,
            new_folder
        ])
        .run(context)
        .expect("MDViewer startup failed");
}
