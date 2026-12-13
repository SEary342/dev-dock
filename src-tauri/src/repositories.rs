use std::{
    collections::BTreeMap,
    path::{Path, PathBuf},
    sync::{Arc, Mutex},
};

use ignore::WalkBuilder;
use serde::Serialize;
use tauri::Manager;

const PRUNED_DIRECTORY_NAMES: &[&str] = &[
    ".cache",
    ".git",
    ".mypy_cache",
    ".next",
    ".pytest_cache",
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

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Repo {
    pub path: String,
    pub name: String,
    pub repo_types: Vec<String>,
    pub file_types: BTreeMap<String, f64>,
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
    let root = resolve_discovery_root(&root, &home)?;

    discover(&root)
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
    if !root.is_dir() {
        return Err(format!(
            "Repository discovery root does not exist: {}",
            root.display()
        ));
    }

    let mut repositories = find_git_repos(root)
        .into_iter()
        .map(|path| build_repository(path))
        .collect::<Vec<_>>();
    repositories.sort_by(|left, right| left.path.cmp(&right.path));

    Ok(repositories)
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

fn build_repository(path: PathBuf) -> Repo {
    let name = repository_name(&path);

    Repo {
        path: path.to_string_lossy().into_owned(),
        name,
        repo_types: categorize_repository(&path),
        file_types: categorize_files(&path),
    }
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
        .git_ignore(false)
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
            Some("yaml" | "yml") => "YAML",
            Some("md" | "mdx") => "Markdown",
            Some("sh" | "bash" | "zsh") => "Shell",
            Some("sql") => "SQL",
            Some("xml") => "XML",
            Some("java") => "Java",
            Some("kt" | "kts") => "Kotlin",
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

        let categories = categorize_repository(&repo);

        assert_eq!(categories, vec!["Rust", "Node", "Python"]);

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

        let repository = build_repository(repo.clone());

        assert_eq!(repository.path, repo.to_string_lossy());
        assert_eq!(repository.name, repo.file_name().unwrap().to_string_lossy());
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
        fs::create_dir_all(repo.join("target/debug")).unwrap();
        fs::write(repo.join("main.rs"), "").unwrap();
        fs::write(repo.join("node_modules/package/index.js"), "").unwrap();
        fs::write(repo.join(".venv/lib/site.py"), "").unwrap();
        fs::write(repo.join("target/debug/output"), "").unwrap();

        let file_types = categorize_files(&repo);

        assert_eq!(file_types.get("Rust"), Some(&100.0));
        assert_eq!(file_types.len(), 1);

        fs::remove_dir_all(repo).unwrap();
    }
}
