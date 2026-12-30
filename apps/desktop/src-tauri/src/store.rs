use crate::access::{canonical, is_inside};
use crate::error::{fail, Result};
use rusqlite::{params, Connection, OptionalExtension};
use std::path::{Path, PathBuf};
use std::sync::{Mutex, MutexGuard};

/// SQLite index plus the folders the app owns.
pub struct Store {
    db: Mutex<Connection>,
    pub media_dir: PathBuf,
    pub default_projects_dir: PathBuf,
}

impl Store {
    pub fn open(root: &Path) -> Result<Self> {
        let media_dir = root.join("media");
        let default_projects_dir = root.join("projects");
        std::fs::create_dir_all(&media_dir)?;
        std::fs::create_dir_all(&default_projects_dir)?;
        let db = Connection::open(root.join("library.db"))?;
        db.pragma_update(None, "journal_mode", "WAL")?;
        db.execute_batch(
            "CREATE TABLE IF NOT EXISTS projects (id TEXT PRIMARY KEY, path TEXT NOT NULL, summary TEXT NOT NULL, thumbnail TEXT, modified INTEGER NOT NULL);
             CREATE TABLE IF NOT EXISTS snapshots (project TEXT NOT NULL, saved INTEGER NOT NULL, json TEXT NOT NULL, PRIMARY KEY (project, saved));
             CREATE TABLE IF NOT EXISTS settings (key TEXT PRIMARY KEY, value TEXT NOT NULL);
             CREATE TABLE IF NOT EXISTS grants (path TEXT NOT NULL, mode TEXT NOT NULL, PRIMARY KEY (path, mode));",
        )?;
        // Permission to write an export lasts for one run of the app.
        db.execute("DELETE FROM grants WHERE mode = 'write'", [])?;
        Ok(Self { db: Mutex::new(db), media_dir, default_projects_dir })
    }

    pub fn db(&self) -> MutexGuard<'_, Connection> {
        self.db.lock().unwrap_or_else(|e| e.into_inner())
    }

    pub fn grant(&self, path: &Path, mode: &str) -> Result<()> {
        self.db().execute("INSERT OR IGNORE INTO grants VALUES (?1, ?2)", params![path.to_string_lossy(), mode])?;
        Ok(())
    }

    fn granted(&self, path: &Path, mode: &str) -> Result<bool> {
        let hit: Option<i64> = self
            .db()
            .query_row("SELECT 1 FROM grants WHERE path = ?1 AND mode = ?2", params![path.to_string_lossy(), mode], |r| r.get(0))
            .optional()?;
        Ok(hit.is_some())
    }

    pub fn readable(&self, locator: &str) -> Result<PathBuf> {
        let path = canonical(Path::new(locator))?;
        if is_inside(&self.media_dir, &path) || self.granted(&path, "read")? { Ok(path) } else { fail("This file was not opened by you, so the editor may not read it.") }
    }

    /// Export targets may not exist yet, so they are matched exactly as the dialog returned them.
    pub fn exportable(&self, locator: &str) -> Result<PathBuf> {
        let path = PathBuf::from(locator);
        if self.granted(&path, "write")? { Ok(path) } else { fail("Choose where to save this file first.") }
    }

    pub fn owned(&self, locator: &str) -> Option<PathBuf> {
        let path = canonical(Path::new(locator)).ok()?;
        is_inside(&self.media_dir, &path).then_some(path)
    }

    pub fn setting(&self, key: &str) -> Result<Option<String>> {
        Ok(self.db().query_row("SELECT value FROM settings WHERE key = ?1", [key], |r| r.get(0)).optional()?)
    }
    pub fn set_setting(&self, key: &str, value: &str) -> Result<()> {
        self.db().execute("INSERT INTO settings VALUES (?1, ?2) ON CONFLICT(key) DO UPDATE SET value = ?2", params![key, value])?;
        Ok(())
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn only_granted_or_owned_files_are_readable() {
        let d = tempfile::tempdir().unwrap();
        let s = Store::open(&d.path().join("app")).unwrap();
        let outside = d.path().join("private.mp4");
        std::fs::write(&outside, b"x").unwrap();
        let locator = outside.to_string_lossy().to_string();
        assert!(s.readable(&locator).is_err());
        s.grant(&canonical(&outside).unwrap(), "read").unwrap();
        assert!(s.readable(&locator).is_ok());
        assert!(s.exportable(&locator).is_err());
        assert!(s.owned(&locator).is_none());
        let own = s.media_dir.join("a.mp4");
        std::fs::write(&own, b"x").unwrap();
        assert!(s.readable(&own.to_string_lossy()).is_ok());
        assert!(s.owned(&own.to_string_lossy()).is_some());
    }

    #[test]
    fn write_grants_expire_on_restart() {
        let d = tempfile::tempdir().unwrap();
        Store::open(d.path()).unwrap().grant(Path::new("out.mp4"), "write").unwrap();
        assert!(Store::open(d.path()).unwrap().exportable("out.mp4").is_err());
    }
}
