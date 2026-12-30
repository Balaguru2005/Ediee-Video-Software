use crate::access::{canonical, safe_extension};
use crate::error::{fail, Error, Result};
use crate::store::Store;
use serde::Serialize;
use std::fs::{File, OpenOptions};
use std::io::{Read, Seek, SeekFrom, Write};
use std::path::Path;
use tauri::ipc::{InvokeBody, Request, Response};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

const MAX_READ: u64 = 64 * 1024 * 1024;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ImportedFile {
    pub locator: String,
    pub name: String,
    pub size: u64,
    pub mime_type: String,
}
#[derive(Serialize)]
pub struct OwnedFile {
    locator: String,
    size: u64,
}

pub fn describe(path: &Path) -> Result<ImportedFile> {
    Ok(ImportedFile {
        locator: path.to_string_lossy().into(),
        name: path.file_name().map(|n| n.to_string_lossy().into()).unwrap_or_default(),
        size: std::fs::metadata(path)?.len(),
        mime_type: String::new(),
    })
}

/// Raw request body plus one URL-encoded header.
pub fn body<'a>(req: &'a Request) -> Result<&'a [u8]> {
    match req.body() {
        InvokeBody::Raw(b) => Ok(b),
        InvokeBody::Json(_) => fail("Expected binary data."),
    }
}
pub fn header(req: &Request, name: &str) -> Result<String> {
    let v = req.headers().get(name).and_then(|v| v.to_str().ok()).ok_or_else(|| Error::Message(format!("Missing {name}.")))?;
    Ok(percent_encoding::percent_decode_str(v).decode_utf8_lossy().into_owned())
}

pub fn read_range(path: &Path, start: u64, end: u64) -> Result<Vec<u8>> {
    if end < start || end - start > MAX_READ {
        return fail("Invalid read range.");
    }
    let mut f = File::open(path)?;
    f.seek(SeekFrom::Start(start))?;
    let mut out = Vec::with_capacity((end - start) as usize);
    f.take(end - start).read_to_end(&mut out)?;
    Ok(out)
}

#[tauri::command(async)]
pub fn media_pick(app: AppHandle, store: State<Store>, extensions: Vec<String>, multiple: bool) -> Result<Vec<ImportedFile>> {
    let ext: Vec<&str> = extensions.iter().map(String::as_str).collect();
    let dialog = app.dialog().file().add_filter("Media", &ext);
    let picked = if multiple { dialog.blocking_pick_files().unwrap_or_default() } else { dialog.blocking_pick_file().into_iter().collect() };
    let mut out = Vec::new();
    for p in picked {
        let path = canonical(&p.into_path().map_err(|e| Error::Message(e.to_string()))?)?;
        store.grant(&path, "read")?;
        out.push(describe(&path)?);
    }
    Ok(out)
}
#[tauri::command(async)]
pub fn media_create(store: State<Store>, name: String) -> Result<String> {
    let path = store.media_dir.join(format!("{}.{}", uuid::Uuid::new_v4(), safe_extension(&name)));
    File::create_new(&path)?;
    Ok(canonical(&path)?.to_string_lossy().into())
}
#[tauri::command(async)]
pub fn media_append(store: State<Store>, request: Request) -> Result<()> {
    let Some(path) = store.owned(&header(&request, "x-locator")?) else { return fail("This file cannot be changed.") };
    OpenOptions::new().append(true).open(path)?.write_all(body(&request)?)?;
    Ok(())
}
#[tauri::command(async)]
pub fn media_size(store: State<Store>, locator: String) -> Result<u64> {
    Ok(std::fs::metadata(store.readable(&locator)?)?.len())
}
#[tauri::command(async)]
pub fn media_read(store: State<Store>, locator: String, start: u64, end: u64) -> Result<Response> {
    Ok(Response::new(read_range(&store.readable(&locator)?, start, end)?))
}
#[tauri::command(async)]
pub fn media_exists(store: State<Store>, locator: String) -> bool {
    store.readable(&locator).is_ok()
}
/// Deletes only files the app created; a file the user picked is left alone.
#[tauri::command(async)]
pub fn media_remove(store: State<Store>, locator: String) -> Result<()> {
    if let Some(p) = store.owned(&locator) {
        std::fs::remove_file(p)?;
    }
    Ok(())
}
#[tauri::command(async)]
pub fn media_list(store: State<Store>) -> Result<Vec<OwnedFile>> {
    let mut out = Vec::new();
    for e in std::fs::read_dir(canonical(&store.media_dir)?)? {
        let e = e?;
        if e.file_type()?.is_file() {
            out.push(OwnedFile { locator: e.path().to_string_lossy().into(), size: e.metadata()?.len() });
        }
    }
    Ok(out)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn reads_ranges_and_stops_at_the_end() {
        let d = tempfile::tempdir().unwrap();
        let p = d.path().join("f");
        std::fs::write(&p, b"0123456789").unwrap();
        assert_eq!(read_range(&p, 2, 5).unwrap(), b"234");
        assert_eq!(read_range(&p, 8, 50).unwrap(), b"89");
        assert!(read_range(&p, 5, 2).is_err());
        assert!(read_range(&p, 0, MAX_READ + 1).is_err());
    }
}
