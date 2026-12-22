use std::{
    collections::BTreeMap,
    fs,
    path::{Path, PathBuf},
    process::Command,
    sync::{Arc, Mutex},
};

use ignore::WalkBuilder;
use serde::{Deserialize, Serialize};
use tauri::Manager;

const DISCOVERY_CACHE_VERSION: u32 = 1;
const DISCOVERY_CACHE_FILE_NAME: &str = "discovery-cache.json";

const PRUNED_DIRECTORY_NAMES: &[&str] = &[
    ".cache",
    ".git",
    ".mypy_cache",
    ".next",
    ".nox",
    ".pytest_cache",
    ".ruff_cache",
    ".svelte-kit",
    ".tox",
    ".turbo",
    ".venv",
    "__pycache__",
    "build",
    "coverage",
    "dist",
    "node_modules",
    "site-packages",
    "target",
    "vendor",
    "venv",
];

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Repo {
    pub path: String,
    pub name: String,
    pub branch: String,
    pub common_git_dir: String,
    pub is_worktree: bool,
    pub repo_types: Vec<String>,
    pub file_types: BTreeMap<String, f64>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct RepoDetails {
    pub repo_types: Vec<String>,
    pub file_types: BTreeMap<String, f64>,
}

#[derive(Clone, Debug, Default, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
struct DiscoveryCache {
    version: u32,
    #[serde(default)]
    roots: BTreeMap<String, Vec<Repo>>,
    #[serde(default)]
    details: BTreeMap<String, RepoDetails>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RepositoryGitMetadata {
    pub branch: String,
    pub common_git_dir: String,
    pub is_worktree: bool,
}

#[tauri::command]
pub fn discover_repositories<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    root: String,
) -> Result<Vec<Repo>, String> {
    let home = app
        .path()
        .home_dir()
        .map_err(|error| format!("Could not resolve home directory: {error}"))?;
    let resolved_root = resolve_discovery_root(&root, &home)?;
    let mut repositories = discover_fast(&resolved_root)?;

    if let Ok(cache_path) = discovery_cache_path(&app) {
        let mut cache = load_discovery_cache(&cache_path);
        for repo in &mut repositories {
            if let Some(details) = cache.details.get(&repo.path) {
                repo.repo_types = details.repo_types.clone();
                repo.file_types = details.file_types.clone();
            }
        }
        cache.roots.insert(
            resolved_root.to_string_lossy().into_owned(),
            repositories.clone(),
        );
        let _ = save_discovery_cache(&cache_path, &cache);
    }

    Ok(repositories)
}

#[tauri::command]
pub fn load_cached_repositories<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    roots: Vec<String>,
) -> Result<Vec<Repo>, String> {
    let home = app
        .path()
        .home_dir()
        .map_err(|error| format!("Could not resolve home directory: {error}"))?;
    let cache_path = discovery_cache_path(&app)?;
    let cache = load_discovery_cache(&cache_path);

    let mut by_path = BTreeMap::<String, Repo>::new();
    for raw_root in roots {
        let Ok(resolved_root) = resolve_discovery_root(&raw_root, &home) else {
            continue;
        };
        let key = resolved_root.to_string_lossy().into_owned();
        let Some(cached_repos) = cache.roots.get(&key) else {
            continue;
        };
        for repo in cached_repos {
            if !Path::new(&repo.path).is_dir() {
                continue;
            }
            let mut hydrated = repo.clone();
            if let Some(details) = cache.details.get(&hydrated.path) {
                hydrated.repo_types = details.repo_types.clone();
                hydrated.file_types = details.file_types.clone();
            }
            by_path.insert(hydrated.path.clone(), hydrated);
        }
    }

    Ok(by_path.into_values().collect())
}

#[tauri::command]
pub fn inspect_repository_details<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    path: String,
) -> Result<RepoDetails, String> {
    let repo_path = PathBuf::from(&path);
    if !repo_path.is_dir() {
        return Err(format!(
            "Repository directory does not exist: {}",
            repo_path.display()
        ));
    }

    let (repo_types, file_types) = std::thread::scope(|scope| {
        let types_handle = scope.spawn(|| categorize_repository(&repo_path));
        let files_handle = scope.spawn(|| categorize_files(&repo_path));
        (
            types_handle
                .join()
                .expect("repository type inspection panicked"),
            files_handle
                .join()
                .expect("repository file inspection panicked"),
        )
    });

    let details = RepoDetails {
        repo_types,
        file_types,
    };

    if let Ok(cache_path) = discovery_cache_path(&app) {
        let mut cache = load_discovery_cache(&cache_path);
        cache.details.insert(path.clone(), details.clone());
        for repos in cache.roots.values_mut() {
            for repo in repos.iter_mut() {
                if repo.path == path {
                    repo.repo_types = details.repo_types.clone();
                    repo.file_types = details.file_types.clone();
                }
            }
        }
        let _ = save_discovery_cache(&cache_path, &cache);
    }

    Ok(details)
}

#[tauri::command]
pub fn refresh_repository_git(path: String) -> Result<RepositoryGitMetadata, String> {
    let path = PathBuf::from(path);
    if !path.is_dir() {
        return Err(format!(
            "Repository directory does not exist: {}",
            path.display()
        ));
    }

    let metadata = read_git_metadata(&path)?;
    Ok(RepositoryGitMetadata {
        branch: metadata.branch,
        common_git_dir: metadata.common_git_dir,
        is_worktree: metadata.is_worktree,
    })
}

fn resolve_discovery_root(root: &str, home: &Path) -> Result<PathBuf, String> {
    let root = if root == "~" {
        home.to_path_buf()
    } else if let Some(relative_path) = root.strip_prefix("~/").or_else(|| root.strip_prefix("~\\"))
    {
        home.join(relative_path)
    } else {
        PathBuf::from(root)
    };

    if !root.is_absolute() {
        return Err(format!(
            "Repository discovery root must be absolute: {}",
            root.display()
        ));
    }

    Ok(root)
}

pub fn discover(root: &Path) -> Result<Vec<Repo>, String> {
    discover_with_details(root, true)
}

pub fn discover_fast(root: &Path) -> Result<Vec<Repo>, String> {
    discover_with_details(root, false)
}

fn discover_with_details(root: &Path, include_details: bool) -> Result<Vec<Repo>, String> {
    if !root.is_dir() {
        return Err(format!(
            "Repository discovery root does not exist: {}",
            root.display()
        ));
    }

    build_repositories(find_git_repos(root), include_details)
}

fn discovery_cache_path<R: tauri::Runtime>(app: &tauri::AppHandle<R>) -> Result<PathBuf, String> {
    let cache_dir = app
        .path()
        .app_cache_dir()
        .or_else(|_| app.path().app_config_dir())
        .map_err(|error| format!("Could not resolve cache directory: {error}"))?;
    Ok(cache_dir.join(DISCOVERY_CACHE_FILE_NAME))
}

fn load_discovery_cache(path: &Path) -> DiscoveryCache {
    let Ok(contents) = fs::read_to_string(path) else {
        return DiscoveryCache {
            version: DISCOVERY_CACHE_VERSION,
            ..Default::default()
        };
    };

    match serde_json::from_str::<DiscoveryCache>(&contents) {
        Ok(cache) if cache.version == DISCOVERY_CACHE_VERSION => cache,
        _ => DiscoveryCache {
            version: DISCOVERY_CACHE_VERSION,
            ..Default::default()
        },
    }
}

fn save_discovery_cache(path: &Path, cache: &DiscoveryCache) -> Result<(), String> {
    if let Some(parent) = path.parent() {
        fs::create_dir_all(parent).map_err(|error| {
            format!(
                "Could not create discovery cache directory {}: {error}",
                parent.display()
            )
        })?;
    }

    let serialized = serde_json::to_string(cache)
        .map_err(|error| format!("Could not serialize discovery cache: {error}"))?;
    fs::write(path, serialized).map_err(|error| {
        format!(
            "Could not write discovery cache {}: {error}",
            path.display()
        )
    })
}

pub fn find_git_repos(root: &Path) -> Vec<PathBuf> {
    let repositories = Arc::new(Mutex::new(Vec::new()));
    let walker = WalkBuilder::new(root)
        .hidden(true)
        .git_ignore(false)
        .filter_entry(|entry| {
            !entry
                .file_type()
                .is_some_and(|file_type| file_type.is_dir())
                || !PRUNED_DIRECTORY_NAMES.contains(&entry.file_name().to_string_lossy().as_ref())
        })
        .build_parallel();

    let repositories_clone = Arc::clone(&repositories);
    walker.run(move || {
        let repositories = Arc::clone(&repositories_clone);
        Box::new(move |result| {
            let Ok(entry) = result else {
                return ignore::WalkState::Continue;
            };

            if entry
                .file_type()
                .is_some_and(|file_type| file_type.is_dir())
                && entry.path().join(".git").exists()
            {
                repositories
                    .lock()
                    .expect("repository discovery mutex poisoned")
                    .push(entry.path().to_path_buf());
                return ignore::WalkState::Skip;
            }

            ignore::WalkState::Continue
        })
    });

    Arc::try_unwrap(repositories)
        .expect("repository discovery workers still hold a reference")
        .into_inner()
        .expect("repository discovery mutex poisoned")
}

fn build_repositories(paths: Vec<PathBuf>, include_details: bool) -> Result<Vec<Repo>, String> {
    if paths.is_empty() {
        return Ok(Vec::new());
    }

    let worker_count = std::thread::available_parallelism()
        .map(|count| count.get().min(8))
        .unwrap_or(4)
        .min(paths.len());

    let queue = Mutex::new(paths.into_iter());
    let results = Mutex::new(Vec::new());

    std::thread::scope(|scope| {
        for _ in 0..worker_count {
            scope.spawn(|| {
                loop {
                    let next_path = {
                        let mut guard = queue.lock().expect("repository queue mutex poisoned");
                        guard.next()
                    };
                    let Some(path) = next_path else {
                        break;
                    };
                    let repo = build_repository_with_details(path, include_details);
                    results
                        .lock()
                        .expect("repository results mutex poisoned")
                        .push(repo);
                }
            });
        }
    });

    let mut repositories = results
        .into_inner()
        .expect("repository results mutex poisoned")
        .into_iter()
        .collect::<Result<Vec<_>, _>>()?;
    repositories.sort_by(|left, right| left.path.cmp(&right.path));
    Ok(repositories)
}

#[cfg_attr(not(test), allow(dead_code))]
fn build_repository(path: PathBuf) -> Result<Repo, String> {
    build_repository_with_details(path, true)
}

fn build_repository_with_details(path: PathBuf, include_details: bool) -> Result<Repo, String> {
    let name = repository_name(&path);
    let git_metadata = read_git_metadata(&path)?;
    let (repo_types, file_types) = if include_details {
        (categorize_repository(&path), categorize_files(&path))
    } else {
        (Vec::new(), BTreeMap::new())
    };

    Ok(Repo {
        path: path.to_string_lossy().into_owned(),
        name,
        branch: git_metadata.branch,
        common_git_dir: git_metadata.common_git_dir,
        is_worktree: git_metadata.is_worktree,
        repo_types,
        file_types,
    })
}

struct GitMetadata {
    branch: String,
    common_git_dir: String,
    is_worktree: bool,
}

fn try_read_git_metadata_fast(repo_path: &Path) -> Option<GitMetadata> {
    let dot_git = repo_path.join(".git");
    if !dot_git.is_dir() || dot_git.join("commondir").exists() {
        return None;
    }

    let head = fs::read_to_string(dot_git.join("HEAD")).ok()?;
    let branch = head.trim().strip_prefix("ref: refs/heads/")?.trim();
    if branch.is_empty() {
        return None;
    }

    let common_git_dir = fs::canonicalize(&dot_git).ok()?;
    Some(GitMetadata {
        branch: branch.to_string(),
        common_git_dir: common_git_dir.to_string_lossy().into_owned(),
        is_worktree: false,
    })
}

fn read_git_metadata(repo_path: &Path) -> Result<GitMetadata, String> {
    if let Some(fast) = try_read_git_metadata_fast(repo_path) {
        return Ok(fast);
    }

    let git_dir = git_path(repo_path, &["rev-parse", "--git-dir"])?;
    let common_git_dir = git_path(repo_path, &["rev-parse", "--git-common-dir"])?;
    let branch = match git_output(repo_path, &["symbolic-ref", "--quiet", "--short", "HEAD"]) {
        Ok(branch) => branch,
        Err(_) => {
            let commit = git_output(repo_path, &["rev-parse", "--short", "HEAD"])?;
            format!("detached @ {commit}")
        }
    };

    Ok(GitMetadata {
        branch,
        common_git_dir: common_git_dir.to_string_lossy().into_owned(),
        is_worktree: git_dir != common_git_dir,
    })
}

fn git_path(repo_path: &Path, args: &[&str]) -> Result<PathBuf, String> {
    let output = git_output(repo_path, args)?;
    let path = PathBuf::from(output);
    let path = if path.is_absolute() {
        path
    } else {
        repo_path.join(path)
    };
    fs::canonicalize(&path).map_err(|error| {
        format!(
            "Could not resolve Git directory {}: {error}",
            path.display()
        )
    })
}

fn git_output(repo_path: &Path, args: &[&str]) -> Result<String, String> {
    let output = Command::new("git")
        .arg("-C")
        .arg(repo_path)
        .args(args)
        .output()
        .map_err(|error| format!("Could not run git in {}: {error}", repo_path.display()))?;

    if !output.status.success() {
        let details = String::from_utf8_lossy(&output.stderr);
        return Err(format!(
            "Git command failed in {}: {}",
            repo_path.display(),
            details.trim()
        ));
    }

    Ok(String::from_utf8_lossy(&output.stdout).trim().to_string())
}

fn repository_name(path: &Path) -> String {
    path.file_name()
        .map(|name| name.to_string_lossy().into_owned())
        .unwrap_or_else(|| path.to_string_lossy().into_owned())
}

fn categorize_repository(repo_path: &Path) -> Vec<String> {
    let markers = [
        ("Cargo.toml", "Rust"),
        ("package.json", "Node"),
        ("go.mod", "Go"),
        ("pyproject.toml", "Python"),
        ("requirements.txt", "Python"),
        ("setup.py", "Python"),
        ("pom.xml", "Java"),
        ("build.gradle", "Java"),
        ("settings.gradle", "Java"),
        ("build.gradle.kts", "Kotlin"),
        ("settings.gradle.kts", "Kotlin"),
        ("gradlew", "Java"),
    ];

    let mut found_categories = std::collections::BTreeSet::new();
    let walker = WalkBuilder::new(repo_path)
        .hidden(true)
        .git_ignore(false)
        .filter_entry(|entry| {
            !entry
                .file_type()
                .is_some_and(|file_type| file_type.is_dir())
                || !PRUNED_DIRECTORY_NAMES.contains(&entry.file_name().to_string_lossy().as_ref())
        })
        .build();

    for entry in walker.flatten() {
        let Some(file_name) = entry.file_name().to_str() else {
            continue;
        };
        let Some(category) = markers
            .iter()
            .find_map(|(marker, category)| (*marker == file_name).then_some(*category))
        else {
            continue;
        };

        found_categories.insert(category);
    }

    let mut categories = Vec::new();
    for (_, category) in markers {
        if found_categories.contains(category)
            && !categories.iter().any(|existing| existing == category)
        {
            categories.push(category.to_string());
        }
    }

    if categories.is_empty() {
        categories.push("Other".to_string());
    }

    categories
}

fn categorize_files(repo_path: &Path) -> BTreeMap<String, f64> {
    let mut counts = BTreeMap::<String, usize>::new();
    let walker = WalkBuilder::new(repo_path)
        .hidden(false)
        .git_ignore(true)
        .filter_entry(|entry| {
            !entry
                .file_type()
                .is_some_and(|file_type| file_type.is_dir())
                || !PRUNED_DIRECTORY_NAMES.contains(&entry.file_name().to_string_lossy().as_ref())
        })
        .build();

    for entry in walker.flatten() {
        if !entry
            .file_type()
            .is_some_and(|file_type| file_type.is_file())
        {
            continue;
        }

        let file_type = file_type_for_path(entry.path());
        *counts.entry(file_type.to_string()).or_default() += 1;
    }

    let total = counts.values().sum::<usize>();
    if total == 0 {
        return BTreeMap::new();
    }

    counts
        .into_iter()
        .map(|(file_type, count)| {
            let percentage = (count as f64 / total as f64 * 100.0 * 10.0).round() / 10.0;
            (file_type, percentage)
        })
        .collect()
}

fn file_type_for_path(path: &Path) -> &'static str {
    let file_name = path
        .file_name()
        .map(|name| name.to_string_lossy())
        .unwrap_or_default();

    match file_name.as_ref() {
        "Dockerfile" => "Docker",
        "Makefile" | "makefile" => "Make",
        "Justfile" | "justfile" => "Just",
        "build.gradle" | "settings.gradle" => "Groovy",
        ".gitignore" => "Git Ignore",
        ".python-version" => "Python Configuration",
        "LICENSE" => "Text",
        _ => match path.extension().and_then(|extension| extension.to_str()) {
            Some("rs") => "Rust",
            Some("ts" | "tsx") => "TypeScript",
            Some("js" | "jsx" | "mjs" | "cjs") => "JavaScript",
            Some("py") => "Python",
            Some("go") => "Go",
            Some("html" | "htm") => "HTML",
            Some("css" | "scss" | "sass" | "less") => "CSS",
            Some("json") => "JSON",
            Some("toml") => "TOML",
            Some("lock") => "Lockfile",
            Some("yaml" | "yml") => "YAML",
            Some("md" | "mdx") => "Markdown",
            Some("sh" | "bash" | "zsh") => "Shell",
            Some("sql") => "SQL",
            Some("xml") => "XML",
            Some("java") => "Java",
            Some("kt" | "kts") => "Kotlin",
            Some("groovy" | "gvy" | "gy") => "Groovy",
            Some("swift") => "Swift",
            Some("c" | "h") => "C",
            Some("cpp" | "cc" | "cxx" | "hpp") => "C++",
            Some("cs") => "C#",
            Some("rb") => "Ruby",
            Some("php") => "PHP",
            _ => "Other",
        },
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
        let path = std::env::temp_dir().join(format!(
            "dev-dock-repositories-{}-{sequence}",
            std::process::id()
        ));
        fs::create_dir_all(&path).unwrap();
        path
    }

    #[test]
    fn categorizes_multiple_languages_without_duplicates() {
        let repo = test_directory();
        fs::create_dir_all(repo.join("src-tauri")).unwrap();
        fs::write(repo.join("src-tauri/Cargo.toml"), "").unwrap();
        fs::write(repo.join("package.json"), "{}").unwrap();
        fs::write(repo.join("pyproject.toml"), "").unwrap();
        fs::write(repo.join("requirements.txt"), "").unwrap();
        fs::write(repo.join("pom.xml"), "").unwrap();
        fs::write(repo.join("build.gradle.kts"), "").unwrap();
        fs::write(repo.join("settings.gradle"), "").unwrap();

        let categories = categorize_repository(&repo);

        assert_eq!(categories, vec!["Rust", "Node", "Python", "Java", "Kotlin"]);

        fs::remove_dir_all(repo).unwrap();
    }

    #[test]
    fn respects_gitignore_when_counting_file_types() {
        let repo = test_directory();
        run_git(&repo, &["init", "--quiet"]);
        fs::write(repo.join(".gitignore"), "generated/\n").unwrap();
        fs::create_dir_all(repo.join("generated")).unwrap();
        fs::write(repo.join("generated/output.js"), "").unwrap();
        fs::write(repo.join("main.py"), "").unwrap();

        let file_types = categorize_files(&repo);

        assert_eq!(file_types.get("Python"), Some(&50.0));
        assert_eq!(file_types.get("Git Ignore"), Some(&50.0));
        assert_eq!(file_types.len(), 2);

        fs::remove_dir_all(repo).unwrap();
    }

    #[test]
    fn categorizes_repositories_without_known_markers_as_other() {
        let repo = test_directory();

        assert_eq!(categorize_repository(&repo), vec!["Other"]);

        fs::remove_dir_all(repo).unwrap();
    }

    #[test]
    fn discovers_repository_metadata() {
        let repo = test_directory();
        fs::write(repo.join("Cargo.toml"), "").unwrap();
        fs::write(repo.join("main.rs"), "").unwrap();
        run_git(&repo, &["init", "--quiet"]);
        run_git(&repo, &["checkout", "--quiet", "-b", "feature/test"]);

        let repository = build_repository(repo.clone()).unwrap();

        assert_eq!(repository.path, repo.to_string_lossy());
        assert_eq!(repository.name, repo.file_name().unwrap().to_string_lossy());
        assert_eq!(repository.branch, "feature/test");
        assert_eq!(
            repository.common_git_dir,
            repo.join(".git").canonicalize().unwrap().to_string_lossy()
        );
        assert!(!repository.is_worktree);
        assert_eq!(repository.repo_types, vec!["Rust"]);
        assert_eq!(repository.file_types.get("Rust"), Some(&50.0));
        assert_eq!(repository.file_types.get("TOML"), Some(&50.0));

        fs::remove_dir_all(repo).unwrap();
    }

    #[test]
    fn repository_name_falls_back_to_the_full_path() {
        assert_eq!(repository_name(Path::new("/")), "/");
    }

    #[test]
    fn rejects_missing_discovery_roots() {
        let missing = std::env::temp_dir().join(format!("dev-dock-missing-{}", std::process::id()));

        assert!(discover(&missing).is_err());
    }

    #[test]
    fn returns_empty_results_for_a_root_without_repositories() {
        let root = test_directory();

        assert!(discover(&root).unwrap().is_empty());

        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn discovers_repositories_through_the_tauri_command() {
        let app = tauri::test::mock_app();
        let root = test_directory();

        let repositories =
            discover_repositories(app.handle().clone(), root.to_string_lossy().into_owned())
                .unwrap();

        assert!(repositories.is_empty());

        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn refreshes_repository_git_metadata() {
        let repo = test_directory();
        run_git(&repo, &["init", "--quiet"]);
        run_git(&repo, &["checkout", "--quiet", "-b", "before"]);

        let before = refresh_repository_git(repo.to_string_lossy().into_owned()).unwrap();
        run_git(&repo, &["checkout", "--quiet", "-b", "after"]);
        let after = refresh_repository_git(repo.to_string_lossy().into_owned()).unwrap();

        assert_eq!(before.branch, "before");
        assert_eq!(after.branch, "after");
        assert!(!after.is_worktree);

        fs::remove_dir_all(repo).unwrap();
    }

    #[test]
    fn resolves_discovery_roots() {
        let home = Path::new("/Users/example");

        assert_eq!(
            resolve_discovery_root("~", home).unwrap(),
            PathBuf::from("/Users/example")
        );
        assert_eq!(
            resolve_discovery_root("~/Code", home).unwrap(),
            PathBuf::from("/Users/example/Code")
        );
        assert_eq!(
            resolve_discovery_root("~\\Code", home).unwrap(),
            PathBuf::from("/Users/example/Code")
        );
        assert_eq!(
            resolve_discovery_root("/tmp/Code", home).unwrap(),
            PathBuf::from("/tmp/Code")
        );
        assert!(resolve_discovery_root("relative", home).is_err());
    }

    #[test]
    fn discovers_git_repositories() {
        let root = test_directory();
        let repo = root.join("example");
        fs::create_dir_all(&repo).unwrap();
        fs::write(repo.join(".git"), "gitdir: ../common.git").unwrap();

        let repositories = find_git_repos(&root);

        assert_eq!(repositories, vec![repo.clone()]);

        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn discovers_linked_worktree_metadata() {
        let root = test_directory();
        let repo = root.join("main");
        let worktree = root.join("feature");
        fs::create_dir_all(&repo).unwrap();
        run_git(&repo, &["init", "--quiet"]);
        run_git(&repo, &["checkout", "--quiet", "-b", "main"]);
        run_git(&repo, &["config", "user.email", "test@example.com"]);
        run_git(&repo, &["config", "user.name", "Test User"]);
        run_git(&repo, &["config", "commit.gpgsign", "false"]);
        fs::write(repo.join("README.md"), "test").unwrap();
        run_git(&repo, &["add", "README.md"]);
        run_git(&repo, &["commit", "--quiet", "-m", "Initial commit"]);
        run_git(
            &repo,
            &[
                "worktree",
                "add",
                "--quiet",
                "-b",
                "feature/test",
                worktree.to_str().unwrap(),
            ],
        );

        let repositories = discover(&root).unwrap();
        let worktree_repository = repositories
            .iter()
            .find(|repository| repository.path == worktree.to_string_lossy())
            .unwrap();

        assert_eq!(worktree_repository.branch, "feature/test");
        assert!(worktree_repository.is_worktree);
        assert_eq!(
            worktree_repository.common_git_dir,
            repo.join(".git").canonicalize().unwrap().to_string_lossy()
        );

        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn calculates_file_type_percentages() {
        let repo = test_directory();
        fs::write(repo.join("main.rs"), "").unwrap();
        fs::write(repo.join("index.ts"), "").unwrap();
        fs::write(repo.join("README.md"), "").unwrap();
        fs::write(repo.join("data.bin"), "").unwrap();

        let file_types = categorize_files(&repo);

        assert_eq!(file_types.get("Rust"), Some(&25.0));
        assert_eq!(file_types.get("TypeScript"), Some(&25.0));
        assert_eq!(file_types.get("Markdown"), Some(&25.0));
        assert_eq!(file_types.get("Other"), Some(&25.0));

        fs::remove_dir_all(repo).unwrap();
    }

    #[test]
    fn categorizes_supported_file_types() {
        let cases = [
            ("Dockerfile", "Docker"),
            ("Makefile", "Make"),
            ("makefile", "Make"),
            ("Justfile", "Just"),
            ("justfile", "Just"),
            (".gitignore", "Git Ignore"),
            (".python-version", "Python Configuration"),
            ("LICENSE", "Text"),
            ("main.rs", "Rust"),
            ("main.ts", "TypeScript"),
            ("main.tsx", "TypeScript"),
            ("main.js", "JavaScript"),
            ("main.jsx", "JavaScript"),
            ("main.mjs", "JavaScript"),
            ("main.cjs", "JavaScript"),
            ("main.py", "Python"),
            ("main.go", "Go"),
            ("index.html", "HTML"),
            ("index.htm", "HTML"),
            ("styles.css", "CSS"),
            ("styles.scss", "CSS"),
            ("styles.sass", "CSS"),
            ("styles.less", "CSS"),
            ("config.json", "JSON"),
            ("config.toml", "TOML"),
            ("uv.lock", "Lockfile"),
            ("config.yaml", "YAML"),
            ("config.yml", "YAML"),
            ("README.md", "Markdown"),
            ("README.mdx", "Markdown"),
            ("run.sh", "Shell"),
            ("run.bash", "Shell"),
            ("run.zsh", "Shell"),
            ("schema.sql", "SQL"),
            ("data.xml", "XML"),
            ("Main.java", "Java"),
            ("Main.kt", "Kotlin"),
            ("Main.kts", "Kotlin"),
            ("build.gradle", "Groovy"),
            ("build.gvy", "Groovy"),
            ("script.gy", "Groovy"),
            ("Main.swift", "Swift"),
            ("main.c", "C"),
            ("main.h", "C"),
            ("main.cpp", "C++"),
            ("main.cc", "C++"),
            ("main.cxx", "C++"),
            ("main.hpp", "C++"),
            ("Main.cs", "C#"),
            ("main.rb", "Ruby"),
            ("main.php", "PHP"),
            ("data.bin", "Other"),
        ];

        for (file_name, expected) in cases {
            assert_eq!(
                file_type_for_path(Path::new(file_name)),
                expected,
                "{file_name}"
            );
        }
    }

    #[test]
    fn returns_empty_file_type_counts_for_an_empty_repository() {
        let repo = test_directory();

        assert!(categorize_files(&repo).is_empty());

        fs::remove_dir_all(repo).unwrap();
    }

    #[test]
    fn excludes_heavy_directories_from_file_counts() {
        let repo = test_directory();
        fs::create_dir_all(repo.join("node_modules/package")).unwrap();
        fs::create_dir_all(repo.join(".venv/lib")).unwrap();
        fs::create_dir_all(repo.join(".nox/tests")).unwrap();
        fs::create_dir_all(repo.join(".ruff_cache")).unwrap();
        fs::create_dir_all(repo.join("target/debug")).unwrap();
        fs::write(repo.join("main.rs"), "").unwrap();
        fs::write(repo.join("node_modules/package/index.js"), "").unwrap();
        fs::write(repo.join(".venv/lib/site.py"), "").unwrap();
        fs::write(repo.join(".nox/tests/python"), "").unwrap();
        fs::write(repo.join(".ruff_cache/cache"), "").unwrap();
        fs::write(repo.join("target/debug/output"), "").unwrap();

        let file_types = categorize_files(&repo);

        assert_eq!(file_types.get("Rust"), Some(&100.0));
        assert_eq!(file_types.len(), 1);

        fs::remove_dir_all(repo).unwrap();
    }

    #[test]
    fn fast_discovery_defers_repo_details_and_reads_head_directly() {
        let root = test_directory();
        let repo = root.join("alpha");
        fs::create_dir_all(&repo).unwrap();
        fs::write(repo.join("Cargo.toml"), "").unwrap();
        fs::write(repo.join("main.rs"), "").unwrap();
        run_git(&repo, &["init", "--quiet"]);
        run_git(&repo, &["checkout", "--quiet", "-b", "feature/fast"]);

        let repositories = discover_fast(&root).unwrap();

        assert_eq!(repositories.len(), 1);
        assert_eq!(repositories[0].branch, "feature/fast");
        assert!(!repositories[0].is_worktree);
        assert!(repositories[0].repo_types.is_empty());
        assert!(repositories[0].file_types.is_empty());

        fs::remove_dir_all(root).unwrap();
    }

    #[test]
    fn caches_fast_discovery_and_jit_repository_details() {
        let app = tauri::test::mock_app();
        let root = test_directory();
        let repo = root.join("cached-repo");
        fs::create_dir_all(&repo).unwrap();
        fs::write(repo.join("package.json"), "{}").unwrap();
        fs::write(repo.join("index.ts"), "").unwrap();
        run_git(&repo, &["init", "--quiet"]);
        run_git(&repo, &["checkout", "--quiet", "-b", "main"]);

        let root_str = root.to_string_lossy().into_owned();
        let repo_str = repo.to_string_lossy().into_owned();

        // Cold discovery returns empty details.
        let initial = discover_repositories(app.handle().clone(), root_str.clone()).unwrap();
        assert_eq!(initial.len(), 1);
        assert!(initial[0].repo_types.is_empty());

        // JIT inspection computes details and updates the cache.
        let details = inspect_repository_details(app.handle().clone(), repo_str.clone()).unwrap();
        assert_eq!(details.repo_types, vec!["Node"]);
        assert_eq!(details.file_types.get("TypeScript"), Some(&50.0));

        // Cached load and subsequent discovery both include the cached details.
        let cached =
            load_cached_repositories(app.handle().clone(), vec![root_str.clone()]).unwrap();
        assert_eq!(cached.len(), 1);
        assert_eq!(cached[0].repo_types, vec!["Node"]);

        let refreshed = discover_repositories(app.handle().clone(), root_str).unwrap();
        assert_eq!(refreshed[0].repo_types, vec!["Node"]);
        assert_eq!(refreshed[0].file_types.get("JSON"), Some(&50.0));

        fs::remove_dir_all(root).unwrap();
    }

    fn run_git(repo: &Path, args: &[&str]) {
        let output = Command::new("git")
            .arg("-C")
            .arg(repo)
            .args(args)
            .output()
            .unwrap();
        assert!(
            output.status.success(),
            "{}",
            String::from_utf8_lossy(&output.stderr)
        );
    }
}
