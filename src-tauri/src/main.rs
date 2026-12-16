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
                enqueue(window.app_handle(), paths.clone());
            }
        })
        .invoke_handler(tauri::generate_handler![
            choose,
            take_files,
            list_dir,
            stamp,
            read_bytes,
            write_bytes,
            paste_image,
            manage,
            new_folder
        ])
        .run(tauri::generate_context!())
        .expect("MDViewer startup failed");
}
