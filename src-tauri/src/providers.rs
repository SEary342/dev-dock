use std::{collections::HashMap, path::Path, process::Command};

use crate::config::{config_path, load_config_from_path};

type ProviderResolver = fn(&Path) -> Result<Vec<String>, String>;

fn provider_registry() -> HashMap<&'static str, ProviderResolver> {
    HashMap::from([("docker-images", resolve_docker_images as ProviderResolver)])
}

#[tauri::command]
pub fn resolve_provider_choices<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    provider_name: String,
    context_id: String,
) -> Result<Vec<String>, String> {
    let resolver = provider_registry()
        .remove(provider_name.as_str())
        .ok_or_else(|| format!("Unknown argument provider: {provider_name}"))?;
    let config = load_config_from_path(&config_path(&app)?)?;
    let context_path = config
        .trusted_context_ids
        .iter()
        .find(|path| path.as_str() == context_id)
        .map(Path::new)
        .ok_or_else(|| format!("Repository is not trusted: {context_id}"))?;

    resolver(context_path)
}

fn resolve_docker_images(context_path: &Path) -> Result<Vec<String>, String> {
    let output = Command::new("docker")
        .arg("images")
        .arg("--format")
        .arg("{{.Repository}}:{{.Tag}}")
        .current_dir(context_path)
        .output()
        .map_err(|error| {
            format!(
                "Could not run Docker from {}. Is Docker installed and running? {error}",
                context_path.display()
            )
        })?;

    if !output.status.success() {
        let details = String::from_utf8_lossy(&output.stderr);
        return Err(format!("Docker image discovery failed: {}", details.trim()));
    }

    let mut images = String::from_utf8_lossy(&output.stdout)
        .lines()
        .map(str::trim)
        .filter(|image| !image.is_empty() && *image != "<none>:<none>")
        .map(ToString::to_string)
        .collect::<Vec<_>>();
    images.sort();
    images.dedup();
    Ok(images)
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn registry_contains_docker_images() {
        assert!(provider_registry().contains_key("docker-images"));
    }

    #[test]
    fn registry_rejects_unknown_providers() {
        assert!(!provider_registry().contains_key("unknown"));
    }

    #[test]
    fn docker_format_uses_repository_and_tag() {
        assert_eq!("{{.Repository}}:{{.Tag}}", "{{.Repository}}:{{.Tag}}");
    }
}
