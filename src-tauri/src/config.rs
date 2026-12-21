use std::{
    collections::HashMap,
    fs,
    path::{Path, PathBuf},
    time::{SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use tauri::Manager;

const CONFIG_VERSION: u32 = 1;
const CONFIG_FILE_NAME: &str = "devdock.json";

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct GlobalSettings {
    pub discovery_folders: Vec<String>,
    pub script_library_path: String,
    pub uv_binary: String,
    pub scrollback_lines: u32,
    pub confirm_modifying_ops: bool,
    pub auto_expand_pty_on_run: bool,
    #[serde(flatten)]
    pub unknown: Map<String, Value>,
}

impl Default for GlobalSettings {
    fn default() -> Self {
        Self {
            discovery_folders: vec!["~/Code".to_string()],
            script_library_path: "~/.config/devdock/scripts".to_string(),
            uv_binary: "uv".to_string(),
            scrollback_lines: 5000,
            confirm_modifying_ops: true,
            auto_expand_pty_on_run: true,
            unknown: Map::new(),
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextGroup {
    pub id: String,
    pub name: String,
    #[serde(flatten)]
    pub unknown: Map<String, Value>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct ContextEnvironmentOverrides {
    pub context_id: String,
    pub variables: HashMap<String, String>,
    #[serde(flatten)]
    pub unknown: Map<String, Value>,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct WorkbenchConfig {
    pub version: u32,
    pub global_settings: GlobalSettings,
    pub groups: Vec<ContextGroup>,
    pub context_assignments: HashMap<String, String>,
    #[serde(default)]
    pub trusted_context_ids: Vec<String>,
    #[serde(default)]
    pub context_order: Vec<String>,
    pub operations: Vec<Value>,
    pub operation_presets: Vec<Value>,
    pub context_env_overrides: Vec<ContextEnvironmentOverrides>,
    pub library_scripts: Vec<Value>,
    #[serde(default)]
    pub recent_runs: Vec<Value>,
    #[serde(flatten)]
    pub unknown: Map<String, Value>,
}

impl Default for WorkbenchConfig {
    fn default() -> Self {
        Self {
            version: CONFIG_VERSION,
            global_settings: GlobalSettings::default(),
            groups: Vec::new(),
            context_assignments: HashMap::new(),
            trusted_context_ids: Vec::new(),
            context_order: Vec::new(),
            operations: Vec::new(),
            operation_presets: Vec::new(),
            context_env_overrides: Vec::new(),
            library_scripts: Vec::new(),
            recent_runs: Vec::new(),
            unknown: Map::new(),
        }
    }
}

#[tauri::command]
pub fn load_workbench_config<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
) -> Result<WorkbenchConfig, String> {
    load_config_from_path(&config_path(&app)?)
}

#[tauri::command]
pub fn save_global_settings<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    settings: GlobalSettings,
) -> Result<WorkbenchConfig, String> {
    let path = config_path(&app)?;
    let mut config = load_config_from_path(&path)?;
    config.global_settings = settings;
    save_config_to_path(&path, &config)?;
    Ok(config)
}

#[tauri::command]
pub fn create_group<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    name: String,
) -> Result<ContextGroup, String> {
    let path = config_path(&app)?;
    let mut config = load_config_from_path(&path)?;
    let name = name.trim();
    if name.is_empty() {
        return Err("Group name cannot be empty".to_string());
    }
    if config.groups.iter().any(|group| group.name == name) {
        return Err(format!("A group named \"{name}\" already exists"));
    }

    let group = ContextGroup {
        id: unique_group_id(),
        name: name.to_string(),
        unknown: Map::new(),
    };
    config.groups.push(group.clone());
    save_config_to_path(&path, &config)?;
    Ok(group)
}

#[tauri::command]
pub fn rename_group<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    group_id: String,
    name: String,
) -> Result<WorkbenchConfig, String> {
    let path = config_path(&app)?;
    let mut config = load_config_from_path(&path)?;
    let name = name.trim();
    if name.is_empty() {
        return Err("Group name cannot be empty".to_string());
    }
    let group = config
        .groups
        .iter_mut()
        .find(|group| group.id == group_id)
        .ok_or_else(|| format!("Unknown group: {group_id}"))?;
    group.name = name.to_string();
    save_config_to_path(&path, &config)?;
    Ok(config)
}

#[tauri::command]
pub fn delete_group<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    group_id: String,
) -> Result<WorkbenchConfig, String> {
    delete_group_from_path(&config_path(&app)?, &group_id)
}

#[tauri::command]
pub fn assign_context_group<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    context_id: String,
    group_id: String,
) -> Result<WorkbenchConfig, String> {
    assign_context_group_at_path(&config_path(&app)?, context_id, group_id)
}

#[tauri::command]
pub fn reorder_groups<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    group_ids: Vec<String>,
) -> Result<WorkbenchConfig, String> {
    reorder_groups_at_path(&config_path(&app)?, &group_ids)
}

#[tauri::command]
pub fn reorder_contexts<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    context_ids: Vec<String>,
) -> Result<WorkbenchConfig, String> {
    reorder_contexts_at_path(&config_path(&app)?, context_ids)
}

fn reorder_groups_at_path(path: &Path, group_ids: &[String]) -> Result<WorkbenchConfig, String> {
    let mut config = load_config_from_path(path)?;
    let mut remaining = std::mem::take(&mut config.groups);
    let mut reordered = Vec::with_capacity(remaining.len());

    for id in group_ids {
        if let Some(index) = remaining.iter().position(|group| &group.id == id) {
            reordered.push(remaining.remove(index));
        }
    }
    reordered.extend(remaining);
    config.groups = reordered;

    save_config_to_path(path, &config)?;
    Ok(config)
}

fn reorder_contexts_at_path(
    path: &Path,
    context_ids: Vec<String>,
) -> Result<WorkbenchConfig, String> {
    let mut config = load_config_from_path(path)?;
    let mut deduplicated = Vec::with_capacity(context_ids.len());
    for id in context_ids {
        if !deduplicated.contains(&id) {
            deduplicated.push(id);
        }
    }
    config.context_order = deduplicated;
    save_config_to_path(path, &config)?;
    Ok(config)
}

fn delete_group_from_path(path: &Path, group_id: &str) -> Result<WorkbenchConfig, String> {
    let mut config = load_config_from_path(path)?;
    let original_length = config.groups.len();
    config.groups.retain(|group| group.id != group_id);
    if config.groups.len() == original_length {
        return Err(format!("Unknown group: {group_id}"));
    }
    config
        .context_assignments
        .retain(|_, assigned_group| assigned_group != group_id);
    save_config_to_path(path, &config)?;
    Ok(config)
}

fn assign_context_group_at_path(
    path: &Path,
    context_id: String,
    group_id: String,
) -> Result<WorkbenchConfig, String> {
    let mut config = load_config_from_path(path)?;

    if group_id.is_empty() {
        config.context_assignments.remove(&context_id);
    } else {
        if !config.groups.iter().any(|group| group.id == group_id) {
            return Err(format!("Unknown group: {group_id}"));
        }

        config.context_assignments.insert(context_id, group_id);
    }

    save_config_to_path(path, &config)?;
    Ok(config)
}

#[tauri::command]
pub fn set_context_trusted<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    context_id: String,
    trusted: bool,
) -> Result<WorkbenchConfig, String> {
    let path = config_path(&app)?;
    let mut config = load_config_from_path(&path)?;
    config.trusted_context_ids.retain(|id| id != &context_id);
    if trusted {
        config.trusted_context_ids.push(context_id);
    }
    save_config_to_path(&path, &config)?;
    Ok(config)
}

#[tauri::command]
pub fn register_operation<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    operation: Value,
) -> Result<WorkbenchConfig, String> {
    let operation_id = operation
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(|| "Operation is missing a string id".to_string())?
        .to_string();
    let path = config_path(&app)?;
    let mut config = load_config_from_path(&path)?;
    if let Some(existing) = config
        .operations
        .iter_mut()
        .find(|existing| existing.get("id").and_then(Value::as_str) == Some(&operation_id))
    {
        *existing = operation;
    } else {
        config.operations.push(operation);
    }
    save_config_to_path(&path, &config)?;
    Ok(config)
}

#[tauri::command]
pub fn remove_operation<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    operation_id: String,
) -> Result<WorkbenchConfig, String> {
    let path = config_path(&app)?;
    let mut config = load_config_from_path(&path)?;
    config.operations.retain(|operation| {
        operation.get("id").and_then(Value::as_str) != Some(operation_id.as_str())
    });
    save_config_to_path(&path, &config)?;
    Ok(config)
}

#[tauri::command]
pub fn save_operation_preset<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    operation_id: String,
    preset: Value,
) -> Result<WorkbenchConfig, String> {
    let preset_id = preset
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(|| "Operation preset is missing a string id".to_string())?
        .to_string();
    let path = config_path(&app)?;
    let mut config = load_config_from_path(&path)?;
    let mut stored_preset = preset;
    stored_preset
        .as_object_mut()
        .ok_or_else(|| "Operation preset must be an object".to_string())?
        .insert("operationId".to_string(), Value::String(operation_id));

    if let Some(existing) = config
        .operation_presets
        .iter_mut()
        .find(|existing| existing.get("id").and_then(Value::as_str) == Some(&preset_id))
    {
        *existing = stored_preset;
    } else {
        config.operation_presets.push(stored_preset);
    }
    save_config_to_path(&path, &config)?;
    Ok(config)
}

#[tauri::command]
pub fn save_context_env_overrides<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    context_id: String,
    variables: HashMap<String, String>,
) -> Result<WorkbenchConfig, String> {
    let path = config_path(&app)?;
    let mut config = load_config_from_path(&path)?;
    let override_entry = ContextEnvironmentOverrides {
        context_id: context_id.clone(),
        variables,
        unknown: Map::new(),
    };
    if let Some(existing) = config
        .context_env_overrides
        .iter_mut()
        .find(|entry| entry.context_id == context_id)
    {
        *existing = override_entry;
    } else {
        config.context_env_overrides.push(override_entry);
    }
    save_config_to_path(&path, &config)?;
    Ok(config)
}

#[tauri::command]
pub fn register_library_script<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    script: Value,
) -> Result<WorkbenchConfig, String> {
    let script_id = script
        .get("id")
        .and_then(Value::as_str)
        .ok_or_else(|| "Library script is missing a string id".to_string())?
        .to_string();
    let path = config_path(&app)?;
    let mut config = load_config_from_path(&path)?;
    if let Some(existing) = config
        .library_scripts
        .iter_mut()
        .find(|existing| existing.get("id").and_then(Value::as_str) == Some(&script_id))
    {
        *existing = script;
    } else {
        config.library_scripts.push(script);
    }
    save_config_to_path(&path, &config)?;
    Ok(config)
}

pub(crate) fn config_path<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Result<PathBuf, String> {
    app.path()
        .app_config_dir()
        .map(|path| path.join(CONFIG_FILE_NAME))
        .map_err(|error| format!("Could not resolve app config directory: {error}"))
}

pub(crate) fn load_config_from_path(path: &Path) -> Result<WorkbenchConfig, String> {
    if !path.exists() {
        return Ok(WorkbenchConfig::default());
    }

    let contents = fs::read_to_string(path)
        .map_err(|error| format!("Could not read config at {}: {error}", path.display()))?;
    let config: WorkbenchConfig = serde_json::from_str(&contents)
        .map_err(|error| format!("Could not parse config at {}: {error}", path.display()))?;
    if config.version != CONFIG_VERSION {
        return Err(format!(
            "Unsupported config version {} at {}; expected {CONFIG_VERSION}",
            config.version,
            path.display()
        ));
    }

    Ok(config)
}

pub(crate) fn save_config_to_path(path: &Path, config: &WorkbenchConfig) -> Result<(), String> {
    let parent = path
        .parent()
        .ok_or_else(|| format!("Config path has no parent: {}", path.display()))?;
    fs::create_dir_all(parent).map_err(|error| {
        format!(
            "Could not create config directory {}: {error}",
            parent.display()
        )
    })?;
    let contents = serde_json::to_string_pretty(config)
        .map_err(|error| format!("Could not serialize config: {error}"))?;
    fs::write(path, format!("{contents}\n"))
        .map_err(|error| format!("Could not write config at {}: {error}", path.display()))
}

fn unique_group_id() -> String {
    let timestamp = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default()
        .as_nanos();
    format!("group-{timestamp}")
}

#[cfg(test)]
mod tests {
    use std::sync::atomic::{AtomicUsize, Ordering};

    use super::*;

    static NEXT_TEST_DIRECTORY: AtomicUsize = AtomicUsize::new(0);

    fn test_config_path() -> PathBuf {
        let sequence = NEXT_TEST_DIRECTORY.fetch_add(1, Ordering::Relaxed);
        std::env::temp_dir().join(format!("dev-dock-config-{}-{sequence}", std::process::id()))
    }

    #[test]
    fn returns_defaults_when_config_does_not_exist() {
        let path = test_config_path();

        let config = load_config_from_path(&path).unwrap();

        assert_eq!(config.version, CONFIG_VERSION);
        assert_eq!(config.global_settings.discovery_folders, vec!["~/Code"]);
        assert!(config.trusted_context_ids.is_empty());
    }

    #[test]
    fn round_trips_trusted_context_ids() {
        let directory = test_config_path();
        fs::create_dir_all(&directory).unwrap();
        let path = directory.join(CONFIG_FILE_NAME);
        let mut config = WorkbenchConfig::default();
        config
            .trusted_context_ids
            .push("/Users/example/project".to_string());

        save_config_to_path(&path, &config).unwrap();
        let loaded = load_config_from_path(&path).unwrap();

        assert_eq!(
            loaded.trusted_context_ids,
            vec!["/Users/example/project".to_string()]
        );

        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn loads_existing_config_without_trusted_context_ids() {
        let directory = test_config_path();
        fs::create_dir_all(&directory).unwrap();
        let path = directory.join(CONFIG_FILE_NAME);
        let mut value = serde_json::to_value(WorkbenchConfig::default()).unwrap();
        value.as_object_mut().unwrap().remove("trustedContextIds");
        fs::write(&path, serde_json::to_string_pretty(&value).unwrap()).unwrap();

        let loaded = load_config_from_path(&path).unwrap();

        assert!(loaded.trusted_context_ids.is_empty());

        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn round_trips_config_and_preserves_unknown_fields() {
        let directory = test_config_path();
        fs::create_dir_all(&directory).unwrap();
        let path = directory.join(CONFIG_FILE_NAME);
        let mut config = WorkbenchConfig::default();
        config
            .unknown
            .insert("futureTopLevel".to_string(), Value::Bool(true));
        config.global_settings.unknown.insert(
            "futureSetting".to_string(),
            Value::String("preserved".to_string()),
        );

        save_config_to_path(&path, &config).unwrap();
        let loaded = load_config_from_path(&path).unwrap();

        assert_eq!(loaded.unknown["futureTopLevel"], Value::Bool(true));
        assert_eq!(
            loaded.global_settings.unknown["futureSetting"],
            Value::String("preserved".to_string())
        );

        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn rejects_unsupported_config_versions() {
        let directory = test_config_path();
        fs::create_dir_all(&directory).unwrap();
        let path = directory.join(CONFIG_FILE_NAME);
        let mut config = WorkbenchConfig::default();
        config.version = CONFIG_VERSION + 1;
        fs::write(&path, serde_json::to_string_pretty(&config).unwrap()).unwrap();

        assert!(load_config_from_path(&path).is_err());

        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn rejects_malformed_config() {
        let directory = test_config_path();
        fs::create_dir_all(&directory).unwrap();
        let path = directory.join(CONFIG_FILE_NAME);
        fs::write(&path, "{invalid").unwrap();

        assert!(load_config_from_path(&path).is_err());

        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn round_trips_recent_runs() {
        let directory = test_config_path();
        fs::create_dir_all(&directory).unwrap();
        let path = directory.join(CONFIG_FILE_NAME);
        let mut config = WorkbenchConfig::default();
        config.recent_runs.push(serde_json::json!({
            "runId": "run-1",
            "status": {"status": "success", "exitCode": 0}
        }));

        save_config_to_path(&path, &config).unwrap();
        let loaded = load_config_from_path(&path).unwrap();

        assert_eq!(loaded.recent_runs[0]["runId"], "run-1");
        assert_eq!(loaded.recent_runs[0]["status"]["exitCode"], 0);

        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn default_config_has_no_preset_groups() {
        let config = WorkbenchConfig::default();

        assert!(config.groups.is_empty());
        assert!(config.context_assignments.is_empty());
    }

    #[test]
    fn deletes_last_group_and_clears_its_assignments() {
        let directory = test_config_path();
        fs::create_dir_all(&directory).unwrap();
        let path = directory.join(CONFIG_FILE_NAME);
        let mut config = WorkbenchConfig::default();
        config.groups.push(ContextGroup {
            id: "group-1".to_string(),
            name: "Core".to_string(),
            unknown: Map::new(),
        });
        config
            .context_assignments
            .insert("/Users/example/repo".to_string(), "group-1".to_string());
        save_config_to_path(&path, &config).unwrap();

        let updated = delete_group_from_path(&path, "group-1").unwrap();

        assert!(updated.groups.is_empty());
        assert!(updated.context_assignments.is_empty());
        let reloaded = load_config_from_path(&path).unwrap();
        assert!(reloaded.groups.is_empty());
        assert!(reloaded.context_assignments.is_empty());

        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn unassigns_context_when_group_id_is_empty() {
        let directory = test_config_path();
        fs::create_dir_all(&directory).unwrap();
        let path = directory.join(CONFIG_FILE_NAME);
        let mut config = WorkbenchConfig::default();
        config.groups.push(ContextGroup {
            id: "group-1".to_string(),
            name: "Core".to_string(),
            unknown: Map::new(),
        });
        config
            .context_assignments
            .insert("/Users/example/repo".to_string(), "group-1".to_string());
        save_config_to_path(&path, &config).unwrap();

        let updated =
            assign_context_group_at_path(&path, "/Users/example/repo".to_string(), String::new())
                .unwrap();

        assert!(updated.context_assignments.is_empty());
        let reloaded = load_config_from_path(&path).unwrap();
        assert!(reloaded.context_assignments.is_empty());

        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn rejects_unknown_non_empty_group_id() {
        let directory = test_config_path();
        fs::create_dir_all(&directory).unwrap();
        let path = directory.join(CONFIG_FILE_NAME);
        save_config_to_path(&path, &WorkbenchConfig::default()).unwrap();

        let error = assign_context_group_at_path(
            &path,
            "/Users/example/repo".to_string(),
            "missing".to_string(),
        )
        .unwrap_err();

        assert!(error.contains("Unknown group: missing"));
        let reloaded = load_config_from_path(&path).unwrap();
        assert!(reloaded.context_assignments.is_empty());

        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn reorders_groups_and_preserves_unlisted_groups() {
        let directory = test_config_path();
        fs::create_dir_all(&directory).unwrap();
        let path = directory.join(CONFIG_FILE_NAME);
        let mut config = WorkbenchConfig::default();
        for (id, name) in [("g1", "One"), ("g2", "Two"), ("g3", "Three")] {
            config.groups.push(ContextGroup {
                id: id.to_string(),
                name: name.to_string(),
                unknown: Map::new(),
            });
        }
        save_config_to_path(&path, &config).unwrap();

        let updated = reorder_groups_at_path(
            &path,
            &["g3".to_string(), "missing".to_string(), "g1".to_string()],
        )
        .unwrap();

        let ids: Vec<&str> = updated.groups.iter().map(|g| g.id.as_str()).collect();
        assert_eq!(ids, vec!["g3", "g1", "g2"]);

        fs::remove_dir_all(directory).unwrap();
    }

    #[test]
    fn persists_deduplicated_context_order() {
        let directory = test_config_path();
        fs::create_dir_all(&directory).unwrap();
        let path = directory.join(CONFIG_FILE_NAME);
        save_config_to_path(&path, &WorkbenchConfig::default()).unwrap();

        let updated = reorder_contexts_at_path(
            &path,
            vec![
                "/repo/b".to_string(),
                "/repo/a".to_string(),
                "/repo/b".to_string(),
            ],
        )
        .unwrap();

        assert_eq!(
            updated.context_order,
            vec!["/repo/b".to_string(), "/repo/a".to_string()]
        );
        let reloaded = load_config_from_path(&path).unwrap();
        assert_eq!(reloaded.context_order, updated.context_order);

        fs::remove_dir_all(directory).unwrap();
    }
}
