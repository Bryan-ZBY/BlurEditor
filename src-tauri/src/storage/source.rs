use super::{canonical, msg, read_file, Access, Result};
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};

// Source links never enter the document grants, management APIs or recent files.
fn source_path(path: &Path) -> Result<PathBuf> {
    #[cfg(windows)]
    if !matches!(path.components().next(), Some(std::path::Component::Prefix(p))
        if matches!(p.kind(), std::path::Prefix::Disk(_)))
    {
        return Err("源码仅支持本地磁盘路径".into());
    }
    let path = canonical(path)?;
    let languages: serde_json::Value =
        serde_json::from_str(include_str!("../../../src/services/sourceLanguages.json"))
            .map_err(msg)?;
    let ext = path
        .extension()
        .and_then(|s| s.to_str())
        .unwrap_or_default();
    if !languages[ext.to_ascii_lowercase()].is_string() || path.to_string_lossy().starts_with(r"\\")
    {
        return Err("不支持该源码路径或类型".into());
    }
    if !path.is_file() {
        return Err(format!("找不到源码文件 {}", path.display()));
    }
    Ok(path)
}

fn related(access: &Access, path: &Path) -> bool {
    access.paths.lock().unwrap().iter().any(|grant| {
        if grant.directory {
            path.starts_with(&grant.path)
        } else {
            grant.path.parent().is_some_and(|dir| path.starts_with(dir))
        }
    })
}

#[tauri::command]
pub async fn read_source(
    app: AppHandle,
    path: PathBuf,
    preview: Option<bool>,
) -> Result<Option<(PathBuf, String)>> {
    tauri::async_runtime::spawn_blocking(move || {
        let preview = preview.unwrap_or(false);
        let path = source_path(&path)?;
        let access = app.state::<Access>();
        if !related(&access, &path) && !access.sources.lock().unwrap().contains(&path) {
            if preview {
                return Ok(None);
            }
            use rfd::{MessageButtons, MessageDialog, MessageDialogResult};
            let window = app.get_webview_window("main").ok_or("窗口已关闭")?;
            let reply = MessageDialog::new()
                .set_parent(&window)
                .set_title("只读查看源码")
                .set_description(format!(
                    "此链接指向已打开目录之外的文件。允许本次会话读取这个文件吗？\n\n{}",
                    path.display()
                ))
                .set_buttons(MessageButtons::OkCancel)
                .show();
            if reply != MessageDialogResult::Ok {
                return Ok(None);
            }
        }
        if source_path(&path)? != path {
            return Err("源码路径已变更，请重新打开".into());
        }
        if preview && path.metadata().map_err(msg)?.len() > 4 * 1024 * 1024 {
            return Err("文件较大，请点击链接查看源码。".into());
        }
        let bytes = read_file(&path)?;
        if !preview {
            access.sources.lock().unwrap().insert(path.clone());
        }
        Ok(Some((path, bytes)))
    })
    .await
    .map_err(msg)?
}

#[tauri::command]
pub async fn open_source_editor(
    app: AppHandle,
    path: PathBuf,
    editor: String,
    line: u32,
) -> Result<()> {
    tauri::async_runtime::spawn_blocking(move || {
        let path = source_path(&path)?;
        if !app
            .state::<Access>()
            .sources
            .lock()
            .unwrap()
            .contains(&path)
        {
            return Err("请先预览该源码文件".into());
        }
        launch(&path, &editor, line)
    })
    .await
    .map_err(msg)?
}

#[cfg(windows)]
fn launch(path: &Path, editor: &str, line: u32) -> Result<()> {
    use std::{env, os::windows::process::CommandExt, process::Command};
    // Only launch a known IDE executable. Never run a file association or code.cmd.
    let mut command = match editor {
        "vscode" => {
            let exe = ["LOCALAPPDATA", "ProgramFiles", "ProgramFiles(x86)"]
                .into_iter()
                .filter_map(env::var_os)
                .map(PathBuf::from)
                .flat_map(|p| [p.join("Programs"), p])
                .chain(
                    env::split_paths(&env::var_os("PATH").unwrap_or_default())
                        .filter(|p| p.is_absolute() && p.ends_with(r"Microsoft VS Code\bin"))
                        .filter_map(|p| p.parent()?.parent().map(PathBuf::from)),
                )
                .map(|p| p.join(r"Microsoft VS Code\Code.exe"))
                .find(|p| p.is_file())
                .ok_or("未找到 VS Code，请检查安装目录或 PATH")?;
            let mut cmd = Command::new(exe);
            cmd.arg("--goto").arg(format!("{}:{line}", path.display()));
            cmd
        }
        "vs" => {
            let missing = "未找到 Visual Studio，请检查安装";
            let finder = PathBuf::from(env::var_os("ProgramFiles(x86)").ok_or(missing)?)
                .join(r"Microsoft Visual Studio\Installer\vswhere.exe");
            let output = Command::new(finder)
                .creation_flags(0x08000000)
                .args(["-latest", "-property", "productPath", "-utf8"])
                .output()
                .map_err(|_| missing)?;
            let exe = PathBuf::from(String::from_utf8_lossy(&output.stdout).trim());
            if !exe.is_absolute() || !exe.ends_with("devenv.exe") || !exe.is_file() {
                return Err(missing.into());
            }
            let mut cmd = Command::new(exe);
            cmd.arg("/Edit").arg(path);
            cmd
        }
        _ => return Err("未知编辑器".into()),
    };
    command.spawn().map(|_| ()).map_err(msg)
}

#[cfg(not(windows))]
fn launch(_: &Path, _: &str, _: u32) -> Result<()> {
    Err("当前系统不支持外部编辑器".into())
}

#[cfg(test)]
mod tests {
    use super::*;
    use crate::storage::Grant;

    #[test]
    fn source_reads_do_not_grant_document_or_management_access() {
        let root = tempfile::tempdir().unwrap();
        let file = root.path().join("示例.CPP");
        std::fs::write(&file, b"int main() {}").unwrap();
        let path = source_path(&file).unwrap();
        let access = Access::default();
        assert!(!related(&access, &path));
        access.sources.lock().unwrap().insert(path.clone());
        assert!(access.check(&path, false).is_err());
        access.paths.lock().unwrap().push(Grant {
            path: canonical(&root.path().join("notes.md")).unwrap(),
            directory: false,
        });
        assert!(related(&access, &path));
        assert!(access.writable(&path).is_err());
        assert!(access.check(&path, true).is_err());
        for ext in ["exe", "md", "png", "txt", "bat"] {
            let other = path.with_extension(ext);
            std::fs::write(&other, b"no").unwrap();
            assert!(source_path(&other).is_err());
        }
        assert!(source_path(Path::new(r"\\server\share\file.cpp")).is_err());
    }
}
