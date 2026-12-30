//! Decides which files the web view may touch.
//!
//! A path is readable only if the app created it or the user picked it in a
//! system dialog. It is writable only if it is app-owned or was picked for export.
use crate::error::{fail, Result};
use std::path::{Component, Path, PathBuf};

/// Resolves links and `..`, so a grant cannot be escaped through either.
pub fn canonical(path: &Path) -> Result<PathBuf> {
    Ok(std::fs::canonicalize(path)?)
}

pub fn is_inside(root: &Path, path: &Path) -> bool {
    match (canonical(root), canonical(path)) {
        (Ok(r), Ok(p)) => p.starts_with(r) && p != root,
        _ => false,
    }
}

/// Turns a display name into a safe file extension.
pub fn safe_extension(name: &str) -> String {
    let ext: String = Path::new(name)
        .extension()
        .and_then(|e| e.to_str())
        .unwrap_or("bin")
        .chars()
        .filter(char::is_ascii_alphanumeric)
        .take(10)
        .collect::<String>()
        .to_ascii_lowercase();
    if ext.is_empty() { "bin".into() } else { ext }
}

/// Ids become file names, so only plain ones are accepted.
pub fn check_id(id: &str) -> Result<&str> {
    let plain = !id.is_empty() && id.len() <= 128 && id.chars().all(|c| c.is_ascii_alphanumeric() || c == '-');
    let single = Path::new(id).components().all(|c| matches!(c, Component::Normal(_)));
    if plain && single { Ok(id) } else { fail("Invalid identifier.") }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn rejects_traversal_in_ids() {
        assert!(check_id("3f2a-99").is_ok());
        for bad in ["", "..", "../x", "a/b", "a\\b", "C:", "a.b"] {
            assert!(check_id(bad).is_err(), "{bad}");
        }
    }

    #[test]
    fn extensions_are_sanitized() {
        assert_eq!(safe_extension("clip.MP4"), "mp4");
        assert_eq!(safe_extension("x.m/../p"), "bin");
        assert_eq!(safe_extension("noext"), "bin");
    }

    #[test]
    fn inside_check_resolves_dots() {
        let d = tempfile::tempdir().unwrap();
        let root = d.path().join("media");
        std::fs::create_dir(&root).unwrap();
        std::fs::write(root.join("a"), b"x").unwrap();
        std::fs::write(d.path().join("secret"), b"x").unwrap();
        assert!(is_inside(&root, &root.join("a")));
        assert!(!is_inside(&root, &root.join("../secret")));
    }
}
