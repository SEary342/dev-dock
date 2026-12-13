use std::{
    fs,
    path::{Component, Path},
};

use serde_json::Value;

#[tauri::command]
pub fn validate_operation(operation: Value, context_path: String) -> Result<(), String> {
    let source = operation
        .get("source")
        .and_then(Value::as_str)
        .ok_or_else(|| "Operation is missing a source".to_string())?;

    match source {
        "local-project" => validate_local_project_operation(&operation, Path::new(&context_path)),
        "ad-hoc" => validate_ad_hoc_operation(&operation),
        "script-library" | "discovered" => Ok(()),
        _ => Err(format!("Unsupported operation source: {source}")),
    }
}

fn validate_local_project_operation(operation: &Value, context_path: &Path) -> Result<(), String> {
    let relative_path = operation
        .get("projectScriptPath")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|path| !path.is_empty())
        .ok_or_else(|| "Local project operation is missing a script path".to_string())?;
    let relative_path = Path::new(relative_path);
    if relative_path.is_absolute()
        || relative_path
            .components()
            .any(|component| matches!(component, Component::ParentDir | Component::RootDir))
    {
        return Err(format!(
            "Local project script path must remain inside the repository: {relative_path:?}"
        ));
    }

    let context_path = context_path.canonicalize().map_err(|error| {
        format!(
            "Could not resolve working context {}: {error}",
            context_path.display()
        )
    })?;
    let script_path = context_path.join(relative_path);
    let script_path = script_path.canonicalize().map_err(|error| {
        format!(
            "Local project script does not exist at {}: {error}",
            script_path.display()
        )
    })?;
    if !script_path.starts_with(&context_path) {
        return Err(format!(
            "Local project script resolves outside the repository: {}",
            script_path.display()
        ));
    }
    if !script_path.is_file() {
        return Err(format!(
            "Local project script is not a file: {}",
            script_path.display()
        ));
    }

    #[cfg(unix)]
    {
        use std::os::unix::fs::PermissionsExt;
        if fs::metadata(&script_path)
            .map_err(|error| format!("Could not inspect script permissions: {error}"))?
            .permissions()
            .mode()
            & 0o111
            == 0
        {
            return Err(format!(
                "Local project script is not executable: {}",
                script_path.display()
            ));
        }
    }

    Ok(())
}

fn validate_ad_hoc_operation(operation: &Value) -> Result<(), String> {
    let kind = operation
        .get("adHocKind")
        .and_then(Value::as_str)
        .ok_or_else(|| "Ad hoc operation is missing a kind".to_string())?;
    if !matches!(kind, "command" | "python" | "shell") {
        return Err(format!("Unsupported ad hoc operation kind: {kind}"));
    }

    let command = operation
        .get("adHocCommand")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|command| !command.is_empty())
        .ok_or_else(|| "Ad hoc operation is missing a command".to_string())?;
    if kind == "command" && command.contains('\n') {
        return Err("Ad hoc command operations must contain a single command".to_string());
    }

    Ok(())
}

#[cfg(test)]
mod tests {
    use std::{
        fs,
        path::PathBuf,
        sync::atomic::{AtomicUsize, Ordering},
    };

    use super::*;

    static NEXT_TEST_DIRECTORY: AtomicUsize = AtomicUsize::new(0);

    fn test_directory() -> PathBuf {
        let sequence = NEXT_TEST_DIRECTORY.fetch_add(1, Ordering::Relaxed);
        let path = std::env::temp_dir().join(format!(
            "dev-dock-operation-validation-{}-{sequence}",
            std::process::id()
        ));
        fs::create_dir_all(&path).unwrap();
        path
    }

    #[test]
    fn validates_local_project_script_inside_context() {
        let context = test_directory();
        let script = context.join("scripts/check.sh");
        fs::create_dir_all(script.parent().unwrap()).unwrap();
        fs::write(&script, "#!/bin/sh\n").unwrap();
        #[cfg(unix)]
        {
            use std::os::unix::fs::PermissionsExt;
            fs::set_permissions(&script, fs::Permissions::from_mode(0o755)).unwrap();
        }

        let operation = serde_json::json!({
            "source": "local-project",
            "projectScriptPath": "scripts/check.sh"
        });

        assert!(validate_operation(operation, context.to_string_lossy().into_owned()).is_ok());

        fs::remove_dir_all(context).unwrap();
    }

    #[test]
    fn rejects_local_project_script_outside_context() {
        let context = test_directory();
        let operation = serde_json::json!({
            "source": "local-project",
            "projectScriptPath": "../outside.sh"
        });

        assert!(validate_operation(operation, context.to_string_lossy().into_owned()).is_err());

        fs::remove_dir_all(context).unwrap();
    }

    #[test]
    fn validates_ad_hoc_operations() {
        assert!(validate_operation(
            serde_json::json!({"source":"ad-hoc","adHocKind":"python","adHocCommand":"print('ok')"}),
            "/tmp".to_string()
        )
        .is_ok());
        assert!(validate_operation(
            serde_json::json!({"source":"ad-hoc","adHocKind":"command","adHocCommand":"echo one\necho two"}),
            "/tmp".to_string()
        )
        .is_err());
    }
}
