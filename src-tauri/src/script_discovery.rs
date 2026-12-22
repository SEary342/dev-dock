use std::{
    fs,
    hash::{Hash, Hasher},
    path::Path,
};

use serde::Serialize;
use serde_json::Value;

use crate::repositories::Repo;

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct Script {
    pub id: String,
    pub origin: DiscoveryOrigin,
    pub task_name: String,
    pub description: String,
    pub command_preview: String,
    pub config_file: String,
    pub repository: String,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "kebab-case")]
pub enum DiscoveryOrigin {
    PackageJson,
    PyprojectPoe,
    PyprojectTaskipy,
    PyprojectNox,
    Makefile,
    Justfile,
    ShellScript,
}

impl DiscoveryOrigin {
    fn config_file(&self) -> &'static str {
        match self {
            Self::PackageJson => "package.json",
            Self::PyprojectPoe | Self::PyprojectTaskipy => "pyproject.toml",
            Self::PyprojectNox => "noxfile.py",
            Self::Makefile => "Makefile",
            Self::Justfile => "justfile",
            Self::ShellScript => "shell script",
        }
    }
}

#[tauri::command]
pub fn discover_local_scripts(repo: Repo) -> Result<Vec<Script>, String> {
    let repo_path = Path::new(&repo.path);
    let mut scripts = Vec::new();

    scripts.extend(discover_node_scripts(repo_path, &repo.name)?);
    scripts.extend(discover_pyproject_scripts(repo_path, &repo.name)?);
    scripts.extend(discover_nox_scripts(repo_path, &repo.name)?);
    scripts.extend(discover_make_scripts(repo_path, &repo.name)?);
    scripts.extend(discover_just_scripts(repo_path, &repo.name)?);
    scripts.extend(discover_shell_scripts(repo_path, &repo.name)?);

    scripts.sort_by(|left, right| {
        left.origin
            .config_file()
            .cmp(right.origin.config_file())
            .then_with(|| left.task_name.cmp(&right.task_name))
    });
    Ok(scripts)
}

fn discover_node_scripts(repo_path: &Path, repo_name: &str) -> Result<Vec<Script>, String> {
    let path = repo_path.join("package.json");
    if !path.is_file() {
        return Ok(Vec::new());
    }

    let contents = fs::read_to_string(&path)
        .map_err(|error| format!("Could not read {}: {error}", path.display()))?;
    let package: Value = serde_json::from_str(&contents)
        .map_err(|error| format!("Could not parse {}: {error}", path.display()))?;
    let Some(scripts) = package.get("scripts").and_then(Value::as_object) else {
        return Ok(Vec::new());
    };

    Ok(scripts
        .iter()
        .filter_map(|(task_name, command)| {
            command.as_str().map(|command| {
                build_script(
                    repo_path,
                    repo_name,
                    DiscoveryOrigin::PackageJson,
                    task_name,
                    command,
                    &format!("npm run {task_name}"),
                )
            })
        })
        .collect())
}

fn discover_pyproject_scripts(repo_path: &Path, repo_name: &str) -> Result<Vec<Script>, String> {
    let path = repo_path.join("pyproject.toml");
    if !path.is_file() {
        return Ok(Vec::new());
    }

    let contents = fs::read_to_string(&path)
        .map_err(|error| format!("Could not read {}: {error}", path.display()))?;
    let pyproject: toml::Value = toml::from_str(&contents)
        .map_err(|error| format!("Could not parse {}: {error}", path.display()))?;
    let mut scripts = Vec::new();

    if let Some(tasks) = pyproject
        .get("tool")
        .and_then(|tool| tool.get("poe"))
        .and_then(|poe| poe.get("tasks"))
        .and_then(toml::Value::as_table)
    {
        scripts.extend(discover_toml_tasks(
            repo_path,
            repo_name,
            DiscoveryOrigin::PyprojectPoe,
            tasks,
            "poe",
        ));
    }

    if let Some(tasks) = pyproject
        .get("tool")
        .and_then(|tool| tool.get("taskipy"))
        .and_then(|taskipy| taskipy.get("tasks"))
        .and_then(toml::Value::as_table)
    {
        scripts.extend(discover_toml_tasks(
            repo_path,
            repo_name,
            DiscoveryOrigin::PyprojectTaskipy,
            tasks,
            "task",
        ));
    }

    Ok(scripts)
}

fn discover_toml_tasks(
    repo_path: &Path,
    repo_name: &str,
    origin: DiscoveryOrigin,
    tasks: &toml::Table,
    runner: &str,
) -> Vec<Script> {
    tasks
        .iter()
        .map(|(task_name, task)| {
            let command = match task {
                toml::Value::String(command) => command.clone(),
                toml::Value::Array(parts) => parts
                    .iter()
                    .filter_map(toml::Value::as_str)
                    .collect::<Vec<_>>()
                    .join(" "),
                toml::Value::Table(table) => table
                    .get("cmd")
                    .and_then(toml::Value::as_str)
                    .unwrap_or("")
                    .to_string(),
                _ => String::new(),
            };
            build_script(
                repo_path,
                repo_name,
                origin.clone(),
                task_name,
                &command,
                &format!("uv run {runner} {task_name}"),
            )
        })
        .collect()
}

fn discover_nox_scripts(repo_path: &Path, repo_name: &str) -> Result<Vec<Script>, String> {
    let path = repo_path.join("noxfile.py");
    if !path.is_file() {
        return Ok(Vec::new());
    }

    let contents = fs::read_to_string(&path)
        .map_err(|error| format!("Could not read {}: {error}", path.display()))?;
    let mut scripts = Vec::new();
    let mut session_name: Option<String> = None;
    let mut stage_parentheses: Option<isize> = None;

    for line in contents.lines().map(str::trim) {
        if line.contains("Stage(") {
            stage_parentheses = Some(line.chars().fold(0, |depth, character| {
                depth
                    + if character == '(' {
                        1
                    } else if character == ')' {
                        -1
                    } else {
                        0
                    }
            }));
        }

        if let Some(depth) = stage_parentheses {
            if let Some(name) = parse_named_argument(line, "name") {
                scripts.push(build_script(
                    repo_path,
                    repo_name,
                    DiscoveryOrigin::PyprojectNox,
                    &name,
                    &format!("Nox session {name}"),
                    &format!("uv run nox -s {name}"),
                ));
                stage_parentheses = None;
                continue;
            }

            let next_depth = depth
                + line.chars().fold(0, |next, character| {
                    next + if character == '(' {
                        1
                    } else if character == ')' {
                        -1
                    } else {
                        0
                    }
                });
            if next_depth <= 0 {
                stage_parentheses = None;
            } else {
                stage_parentheses = Some(next_depth);
            }
        }

        if line.starts_with("@nox.session") {
            session_name = parse_nox_session_name(line);
            continue;
        }

        if let Some(function_name) = parse_python_function(line) {
            let task_name = session_name.take().unwrap_or_else(|| function_name.clone());
            scripts.push(build_script(
                repo_path,
                repo_name,
                DiscoveryOrigin::PyprojectNox,
                &task_name,
                &format!("Nox session {task_name}"),
                &format!("uv run nox -s {task_name}"),
            ));
        }
    }

    Ok(scripts)
}

fn parse_nox_session_name(line: &str) -> Option<String> {
    parse_named_argument(line, "name")
}

fn parse_named_argument(line: &str, argument_name: &str) -> Option<String> {
    let name_marker = format!("{argument_name}=");
    let marker_position = line.find(&name_marker)? + name_marker.len();
    let value = line[marker_position..].trim_start();
    let quote = value.chars().next()?;
    if quote != '"' && quote != '\'' {
        return None;
    }
    value[1..].split(quote).next().map(ToString::to_string)
}

fn parse_python_function(line: &str) -> Option<String> {
    let rest = line.strip_prefix("def ")?;
    let name = rest.split('(').next()?.trim();
    (!name.is_empty()).then(|| name.to_string())
}

fn discover_make_scripts(repo_path: &Path, repo_name: &str) -> Result<Vec<Script>, String> {
    let path = repo_path.join("Makefile");
    if !path.is_file() {
        return Ok(Vec::new());
    }

    let contents = fs::read_to_string(&path)
        .map_err(|error| format!("Could not read {}: {error}", path.display()))?;
    Ok(parse_make_targets(&contents)
        .into_iter()
        .map(|task_name| {
            build_script(
                repo_path,
                repo_name,
                DiscoveryOrigin::Makefile,
                &task_name,
                "Make target",
                &format!("make {task_name}"),
            )
        })
        .collect())
}

fn parse_make_targets(contents: &str) -> Vec<String> {
    parse_targets(contents, TargetSyntax::Make)
}

fn discover_just_scripts(repo_path: &Path, repo_name: &str) -> Result<Vec<Script>, String> {
    let path = repo_path
        .join("justfile")
        .is_file()
        .then(|| repo_path.join("justfile"))
        .or_else(|| {
            repo_path
                .join("Justfile")
                .is_file()
                .then(|| repo_path.join("Justfile"))
        });
    let Some(path) = path else {
        return Ok(Vec::new());
    };

    let contents = fs::read_to_string(&path)
        .map_err(|error| format!("Could not read {}: {error}", path.display()))?;
    Ok(parse_just_targets(&contents)
        .into_iter()
        .map(|task_name| {
            build_script(
                repo_path,
                repo_name,
                DiscoveryOrigin::Justfile,
                &task_name,
                "Just recipe",
                &format!("just {task_name}"),
            )
        })
        .collect())
}

fn discover_shell_scripts(repo_path: &Path, repo_name: &str) -> Result<Vec<Script>, String> {
    let mut scripts = Vec::new();
    let mut directories = vec![repo_path.to_path_buf()];
    let scripts_directory = repo_path.join("scripts");
    if scripts_directory.is_dir() {
        directories.push(scripts_directory);
    }

    for directory in directories {
        let entries = fs::read_dir(&directory)
            .map_err(|error| format!("Could not read {}: {error}", directory.display()))?;
        for entry in entries {
            let entry = entry
                .map_err(|error| format!("Could not read {}: {error}", directory.display()))?;
            let path = entry.path();
            if !path.is_file() || !is_shell_script(&path) {
                continue;
            }

            let relative_path = path.strip_prefix(repo_path).map_err(|error| {
                format!(
                    "Could not make {} relative to {}: {error}",
                    path.display(),
                    repo_path.display()
                )
            })?;
            let relative_path = relative_path.to_string_lossy();
            scripts.push(build_script_with_config_file(
                repo_path,
                repo_name,
                DiscoveryOrigin::ShellScript,
                &relative_path,
                "Shell script",
                &format!("bash {relative_path}"),
                &relative_path,
            ));
        }
    }

    Ok(scripts)
}

fn is_shell_script(path: &Path) -> bool {
    matches!(
        path.extension().and_then(|extension| extension.to_str()),
        Some("sh" | "bash")
    )
}

fn parse_just_targets(contents: &str) -> Vec<String> {
    parse_targets(contents, TargetSyntax::Just)
}

#[derive(Clone, Copy)]
enum TargetSyntax {
    Make,
    Just,
}

fn parse_targets(contents: &str, syntax: TargetSyntax) -> Vec<String> {
    contents
        .lines()
        .filter_map(|line| {
            if line.starts_with('\t')
                || matches!(syntax, TargetSyntax::Just) && line.starts_with(' ')
            {
                return None;
            }
            let line = line.trim();
            if line.is_empty()
                || line.starts_with('#')
                || line.contains('=')
                || matches!(
                    (syntax, line.chars().next()),
                    (TargetSyntax::Make, Some('.')) | (TargetSyntax::Just, Some('@'))
                )
            {
                return None;
            }
            let target = line.split(':').next()?.trim().split_whitespace().next()?;
            let target = match syntax {
                TargetSyntax::Make => target,
                TargetSyntax::Just => target.split('(').next()?.trim(),
            };
            if target.is_empty()
                || matches!(syntax, TargetSyntax::Just)
                    && !target.chars().all(|character| {
                        character.is_ascii_alphanumeric() || matches!(character, '-' | '_')
                    })
            {
                return None;
            }
            Some(target.to_string())
        })
        .collect()
}

fn build_script(
    repo_path: &Path,
    repo_name: &str,
    origin: DiscoveryOrigin,
    task_name: &str,
    description: &str,
    command_preview: &str,
) -> Script {
    let config_file = origin.config_file();
    build_script_with_config_file(
        repo_path,
        repo_name,
        origin,
        task_name,
        description,
        command_preview,
        config_file,
    )
}

fn build_script_with_config_file(
    repo_path: &Path,
    repo_name: &str,
    origin: DiscoveryOrigin,
    task_name: &str,
    description: &str,
    command_preview: &str,
    config_file: &str,
) -> Script {
    let mut hasher = std::collections::hash_map::DefaultHasher::new();
    repo_path.hash(&mut hasher);
    config_file.hash(&mut hasher);
    task_name.hash(&mut hasher);

    Script {
        id: format!("discovered-{:016x}", hasher.finish()),
        origin,
        task_name: task_name.to_string(),
        description: description.to_string(),
        command_preview: command_preview.to_string(),
        config_file: config_file.to_string(),
        repository: repo_name.to_string(),
    }
}

#[cfg(test)]
mod tests {
    use std::{
        collections::BTreeMap,
        sync::atomic::{AtomicUsize, Ordering},
    };

    use super::*;

    static NEXT_TEST_DIRECTORY: AtomicUsize = AtomicUsize::new(0);

    fn test_repo() -> Repo {
        let sequence = NEXT_TEST_DIRECTORY.fetch_add(1, Ordering::Relaxed);
        let path = std::env::temp_dir().join(format!(
            "dev-dock-script-discovery-{}-{sequence}",
            std::process::id()
        ));
        fs::create_dir_all(&path).unwrap();
        Repo {
            path: path.to_string_lossy().into_owned(),
            name: "test-repo".to_string(),
            branch: "main".to_string(),
            common_git_dir: path.join(".git").to_string_lossy().into_owned(),
            is_worktree: false,
            repo_types: vec!["Python".to_string()],
            file_types: BTreeMap::new(),
        }
    }

    #[test]
    fn discovers_package_json_scripts_without_execution() {
        let repo = test_repo();
        fs::write(
            Path::new(&repo.path).join("package.json"),
            r#"{"scripts":{"build":"tsc","test":"vitest"}}"#,
        )
        .unwrap();

        let scripts = discover_local_scripts(repo.clone()).unwrap();

        assert_eq!(scripts.len(), 2);
        assert!(
            scripts
                .iter()
                .all(|script| { matches!(script.origin, DiscoveryOrigin::PackageJson) })
        );

        fs::remove_dir_all(repo.path).unwrap();
    }

    #[test]
    fn discovers_poe_and_taskipy_tasks() {
        let repo = test_repo();
        fs::write(
            Path::new(&repo.path).join("pyproject.toml"),
            r#"
[tool.poe.tasks]
lint = "ruff check ."

[tool.taskipy.tasks]
test = "pytest"
"#,
        )
        .unwrap();

        let scripts = discover_local_scripts(repo.clone()).unwrap();

        assert_eq!(
            parse_just_targets("lint:\n    ruff check .\n\nrelease target:\n    echo {{target}}\n"),
            vec!["lint", "release"]
        );
        assert!(scripts.iter().any(|script| {
            matches!(script.origin, DiscoveryOrigin::PyprojectPoe) && script.task_name == "lint"
        }));
        assert!(scripts.iter().any(|script| {
            matches!(script.origin, DiscoveryOrigin::PyprojectTaskipy) && script.task_name == "test"
        }));

        fs::remove_dir_all(repo.path).unwrap();
    }

    #[test]
    fn discovers_nox_sessions_without_running_nox() {
        let repo = test_repo();
        fs::write(
            Path::new(&repo.path).join("noxfile.py"),
            r#"
@nox.session(name="lint")
def lint(session):
    session.run("ruff", "check", ".")

@nox.session
def tests(session):
    session.run("pytest")
"#,
        )
        .unwrap();

        let scripts = discover_local_scripts(repo.clone()).unwrap();

        assert_eq!(
            scripts
                .iter()
                .filter(|script| matches!(script.origin, DiscoveryOrigin::PyprojectNox))
                .map(|script| script.task_name.as_str())
                .collect::<Vec<_>>(),
            vec!["lint", "tests"]
        );

        fs::remove_dir_all(repo.path).unwrap();
    }

    #[test]
    fn discovers_noxkit_stages_without_running_nox() {
        let repo = test_repo();
        fs::write(
            Path::new(&repo.path).join("noxfile.py"),
            r#"
project = Project(
    stages=[
        Stage(name="lint", tools=["ruff"]),
        Stage(
            name="type-check",
            tools=[Tool("ty")],
        ),
    ],
)
NoxKitEngine(project).register_sessions()
"#,
        )
        .unwrap();

        let scripts = discover_local_scripts(repo.clone()).unwrap();

        assert_eq!(
            scripts
                .iter()
                .filter(|script| matches!(script.origin, DiscoveryOrigin::PyprojectNox))
                .map(|script| script.task_name.as_str())
                .collect::<Vec<_>>(),
            vec!["lint", "type-check"]
        );

        fs::remove_dir_all(repo.path).unwrap();
    }

    #[test]
    fn discovers_make_and_just_targets() {
        let repo = test_repo();
        fs::write(
            Path::new(&repo.path).join("Makefile"),
            "build:\n\tcargo build\n\ntest: build\n\tcargo test\n",
        )
        .unwrap();
        fs::write(
            Path::new(&repo.path).join("justfile"),
            "lint:\n    ruff check .\n\nrelease target:\n    echo {{target}}\n",
        )
        .unwrap();

        let scripts = discover_local_scripts(repo.clone()).unwrap();

        assert!(scripts.iter().any(|script| {
            matches!(script.origin, DiscoveryOrigin::Makefile) && script.task_name == "build"
        }));
        assert!(
            scripts.iter().any(|script| {
                matches!(script.origin, DiscoveryOrigin::Justfile) && script.task_name == "release"
            }),
            "{scripts:#?}"
        );

        fs::remove_dir_all(repo.path).unwrap();
    }

    #[test]
    fn discovers_shell_scripts_at_repo_root_and_in_scripts_directory() {
        let repo = test_repo();
        let repo_path = Path::new(&repo.path);
        fs::write(repo_path.join("build.sh"), "#!/bin/bash\n").unwrap();
        fs::write(repo_path.join("release.bash"), "#!/bin/bash\n").unwrap();
        fs::write(repo_path.join("ignored.py"), "print('ignored')\n").unwrap();
        fs::create_dir(repo_path.join("scripts")).unwrap();
        fs::write(repo_path.join("scripts/ignored.zsh"), "#!/bin/zsh\n").unwrap();
        fs::create_dir(repo_path.join("scripts/nested")).unwrap();
        fs::write(repo_path.join("scripts/nested/ignored.sh"), "#!/bin/bash\n").unwrap();

        let scripts = discover_local_scripts(repo.clone()).unwrap();
        let shell_scripts = scripts
            .iter()
            .filter(|script| matches!(script.origin, DiscoveryOrigin::ShellScript))
            .collect::<Vec<_>>();

        assert_eq!(
            shell_scripts
                .iter()
                .map(|script| script.task_name.as_str())
                .collect::<Vec<_>>(),
            vec!["build.sh", "release.bash"]
        );
        assert!(
            shell_scripts
                .iter()
                .all(|script| script.config_file == script.task_name)
        );

        fs::remove_dir_all(repo.path).unwrap();
    }

    #[test]
    fn parses_make_and_just_targets_with_shared_line_filtering() {
        assert_eq!(
            parse_make_targets(
                "# comment\n.PHONY: build\nVERSION=1\nbuild:\n\tcargo build\ntest: build\n\tcargo test\n"
            ),
            vec!["build", "test"]
        );
        assert_eq!(
            parse_just_targets(
                "# comment\n@import 'tasks.just'\nbuild:\n    cargo build\nrelease target:\n    echo {{target}}\nwith-args(name):\n    echo {{name}}\ninvalid.name:\n    echo invalid\n"
            ),
            vec!["build", "release", "with-args"]
        );
    }

    #[test]
    fn rejects_malformed_manifests() {
        let repo = test_repo();
        fs::write(Path::new(&repo.path).join("package.json"), "{invalid").unwrap();

        assert!(discover_local_scripts(repo.clone()).is_err());

        fs::remove_dir_all(repo.path).unwrap();
    }
}
