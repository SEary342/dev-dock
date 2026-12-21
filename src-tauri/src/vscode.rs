#[cfg(any(target_os = "macos", target_os = "linux", target_os = "windows"))]
use std::process::Stdio;
use std::{
    path::{Path, PathBuf},
    process::Command,
};
use tauri::Manager;

#[tauri::command]
pub fn open_repository_in_vscode<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    path: String,
) -> Result<(), String> {
    open_repository_in_vscode_with(app, path, launch_vscode)
}

fn open_repository_in_vscode_with<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    path: String,
    launch: impl FnOnce(&Path) -> Result<(), String>,
) -> Result<(), String> {
    let home = if path == "~" || path.starts_with("~/") || path.starts_with("~\\") {
        Some(
            app.path()
                .home_dir()
                .map_err(|error| format!("Could not resolve home directory: {error}"))?,
        )
    } else {
        None
    };
    let path = resolve_repository_path(&path, home.as_deref());
    validate_repository_path(&path)?;
    launch(&path)
}

fn resolve_repository_path(path: &str, home: Option<&Path>) -> PathBuf {
    if path == "~" {
        home.map(Path::to_path_buf)
            .unwrap_or_else(|| PathBuf::from(path))
    } else if let Some(relative_path) = path.strip_prefix("~/").or_else(|| path.strip_prefix("~\\"))
    {
        home.map(|home| home.join(relative_path))
            .unwrap_or_else(|| PathBuf::from(path))
    } else {
        PathBuf::from(path)
    }
}

fn validate_repository_path(path: &Path) -> Result<(), String> {
    if !path.is_absolute() {
        return Err(format!(
            "Repository path must be absolute: {}",
            path.display()
        ));
    }
    if !path.is_dir() {
        return Err(format!(
            "Repository directory does not exist: {}",
            path.display()
        ));
    }

    Ok(())
}

#[cfg(target_os = "macos")]
const MACOS_VSCODE_CLI: &str =
    "/Applications/Visual Studio Code.app/Contents/Resources/app/bin/code";

#[cfg(any(target_os = "macos", target_os = "linux", target_os = "windows", test))]
fn vscode_cli_args(path: &Path) -> [&std::ffi::OsStr; 2] {
    [std::ffi::OsStr::new("-n"), path.as_os_str()]
}

fn launch_vscode(path: &Path) -> Result<(), String> {
    #[cfg(target_os = "macos")]
    let program = if Path::new(MACOS_VSCODE_CLI).is_file() {
        MACOS_VSCODE_CLI
    } else {
        "code"
    };

    #[cfg(any(target_os = "linux", target_os = "windows"))]
    let program = "code";

    #[cfg(any(target_os = "macos", target_os = "linux", target_os = "windows"))]
    {
        Command::new(program)
            .args(vscode_cli_args(path))
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|error| format!("Could not launch VS Code using `{program}`: {error}"))?;
        return Ok(());
    }

    #[cfg(not(any(target_os = "macos", target_os = "linux", target_os = "windows")))]
    {
        Err("Opening repositories in VS Code is only supported on desktop.".to_string())
    }
}

#[cfg(test)]
mod tests {
    use std::{
        fs,
        sync::atomic::{AtomicUsize, Ordering},
    };

    use super::*;

    static NEXT_TEST_DIRECTORY: AtomicUsize = AtomicUsize::new(0);

    fn test_directory() -> PathBuf {
        let sequence = NEXT_TEST_DIRECTORY.fetch_add(1, Ordering::Relaxed);
        let path =
            std::env::temp_dir().join(format!("dev-dock-vscode-{}-{sequence}", std::process::id()));
        fs::create_dir_all(&path).unwrap();
        path
    }

    #[test]
    fn resolves_home_directory_paths() {
        let home = Path::new("/Users/example");

        assert_eq!(
            resolve_repository_path("~", Some(home)),
            PathBuf::from("/Users/example")
        );
        assert_eq!(
            resolve_repository_path("~/Code/project", Some(home)),
            PathBuf::from("/Users/example/Code/project")
        );
        assert_eq!(
            resolve_repository_path("~\\Code\\project", Some(home)),
            home.join("Code\\project")
        );
    }

    #[test]
    fn preserves_absolute_paths() {
        assert_eq!(
            resolve_repository_path("/tmp/project", None),
            PathBuf::from("/tmp/project")
        );
    }

    #[test]
    fn rejects_relative_repository_paths() {
        assert!(validate_repository_path(Path::new("project")).is_err());
    }

    #[test]
    fn rejects_missing_repository_paths() {
        let missing =
            std::env::temp_dir().join(format!("dev-dock-vscode-missing-{}", std::process::id()));

        assert!(validate_repository_path(&missing).is_err());
    }

    #[test]
    fn launches_vscode_for_a_valid_repository() {
        let app = tauri::test::mock_app();
        let repository = test_directory();
        let launched_path = std::sync::Mutex::new(None);

        open_repository_in_vscode_with(
            app.handle().clone(),
            repository.to_string_lossy().into_owned(),
            |path| {
                *launched_path.lock().unwrap() = Some(path.to_path_buf());
                Ok(())
            },
        )
        .unwrap();

        assert_eq!(
            launched_path.lock().unwrap().as_deref(),
            Some(repository.as_path())
        );

        fs::remove_dir_all(repository).unwrap();
    }

    #[test]
    fn does_not_launch_vscode_for_an_invalid_repository() {
        let app = tauri::test::mock_app();
        let missing =
            std::env::temp_dir().join(format!("dev-dock-vscode-missing-{}", std::process::id()));
        let launched = std::sync::atomic::AtomicBool::new(false);

        let result = open_repository_in_vscode_with(
            app.handle().clone(),
            missing.to_string_lossy().into_owned(),
            |_| {
                launched.store(true, Ordering::Relaxed);
                Ok(())
            },
        );

        assert!(result.is_err());
        assert!(!launched.load(Ordering::Relaxed));
    }

    #[test]
    fn propagates_launcher_errors() {
        let app = tauri::test::mock_app();
        let repository = test_directory();

        let result = open_repository_in_vscode_with(
            app.handle().clone(),
            repository.to_string_lossy().into_owned(),
            |_| Err("launch failed".to_string()),
        );

        assert_eq!(result, Err("launch failed".to_string()));

        fs::remove_dir_all(repository).unwrap();
    }

    #[test]
    fn passes_new_window_flag_to_vscode_cli() {
        let path = Path::new("/tmp/project");

        assert_eq!(
            vscode_cli_args(path),
            [
                std::ffi::OsStr::new("-n"),
                std::ffi::OsStr::new("/tmp/project"),
            ]
        );
    }
}
