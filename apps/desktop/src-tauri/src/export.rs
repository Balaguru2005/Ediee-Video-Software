use crate::error::{fail, Error, Result};
use crate::media::{body, header};
use crate::store::Store;
use std::collections::HashMap;
use std::fs::File;
use std::io::{Seek, SeekFrom, Write};
use std::path::PathBuf;
use std::sync::Mutex;
use tauri::ipc::Request;
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

/// Data goes to `<name>.part` and replaces the target only when the export succeeds.
struct Open {
    file: File,
    part: PathBuf,
    target: PathBuf,
}
#[derive(Default)]
pub struct Exports(Mutex<HashMap<String, Open>>);

#[tauri::command(async)]
pub fn export_pick(app: AppHandle, store: State<Store>, suggested_name: String) -> Result<Option<String>> {
    let Some(p) = app.dialog().file().set_file_name(suggested_name).blocking_save_file() else { return Ok(None) };
    let path = p.into_path().map_err(|e| Error::Message(e.to_string()))?;
    store.grant(&path, "write")?;
    Ok(Some(path.to_string_lossy().into()))
}
#[tauri::command(async)]
pub fn export_open(store: State<Store>, exports: State<Exports>, locator: String) -> Result<String> {
    let target = store.exportable(&locator)?;
    let mut name = target.clone().into_os_string();
    name.push(".part");
    let part = PathBuf::from(name);
    let id = uuid::Uuid::new_v4().to_string();
    exports.0.lock().unwrap().insert(id.clone(), Open { file: File::create(&part)?, part, target });
    Ok(id)
}
#[tauri::command(async)]
pub fn export_write(exports: State<Exports>, request: Request) -> Result<()> {
    let id = header(&request, "x-session")?;
    let at: u64 = header(&request, "x-position")?.parse().map_err(|_| Error::Message("Invalid position.".into()))?;
    let mut all = exports.0.lock().unwrap();
    let Some(o) = all.get_mut(&id) else { return fail("This export has ended.") };
    o.file.seek(SeekFrom::Start(at))?;
    o.file.write_all(body(&request)?)?;
    Ok(())
}
#[tauri::command(async)]
pub fn export_close(exports: State<Exports>, session: String, discard: bool) -> Result<()> {
    let Some(o) = exports.0.lock().unwrap().remove(&session) else { return Ok(()) };
    if discard {
        drop(o.file);
        std::fs::remove_file(o.part)?;
    } else {
        o.file.sync_all()?;
        drop(o.file);
        std::fs::rename(o.part, o.target)?;
    }
    Ok(())
}
