use std::{path::PathBuf, process::Command};
#[cfg(any(target_os = "linux", target_os = "windows"))]
use std::process::Stdio;
use tauri::Manager;

#[tauri::command]
pub fn open_repository_in_vscode(app: tauri::AppHandle, path: String) -> Result<(), String> {
    let path = if path == "~" {
        app.path()
            .home_dir()
            .map_err(|error| format!("Could not resolve home directory: {error}"))?
    } else if let Some(relative_path) = path
        .strip_prefix("~/")
        .or_else(|| path.strip_prefix("~\\"))
    {
        app.path()
            .home_dir()
            .map_err(|error| format!("Could not resolve home directory: {error}"))?
            .join(relative_path)
    } else {
        PathBuf::from(path)
    };

    if !path.is_absolute() {
        return Err(format!("Repository path must be absolute: {}", path.display()));
    }
    if !path.is_dir() {
        return Err(format!("Repository directory does not exist: {}", path.display()));
    }

    #[cfg(target_os = "macos")]
    {
        let output = Command::new("open")
            .arg("-a")
            .arg("Visual Studio Code")
            .arg(&path)
            .output()
            .map_err(|error| format!("Could not launch macOS `open`: {error}"))?;
        if !output.status.success() {
            let details = String::from_utf8_lossy(&output.stderr);
            return Err(format!(
                "Could not open {} in Visual Studio Code: {}",
                path.display(),
                details.trim()
            ));
        }
        return Ok(());
    }

    #[cfg(any(target_os = "linux", target_os = "windows"))]
    {
        Command::new("code")
            .arg(&path)
            .stdin(Stdio::null())
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .map_err(|error| format!("Could not launch VS Code using `code`: {error}"))?;
        return Ok(());
    }

    #[cfg(not(any(target_os = "macos", target_os = "linux", target_os = "windows")))]
    {
        Err("Opening repositories in VS Code is only supported on desktop.".to_string())
    }
}
