use std::{
    collections::HashMap,
    fs,
    hash::{Hash, Hasher},
    path::{Component, Path, PathBuf},
};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use tauri::Manager;

use crate::config::{config_path, load_config_from_path, save_config_to_path};

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct LibraryScript {
    pub id: String,
    pub name: String,
    pub relative_path: String,
    pub runtime: ScriptRuntime,
    pub description: String,
    pub dependencies: Vec<String>,
    #[serde(default)]
    pub args: Vec<ScriptArgument>,
    #[serde(flatten)]
    pub unknown: Map<String, Value>,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub enum ScriptRuntime {
    #[serde(rename = "uv")]
    Uv,
    #[serde(rename = "bash")]
    Bash,
    #[serde(rename = "node")]
    Node,
}

#[derive(Clone, Debug, Deserialize, PartialEq, Eq, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ScriptArgument {
    pub key: String,
    pub label: String,
    pub flag: String,
    #[serde(rename = "type")]
    pub argument_type: String,
    pub default_value: Value,
    #[serde(default)]
    pub description: Option<String>,
    #[serde(default)]
    pub options: Vec<String>,
    #[serde(default)]
    pub provider_name: Option<String>,
    #[serde(default)]
    pub placeholder: Option<String>,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct ScriptMetadata {
    #[serde(default)]
    description: Option<String>,
    #[serde(default)]
    dependencies: Vec<String>,
    #[serde(default)]
    args: Vec<ScriptArgument>,
}

#[tauri::command]
pub fn list_library_scripts<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    script_library_path: String,
) -> Result<Vec<LibraryScript>, String> {
    let root = resolve_library_root(&app, &script_library_path)?;
    let config = load_config_from_path(&config_path(&app)?)?;
    let mut scripts_by_id = HashMap::new();

    for script in config.library_scripts {
        let script: LibraryScript = serde_json::from_value(script)
            .map_err(|error| format!("Could not parse saved library script: {error}"))?;
        scripts_by_id.insert(script.id.clone(), script);
    }

    if root.is_dir() {
        for script in scan_library_root(&root)? {
            scripts_by_id.entry(script.id.clone()).or_insert(script);
        }
    }

    let mut scripts = scripts_by_id.into_values().collect::<Vec<_>>();
    scripts.sort_by(|left, right| left.relative_path.cmp(&right.relative_path));
    Ok(scripts)
}

#[tauri::command]
pub fn create_library_script<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    script: LibraryScript,
) -> Result<LibraryScript, String> {
    let root = resolve_library_root(&app, &script_library_path(&app)?)?;
    let relative_path = validate_relative_script_path(&script.relative_path)?;
    let script_path = root.join(&relative_path);
    if script_path.exists() {
        return Err(format!(
            "Library script already exists: {}",
            script_path.display()
        ));
    }

    let parent = script_path
        .parent()
        .ok_or_else(|| format!("Script path has no parent: {}", script_path.display()))?;
    fs::create_dir_all(parent).map_err(|error| {
        format!(
            "Could not create script directory {}: {error}",
            parent.display()
        )
    })?;
    fs::write(&script_path, script_template(&script.runtime))
        .map_err(|error| format!("Could not create script {}: {error}", script_path.display()))?;

    let metadata_path = metadata_path(&script_path);
    let metadata = ScriptMetadata {
        description: Some(script.description.clone()),
        dependencies: script.dependencies.clone(),
        args: script.args.clone(),
    };
    let metadata_contents = serde_json::to_string_pretty(&metadata)
        .map_err(|error| format!("Could not serialize script metadata: {error}"))?;
    fs::write(&metadata_path, format!("{metadata_contents}\n")).map_err(|error| {
        format!(
            "Could not write metadata {}: {error}",
            metadata_path.display()
        )
    })?;

    let path = config_path(&app)?;
    let mut config = load_config_from_path(&path)?;
    config.library_scripts.push(
        serde_json::to_value(&script)
            .map_err(|error| format!("Could not serialize library script: {error}"))?,
    );
    save_config_to_path(&path, &config)?;

    Ok(script)
}

fn script_library_path<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Result<String, String> {
    let config = load_config_from_path(&config_path(app)?)?;
    Ok(config.global_settings.script_library_path)
}

pub(crate) fn resolve_library_root<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    configured_path: &str,
) -> Result<PathBuf, String> {
    let root = if configured_path == "~" {
        app.path()
            .home_dir()
            .map_err(|error| format!("Could not resolve home directory: {error}"))?
    } else if let Some(relative_path) = configured_path
        .strip_prefix("~/")
        .or_else(|| configured_path.strip_prefix("~\\"))
    {
        app.path()
            .home_dir()
            .map_err(|error| format!("Could not resolve home directory: {error}"))?
            .join(relative_path)
    } else {
        PathBuf::from(configured_path)
    };

    if !root.is_absolute() {
        return Err(format!(
            "Script library path must be absolute: {}",
            root.display()
        ));
    }
    Ok(root)
}

fn scan_library_root(root: &Path) -> Result<Vec<LibraryScript>, String> {
    let mut scripts = Vec::new();
    for entry in walkdir(root)? {
        let path = entry;
        if !path.is_file() || is_metadata_file(&path) {
            continue;
        }
        let Some(runtime) = runtime_for_path(&path) else {
            continue;
        };
        let relative_path = path
            .strip_prefix(root)
            .map_err(|error| format!("Could not resolve library script path: {error}"))?
            .to_string_lossy()
            .replace('\\', "/");
        let metadata = read_metadata(&path)?;
        let name = path
            .file_name()
            .map(|name| name.to_string_lossy().into_owned())
            .unwrap_or_else(|| relative_path.clone());

        scripts.push(LibraryScript {
            id: stable_script_id(&relative_path),
            name,
            relative_path,
            runtime,
            description: metadata
                .description
                .unwrap_or_else(|| "Script discovered from the centralized library.".to_string()),
            dependencies: metadata.dependencies,
            args: metadata.args,
            unknown: Map::new(),
        });
    }
    Ok(scripts)
}

fn walkdir(root: &Path) -> Result<Vec<PathBuf>, String> {
    let mut paths = Vec::new();
    let mut directories = vec![root.to_path_buf()];
    while let Some(directory) = directories.pop() {
        let entries = fs::read_dir(&directory)
            .map_err(|error| format!("Could not read {}: {error}", directory.display()))?;
        for entry in entries {
            let entry = entry.map_err(|error| {
                format!(
                    "Could not read an entry in {}: {error}",
                    directory.display()
                )
            })?;
            let path = entry.path();
            if path.is_dir() {
                directories.push(path);
            } else {
                paths.push(path);
            }
        }
    }
    Ok(paths)
}

fn runtime_for_path(path: &Path) -> Option<ScriptRuntime> {
    match path.extension()?.to_str()? {
        "py" => Some(ScriptRuntime::Uv),
        "sh" | "bash" => Some(ScriptRuntime::Bash),
        "js" | "mjs" | "cjs" => Some(ScriptRuntime::Node),
        _ => None,
    }
}

fn is_metadata_file(path: &Path) -> bool {
    path.file_name()
        .and_then(|name| name.to_str())
        .is_some_and(|name| name == "metadata.json" || name.ends_with(".metadata.json"))
}

fn read_metadata(script_path: &Path) -> Result<ScriptMetadata, String> {
    let path = metadata_path(script_path);
    if !path.is_file() {
        return Ok(ScriptMetadata::default());
    }
    let contents = fs::read_to_string(&path)
        .map_err(|error| format!("Could not read {}: {error}", path.display()))?;
    serde_json::from_str(&contents)
        .map_err(|error| format!("Could not parse {}: {error}", path.display()))
}

fn metadata_path(script_path: &Path) -> PathBuf {
    script_path.with_file_name(format!(
        "{}.metadata.json",
        script_path
            .file_name()
            .and_then(|name| name.to_str())
            .unwrap_or("script")
    ))
}

fn validate_relative_script_path(relative_path: &str) -> Result<PathBuf, String> {
    let path = Path::new(relative_path);
    if path.is_absolute()
        || path
            .components()
            .any(|component| matches!(component, Component::ParentDir | Component::RootDir))
    {
        return Err(format!(
            "Script path must be relative to the library root: {relative_path}"
        ));
    }
    if path.components().next().is_none() {
        return Err("Script path cannot be empty".to_string());
    }
    Ok(path.to_path_buf())
}

fn script_template(runtime: &ScriptRuntime) -> &'static str {
    match runtime {
        ScriptRuntime::Uv => "#!/usr/bin/env -S uv run\n",
        ScriptRuntime::Bash => "#!/usr/bin/env bash\nset -euo pipefail\n",
        ScriptRuntime::Node => "#!/usr/bin/env node\n",
    }
}

fn stable_script_id(relative_path: &str) -> String {
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    relative_path.hash(&mut hasher);
    format!("script-{:016x}", hasher.finish())
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicUsize, Ordering};

    use super::*;

    static NEXT_TEST_DIRECTORY: AtomicUsize = AtomicUsize::new(0);

    fn test_directory() -> PathBuf {
        let sequence = NEXT_TEST_DIRECTORY.fetch_add(1, Ordering::Relaxed);
        let path = std::env::temp_dir().join(format!(
            "dev-dock-library-scripts-{}-{sequence}",
            std::process::id()
        ));
        fs::create_dir_all(&path).unwrap();
        path
    }

    #[test]
    fn scans_supported_scripts_and_metadata() {
        let root = test_directory();
        fs::create_dir_all(root.join("quality")).unwrap();
        fs::write(root.join("quality/check.py"), "#!/usr/bin/env python\n").unwrap();
        fs::write(
            root.join("quality/check.py.metadata.json"),
            r#"{"description":"Run checks","dependencies":["rich"],"args":[]}"#,
        )
        .unwrap();
        fs::write(root.join("README.md"), "ignored").unwrap();

        let scripts = scan_library_root(&root).unwrap();

        assert_eq!(scripts.len(), 1);
        assert_eq!(scripts[0].runtime, ScriptRuntime::Uv);
        assert_eq!(scripts[0].description, "Run checks");
        assert_eq!(scripts[0].dependencies, vec!["rich"]);

        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn rejects_unsafe_relative_paths() {
        assert!(validate_relative_script_path("../outside.py").is_err());
        assert!(validate_relative_script_path("/tmp/outside.py").is_err());
    }
}
