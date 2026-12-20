use std::fs;
use std::path::{Path, PathBuf};
use tauri_plugin_opener::OpenerExt;

fn home_dir_from_env() -> Option<PathBuf> {
    std::env::var_os("HOME")
        .or_else(|| std::env::var_os("USERPROFILE"))
        .map(PathBuf::from)
}

fn expand_tilde_with_home(raw: &str, home: Option<&Path>) -> Result<PathBuf, String> {
    if raw == "~" {
        let home = home.ok_or_else(|| "Could not determine home directory".to_string())?;
        return Ok(home.to_path_buf());
    }
    if let Some(rest) = raw.strip_prefix("~/") {
        let home = home.ok_or_else(|| "Could not determine home directory".to_string())?;
        return Ok(home.join(rest));
    }
    Ok(PathBuf::from(raw))
}

fn expand_tilde(raw: &str) -> Result<PathBuf, String> {
    let home = home_dir_from_env();
    expand_tilde_with_home(raw, home.as_deref())
}

fn ensure_target_exists(target: &Path, create_if_missing: bool) -> Result<(), String> {
    if target.exists() {
        return Ok(());
    }
    if !create_if_missing {
        return Err(format!("Path does not exist: {}", target.display()));
    }

    let dir_to_create = if target.extension().is_some() {
        target.parent().unwrap_or(Path::new("."))
    } else {
        target
    };

    fs::create_dir_all(dir_to_create).map_err(|e| e.to_string())
}

#[tauri::command]
pub fn reveal_in_file_manager(
    app: tauri::AppHandle,
    path: String,
    create_if_missing: Option<bool>,
) -> Result<(), String> {
    let target = expand_tilde(&path)?;
    let should_create = create_if_missing.unwrap_or(true);
    ensure_target_exists(&target, should_create)?;

    let opener = app.opener();
    let target_str = target.to_string_lossy();

    if target.is_dir() {
        opener
            .open_path(target_str.as_ref(), None::<&str>)
            .map_err(|e| e.to_string())
    } else {
        opener
            .reveal_item_in_dir(target_str.as_ref())
            .map_err(|e| e.to_string())
    }
}

#[cfg(test)]
mod tests {
    use super::*;
    use std::time::{SystemTime, UNIX_EPOCH};

    fn unique_temp_dir(name: &str) -> PathBuf {
        let nanos = SystemTime::now()
            .duration_since(UNIX_EPOCH)
            .expect("clock before epoch")
            .as_nanos();
        let dir = std::env::temp_dir().join(format!(
            "devdock_test_{name}_{}_{nanos}",
            std::process::id()
        ));
        fs::create_dir_all(&dir).expect("create temp test root");
        dir
    }

    #[test]
    fn expand_tilde_handles_home_and_subpaths() {
        let home = Path::new("/Users/tester");

        assert_eq!(
            expand_tilde_with_home("~", Some(home)).unwrap(),
            PathBuf::from("/Users/tester")
        );
        assert_eq!(
            expand_tilde_with_home("~/.config/devdock/scripts", Some(home)).unwrap(),
            PathBuf::from("/Users/tester/.config/devdock/scripts")
        );
        assert_eq!(
            expand_tilde_with_home("/var/tmp/scripts", Some(home)).unwrap(),
            PathBuf::from("/var/tmp/scripts")
        );
    }

    #[test]
    fn expand_tilde_errors_when_home_missing() {
        let err = expand_tilde_with_home("~/.config/devdock", None).unwrap_err();
        assert!(err.contains("home directory"));
    }

    #[test]
    fn ensure_target_creates_dir_when_enabled() {
        let root = unique_temp_dir("create_dir");
        let target = root.join("devdock/scripts");

        ensure_target_exists(&target, true).unwrap();
        assert!(target.is_dir());

        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn ensure_target_creates_parent_for_file_path_without_creating_file() {
        let root = unique_temp_dir("file_parent");
        let target = root.join("devdock/scripts/deploy.sh");

        ensure_target_exists(&target, true).unwrap();
        assert!(root.join("devdock/scripts").is_dir());
        assert!(!target.exists());

        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn ensure_target_errors_when_creation_disabled() {
        let root = unique_temp_dir("no_create");
        let target = root.join("missing/dir");

        let err = ensure_target_exists(&target, false).unwrap_err();
        assert!(err.contains("Path does not exist"));
        assert!(!target.exists());

        let _ = fs::remove_dir_all(root);
    }

    #[test]
    fn ensure_target_is_noop_when_already_present() {
        let root = unique_temp_dir("existing");
        let target = root.join("existing_dir");
        fs::create_dir_all(&target).unwrap();

        ensure_target_exists(&target, false).unwrap();
        assert!(target.is_dir());

        let _ = fs::remove_dir_all(root);
    }
}
