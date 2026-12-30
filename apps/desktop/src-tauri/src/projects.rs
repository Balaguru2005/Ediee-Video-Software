use crate::access::check_id;
use crate::error::{fail, Error, Result};
use crate::store::Store;
use rusqlite::{params, OptionalExtension};
use serde::Serialize;
use serde_json::Value;
use std::io::Write;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, State};
use tauri_plugin_dialog::DialogExt;

const SNAPSHOT_EVERY_MS: i64 = 60_000;
const SNAPSHOT_KEEP: i64 = 10;

#[derive(Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Snapshot {
    saved_at: i64,
    json: String,
}

/// Writes beside the target and renames, so a crash never leaves half a project.
fn write_atomic(path: &Path, data: &[u8]) -> Result<()> {
    let tmp = path.with_extension("ovep.tmp");
    let mut f = std::fs::File::create(&tmp)?;
    f.write_all(data)?;
    f.sync_all()?;
    drop(f);
    std::fs::rename(&tmp, path)?;
    Ok(())
}

pub fn save(store: &Store, summary: Value, keep_thumbnail: bool, json: &str) -> Result<()> {
    let id = check_id(summary["id"].as_str().unwrap_or_default())?.to_string();
    let modified = summary["modifiedAt"].as_f64().unwrap_or_default() as i64;
    let folder = store.setting("projectFolder")?.map(PathBuf::from).unwrap_or_else(|| store.default_projects_dir.clone());
    let mut db = store.db();
    let old: Option<(String, i64, Option<String>)> = db
        .query_row("SELECT path, modified, thumbnail FROM projects WHERE id = ?1", [&id], |r| Ok((r.get(0)?, r.get(1)?, r.get(2)?)))
        .optional()?;
    let path = old.as_ref().map(|o| PathBuf::from(&o.0)).unwrap_or_else(|| folder.join(format!("{id}.ovep")));
    let tx = db.transaction()?;
    if let Some((_, saved, _)) = &old {
        let last: Option<i64> = tx.query_row("SELECT MAX(saved) FROM snapshots WHERE project = ?1", [&id], |r| r.get(0))?;
        if last.map_or(true, |l| modified - l > SNAPSHOT_EVERY_MS) {
            if let Ok(previous) = std::fs::read_to_string(&path) {
                tx.execute("INSERT OR REPLACE INTO snapshots VALUES (?1, ?2, ?3)", params![id, saved, previous])?;
                tx.execute(
                    "DELETE FROM snapshots WHERE project = ?1 AND saved NOT IN (SELECT saved FROM snapshots WHERE project = ?1 ORDER BY saved DESC LIMIT ?2)",
                    params![id, SNAPSHOT_KEEP],
                )?;
            }
        }
    }
    write_atomic(&path, json.as_bytes())?;
    let thumbnail = if keep_thumbnail { old.and_then(|o| o.2) } else { summary["thumbnail"].as_str().map(str::to_string) };
    tx.execute(
        "INSERT INTO projects VALUES (?1, ?2, ?3, ?4, ?5) ON CONFLICT(id) DO UPDATE SET summary = ?3, thumbnail = ?4, modified = ?5",
        params![id, path.to_string_lossy(), summary.to_string(), thumbnail, modified],
    )?;
    tx.commit()?;
    Ok(())
}

pub fn list(store: &Store) -> Result<Vec<Value>> {
    let db = store.db();
    let mut q = db.prepare("SELECT summary, thumbnail FROM projects ORDER BY modified DESC")?;
    let rows = q.query_map([], |r| Ok((r.get::<_, String>(0)?, r.get::<_, Option<String>>(1)?)))?;
    let mut out = Vec::new();
    for row in rows {
        let (summary, thumbnail) = row?;
        if let Ok(mut v) = serde_json::from_str::<Value>(&summary) {
            v["thumbnail"] = thumbnail.map_or(Value::Null, Value::String);
            out.push(v);
        }
    }
    Ok(out)
}

pub fn load(store: &Store, id: &str) -> Result<String> {
    let path: Option<String> = store.db().query_row("SELECT path FROM projects WHERE id = ?1", [check_id(id)?], |r| r.get(0)).optional()?;
    match path {
        Some(p) => std::fs::read_to_string(&p).map_err(|e| Error::Message(format!("The project file could not be read ({p}): {e}"))),
        None => fail("This project no longer exists."),
    }
}

#[tauri::command(async)]
pub fn project_list(store: State<Store>) -> Result<Vec<Value>> {
    list(&store)
}
#[tauri::command(async)]
pub fn project_load(store: State<Store>, id: String) -> Result<String> {
    load(&store, &id)
}
#[tauri::command(async)]
pub fn project_save(store: State<Store>, summary: Value, keep_thumbnail: bool, json: String) -> Result<()> {
    save(&store, summary, keep_thumbnail, &json)
}
#[tauri::command(async)]
pub fn project_remove(store: State<Store>, id: String) -> Result<()> {
    let id = check_id(&id)?;
    let db = store.db();
    let path: Option<String> = db.query_row("SELECT path FROM projects WHERE id = ?1", [id], |r| r.get(0)).optional()?;
    if let Some(p) = path {
        match std::fs::remove_file(p) {
            Err(e) if e.kind() != std::io::ErrorKind::NotFound => return Err(e.into()),
            _ => {}
        }
    }
    db.execute("DELETE FROM snapshots WHERE project = ?1", [id])?;
    db.execute("DELETE FROM projects WHERE id = ?1", [id])?;
    Ok(())
}
#[tauri::command(async)]
pub fn project_snapshots(store: State<Store>, id: String) -> Result<Vec<Snapshot>> {
    let db = store.db();
    let mut q = db.prepare("SELECT saved, json FROM snapshots WHERE project = ?1 ORDER BY saved DESC")?;
    let rows = q.query_map([check_id(&id)?], |r| Ok(Snapshot { saved_at: r.get(0)?, json: r.get(1)? }))?;
    Ok(rows.collect::<std::result::Result<_, _>>()?)
}
#[tauri::command(async)]
pub fn choose_project_folder(app: AppHandle, store: State<Store>) -> Result<Option<String>> {
    let Some(folder) = app.dialog().file().blocking_pick_folder() else { return Ok(None) };
    let path = folder.into_path().map_err(|e| Error::Message(e.to_string()))?.to_string_lossy().to_string();
    store.set_setting("projectFolder", &path)?;
    Ok(Some(path))
}
#[tauri::command(async)]
pub fn setting_get(store: State<Store>, key: String) -> Result<Option<String>> {
    store.setting(&format!("ui:{key}"))
}
#[tauri::command(async)]
pub fn setting_set(store: State<Store>, key: String, value: String) -> Result<()> {
    store.set_setting(&format!("ui:{key}"), &value)
}

#[cfg(test)]
mod tests {
    use super::*;
    use serde_json::json;

    #[test]
    fn saves_lists_snapshots_and_keeps_thumbnails() {
        let d = tempfile::tempdir().unwrap();
        let s = Store::open(d.path()).unwrap();
        save(&s, json!({"id": "p1", "name": "A", "modifiedAt": 1000, "thumbnail": "t"}), false, "{\"v\":1}").unwrap();
        save(&s, json!({"id": "p1", "name": "B", "modifiedAt": 100_000, "thumbnail": null}), true, "{\"v\":2}").unwrap();
        assert_eq!(load(&s, "p1").unwrap(), "{\"v\":2}");
        let l = list(&s).unwrap();
        assert_eq!((l.len(), l[0]["name"].as_str(), l[0]["thumbnail"].as_str()), (1, Some("B"), Some("t")));
        let n: i64 = s.db().query_row("SELECT COUNT(*) FROM snapshots", [], |r| r.get(0)).unwrap();
        assert_eq!(n, 1);
        assert!(save(&s, json!({"id": "../evil", "modifiedAt": 1}), false, "{}").is_err());
    }
}
