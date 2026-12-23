use base64::{engine::general_purpose::STANDARD, Engine};
use serde::{Deserialize, Serialize};
use std::{
    fs,
    io::Write,
    path::{Path, PathBuf},
    sync::Mutex,
};
use tauri::{AppHandle, Manager, State};

pub mod source;

pub type Result<T> = std::result::Result<T, String>;
const DOCS: &[&str] = &["md", "markdown", "txt", "mdx", "mdown"];
const IMAGES: &[&str] = &["png", "jpg", "jpeg", "gif", "webp", "bmp", "svg", "avif"];
const LIMIT: u64 = 32 * 1024 * 1024;

fn msg(e: impl std::fmt::Display) -> String {
    e.to_string()
}
fn is_type(p: &Path, types: &[&str]) -> bool {
    p.extension()
        .and_then(|s| s.to_str())
        .is_some_and(|v| types.iter().any(|t| v.eq_ignore_ascii_case(t)))
}
fn canonical(p: &Path) -> Result<PathBuf> {
    if !p.is_absolute() || p.to_string_lossy().starts_with(r"\\") {
        return Err("仅支持本地磁盘路径".into());
    }
    let parent = p.parent().ok_or("请选择具体文件夹")?;
    let name = p.file_name().and_then(|s| s.to_str()).ok_or("文件名无效")?;
    if name.contains([':', '/', '\\']) || name.ends_with(['.', ' ']) {
        return Err("文件名无效".into());
    }
    let dest = dunce::canonicalize(parent).map_err(msg)?.join(name);
    if fs::symlink_metadata(&dest).is_ok_and(|m| m.file_type().is_symlink()) {
        return Err("不支持符号链接".into());
    }
    if dest.exists() {
        dunce::canonicalize(dest).map_err(msg)
    } else {
        Ok(dest)
    }
}

#[derive(Serialize, Deserialize)]
struct Grant {
    path: PathBuf,
    directory: bool,
}

#[derive(Default)]
pub struct Access {
    pub pending: Mutex<Vec<PathBuf>>,
    paths: Mutex<Vec<Grant>>,
    sources: Mutex<std::collections::HashSet<PathBuf>>,
    writes: Mutex<()>,
}

fn settings_dir(app: &AppHandle) -> Option<PathBuf> {
    // A separate WebView2 profile must not change the user's recent file grants.
    if let Some(dir) = std::env::var_os("WEBVIEW2_USER_DATA_FOLDER") {
        return Some(PathBuf::from(dir).join("mdviewer"));
    }
    app.path().app_local_data_dir().ok()
}

impl Access {
    pub fn load(&self, app: &AppHandle) {
        if let Some(dir) = settings_dir(app) {
            if let Ok(data) = fs::read(dir.join("opened.json")) {
                *self.paths.lock().unwrap() = serde_json::from_slice(&data).unwrap_or_default();
            }
        }
    }
    pub fn grant(&self, app: &AppHandle, p: &Path) -> Result<PathBuf> {
        let path = canonical(p)?;
        if !path.is_dir() && !is_type(&path, DOCS) {
            return Err("仅支持 Markdown 和纯文本".into());
        }
        let mut paths = self.paths.lock().unwrap();
        paths.retain(|v| v.path != path);
        paths.insert(
            0,
            Grant {
                path: path.clone(),
                directory: path.is_dir(),
            },
        );
        if let Some(dir) = settings_dir(app) {
            let _ = fs::create_dir_all(&dir);
            let _ = fs::write(
                dir.join("opened.json"),
                serde_json::to_vec(&paths[..paths.len().min(48)]).unwrap(),
            );
        }
        Ok(path)
    }
    // Related documents are readable. Only selected files and documents in
    // an explicitly opened directory may be written without a new picker.
    fn writable(&self, p: &Path) -> Result<PathBuf> {
        let path = self.check(p, false)?;
        if !path.is_dir()
            && is_type(&path, DOCS)
            && self.paths.lock().unwrap().iter().any(|g| {
                if g.directory {
                    path.starts_with(&g.path)
                } else {
                    path == g.path
                }
            })
        {
            return Ok(path);
        }
        Err("请先打开所在目录以获得写入权限，或使用另存为".into())
    }
    fn check(&self, p: &Path, manage: bool) -> Result<PathBuf> {
        let path = canonical(p)?;
        let dir = path.is_dir();
        let doc = is_type(&path, DOCS);
        let img = is_type(&path, IMAGES);
        let paths = self.paths.lock().unwrap();
        for grant in paths.iter() {
            let root = &grant.path;
            if grant.directory {
                if !root.is_dir() {
                    continue;
                }
                if path == *root && !manage {
                    return Ok(path);
                }
                if path != *root && path.starts_with(root) && (dir || doc || (img && !manage)) {
                    return Ok(path);
                }
            } else if !manage
                && !dir
                && (path == *root
                    || ((img || doc)
                        && root.parent().is_some_and(|parent| path.starts_with(parent))))
            {
                return Ok(path);
            }
        }
        Err("请先通过「打开」授权该文件或目录".into())
    }
}

#[tauri::command]
pub async fn choose(app: AppHandle, mode: String, name: String) -> Result<Option<PathBuf>> {
    let parent = app.get_webview_window("main").ok_or("窗口已关闭")?;
    let picked = tauri::async_runtime::spawn_blocking(move || {
        let d = rfd::FileDialog::new().set_parent(&parent);
        match mode.as_str() {
            "folder" => d.pick_folder(),
            "save" => d
                .add_filter("Markdown", &["md", "markdown"])
                .add_filter("Text", &["txt"])
                .set_file_name(name)
                .save_file(),
            _ => d.add_filter("Markdown / Text", DOCS).pick_file(),
        }
    })
    .await
    .map_err(msg)?;
    picked
        .map(|path| app.state::<Access>().grant(&app, &path))
        .transpose()
}

#[tauri::command]
pub fn take_files(access: State<Access>) -> Vec<Item> {
    std::mem::take(&mut *access.pending.lock().unwrap())
        .into_iter()
        .map(|path| Item {
            folder: path.is_dir(),
            path,
        })
        .collect()
}

#[derive(Serialize)]
pub struct Item {
    path: PathBuf,
    folder: bool,
}

#[tauri::command]
pub fn list_dir(access: State<Access>, path: PathBuf) -> Result<Vec<Item>> {
    let dir = access.check(&path, false)?;
    if !dir.is_dir() {
        return Err("目录已移动或删除".into());
    }
    Ok(fs::read_dir(dir)
        .map_err(msg)?
        .flatten()
        .filter_map(|entry| {
            let t = entry.file_type().ok()?;
            let path = entry.path();
            (t.is_dir() || (t.is_file() && is_type(&path, DOCS))).then_some(Item {
                path,
                folder: t.is_dir(),
            })
        })
        .collect())
}

#[tauri::command]
pub async fn catalog_dir(
    access: State<'_, Access>,
    path: PathBuf,
) -> Result<Vec<serde_json::Value>> {
    let dir = access.check(&path, false)?;
    if !dir.is_dir() {
        return Err("无效目录".into());
    }
    tauri::async_runtime::spawn_blocking(move || {
        let mut entries = Vec::new();
        for item in fs::read_dir(dir).map_err(msg)?.flatten() {
            let Ok(meta) = item.metadata() else { continue };
            let path = item.path();
            if meta.file_type().is_symlink()
                || !(meta.is_dir() || (meta.is_file() && is_type(&path, DOCS)))
            {
                continue;
            }
            let stamp = meta
                .modified()
                .ok()
                .map(|time| format!("{:?}-{}", time, meta.len()));
            entries.push(serde_json::json!({"path":path, "folder":meta.is_dir(), "stamp":stamp}));
        }
        Ok(entries)
    })
    .await
    .map_err(msg)?
}

#[tauri::command]
pub fn stamp(access: State<Access>, path: PathBuf) -> Result<String> {
    let p = access.check(&path, false)?;
    let m = fs::metadata(p).map_err(msg)?;
    Ok(format!("{:?}-{}", m.modified().map_err(msg)?, m.len()))
}

#[tauri::command]
pub fn read_bytes(access: State<Access>, path: PathBuf) -> Result<String> {
    read_file(&access.check(&path, false)?)
}

fn read_file(p: &Path) -> Result<String> {
    if !p.try_exists().map_err(msg)? {
        return Err("MISSING".into());
    }
    if fs::metadata(p).map_err(msg)?.len() > LIMIT {
        return Err("文件超过 32 MB".into());
    }
    Ok(STANDARD.encode(fs::read(p).map_err(msg)?))
}

fn atomic_write(p: &Path, data: &[u8], before: Option<&[u8]>) -> Result<()> {
    let mut tmp = tempfile::NamedTempFile::new_in(p.parent().unwrap()).map_err(msg)?;
    tmp.write_all(data).map_err(msg)?;
    tmp.as_file().sync_all().map_err(msg)?;
    if let Some(expected) = before {
        if fs::read(p).map_err(msg)? != expected {
            return Err("CONFLICT".into());
        }
        tmp.persist(p).map_err(msg)?;
    } else {
        tmp.persist_noclobber(p).map_err(msg)?;
    }
    Ok(())
}

#[tauri::command]
pub fn write_bytes(
    access: State<Access>,
    path: PathBuf,
    data: String,
    before: Option<String>,
) -> Result<()> {
    let _guard = access.writes.lock().unwrap();
    let p = access.writable(&path)?;
    let bytes = STANDARD.decode(data).map_err(msg)?;
    if bytes.len() as u64 > LIMIT {
        return Err("文件超过 32 MB".into());
    }
    let baseline = before
        .map(|s| STANDARD.decode(s))
        .transpose()
        .map_err(msg)?;
    atomic_write(&p, &bytes, baseline.as_deref())
}

pub fn is_image(path: &Path) -> bool {
    is_type(path, IMAGES)
}

// Only the native drop event can introduce a file outside the selected directory.
pub fn dropped_images(paths: Vec<PathBuf>) -> Vec<serde_json::Value> {
    let mut total = 0;
    paths
        .into_iter()
        .map(|path| {
            let Ok(p) = canonical(&path) else {
                return serde_json::Value::Null;
            };
            if !p.is_file() || !is_image(&p) {
                return serde_json::Value::Null;
            }
            total += fs::metadata(&p).map(|m| m.len()).unwrap_or(LIMIT + 1);
            if total > LIMIT {
                return serde_json::Value::Null;
            }
            match fs::read(&p) {
                Ok(bytes) => serde_json::json!({"path":p, "data":STANDARD.encode(bytes)}),
                Err(_) => serde_json::Value::Null,
            }
        })
        .collect()
}

#[tauri::command]
pub fn paste_image(access: State<Access>, path: PathBuf, name: String, data: String) -> Result<()> {
    let p = access.writable(&path)?;
    if !name.starts_with("paste-")
        || !is_image(Path::new(&name))
        || !name
            .chars()
            .all(|c| c.is_ascii_alphanumeric() || c == '-' || c == '.')
    {
        return Err("图片路径无效".into());
    }
    let dir = p.parent().unwrap().join("images");
    if !dir.exists() {
        fs::create_dir(&dir).map_err(msg)?;
    }
    if dunce::canonicalize(&dir).map_err(msg)? != dir {
        return Err("图片目录无效".into());
    }
    let bytes = STANDARD.decode(data).map_err(msg)?;
    if bytes.len() as u64 > LIMIT
        || (name.ends_with(".png") && !bytes.starts_with(b"\x89PNG\r\n\x1a\n"))
    {
        return Err("图片过大或格式无效".into());
    }
    atomic_write(&dir.join(name), &bytes, None)
}

fn show_in_explorer(path: &Path) -> Result<()> {
    std::process::Command::new("explorer.exe")
        .arg("/select,")
        .arg(path)
        .spawn()
        .map(|_| ())
        .map_err(msg)
}

// Selection in Explorer never grants read, write, or management access to a link.
fn link_location(path: &Path) -> Result<PathBuf> {
    #[cfg(windows)]
    fn local(path: &Path) -> bool {
        matches!(path.components().next(), Some(std::path::Component::Prefix(p))
            if matches!(p.kind(), std::path::Prefix::Disk(_)))
            && path.is_absolute()
            && path.to_string_lossy().matches(':').count() == 1
    }
    #[cfg(windows)]
    if !local(path) {
        return Err("仅支持本地磁盘路径".into());
    }
    let path = canonical(path)?;
    #[cfg(windows)]
    if !local(&path) {
        return Err("仅支持本地磁盘路径".into());
    }
    if !path.is_file() && !path.is_dir() {
        return Err(format!("找不到链接目标 {}", path.display()));
    }
    Ok(path)
}

#[tauri::command]
pub async fn reveal_link(path: PathBuf) -> Result<()> {
    tauri::async_runtime::spawn_blocking(move || show_in_explorer(&link_location(&path)?))
        .await
        .map_err(msg)?
}

#[tauri::command]
pub fn manage(
    access: State<Access>,
    action: String,
    path: PathBuf,
    dest: Option<PathBuf>,
) -> Result<()> {
    let _guard = access.writes.lock().unwrap();
    let src = access.check(&path, action != "reveal")?;
    match action.as_str() {
        "reveal" => show_in_explorer(&src)?,
        "trash" => {
            if src.is_dir() && fs::read_dir(&src).map_err(msg)?.next().is_some() {
                return Err("仅允许删除空目录".into());
            }
            trash::delete(src).map_err(msg)?;
        }
        "move" => {
            let to = dest.ok_or("缺少目标路径")?;
            let to = if src.is_dir() {
                folder_target(&access, &to)?
            } else {
                access.check(&to, true)?
            };
            if to.exists() {
                return Err("目标已存在".into());
            }
            fs::rename(src, to).map_err(msg)?;
        }
        _ => return Err("不支持此操作".into()),
    }
    Ok(())
}

fn folder_target(access: &Access, path: &Path) -> Result<PathBuf> {
    let target = canonical(path)?;
    access.check(target.parent().unwrap(), false)?;
    Ok(target)
}

#[tauri::command]
pub fn new_folder(access: State<Access>, path: PathBuf) -> Result<()> {
    fs::create_dir(folder_target(&access, &path)?).map_err(msg)
}

#[cfg(test)]
mod tests {
    use super::*;
    #[test]
    fn native_image_drop_filters_paths() {
        let dir = tempfile::tempdir().unwrap();
        let image = dir.path().join("图片.png");
        let doc = dir.path().join("body.md");
        fs::write(&image, b"image").unwrap();
        fs::write(&doc, b"text").unwrap();
        let images = dropped_images(vec![image, doc]);
        assert_eq!(images[0]["data"], STANDARD.encode(b"image"));
        assert!(images[1].is_null());
    }

    #[test]
    fn explorer_links_do_not_require_document_access() {
        let root = tempfile::tempdir().unwrap();
        let access = Access::default();
        for name in ["中文 资料.md", "外部 文件.cpp", "参考, #1.pdf"] {
            let file = root.path().join(name);
            assert!(link_location(&file).is_err());
            fs::write(&file, b"example").unwrap();
            assert_eq!(
                link_location(&file).unwrap(),
                dunce::canonicalize(&file).unwrap()
            );
            assert!(access.check(&file, false).is_err());
            assert!(access.check(&file, true).is_err());
        }
        for path in [
            r"\\server\share\a.md",
            "//host/file",
            r"\\?\C:\test.txt",
            "C:foo",
            "../file.md",
        ] {
            assert!(link_location(Path::new(path)).is_err());
        }
    }

    #[test]
    fn guards_disk_changes() {
        let d = tempfile::tempdir().unwrap();
        let p = d.path().join("中文 路径.md");
        atomic_write(&p, b"original", None).unwrap();
        assert!(atomic_write(&p, b"overwritten", None).is_err());
        assert!(atomic_write(&p, b"overwritten", Some(b"wrong")).is_err());
        assert_eq!(fs::read(&p).unwrap(), b"original");
        atomic_write(&p, b"updated", Some(b"original")).unwrap();
        assert_eq!(fs::read(&p).unwrap(), b"updated");
        let a = Access::default();
        assert!(a.check(&p, false).is_err());
        a.paths.lock().unwrap().push(Grant {
            path: canonical(d.path()).unwrap(),
            directory: true,
        });
        assert!(a.check(&p, true).is_ok());
        assert!(a.check(&p.with_extension("exe"), true).is_err());
        assert!(a.check(d.path(), true).is_err());
        a.paths.lock().unwrap().clear();
        a.paths.lock().unwrap().push(Grant {
            path: canonical(&p).unwrap(),
            directory: false,
        });
        assert!(a.writable(&p).is_ok());
        assert!(a.writable(&d.path().join("sibling.md")).is_err());
        assert!(a.check(&d.path().join("sibling.md"), false).is_ok());
    }
}
