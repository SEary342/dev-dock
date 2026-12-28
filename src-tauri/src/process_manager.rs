use std::{
    collections::HashMap,
    io::Read,
    path::{Component, Path, PathBuf},
    process::{Command, Stdio},
    sync::mpsc,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
    },
    thread,
    time::Duration,
};

use portable_pty::{
    ChildKiller, CommandBuilder, ExitStatus, MasterPty, PtySize, native_pty_system,
};
use serde::{Deserialize, Serialize};
use serde_json::Value;
use tauri::{State, ipc::Channel};

use crate::{
    config::{config_path, load_config_from_path},
    library_scripts::resolve_library_root,
};

const DEFAULT_ROWS: u16 = 24;
const DEFAULT_COLS: u16 = 80;
const MAX_RECENT_RUNS: usize = 100;

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartRunRequest {
    pub run_id: String,
    pub context_id: String,
    pub operation: Value,
    #[serde(default)]
    pub values: HashMap<String, Value>,
    #[serde(default)]
    pub pty: bool,
    pub started_at: String,
    pub context_label: String,
    pub branch: String,
    pub command: String,
}

enum RunningChild {
    Pty(Box<dyn portable_pty::Child + Send + Sync>),
    Captured(std::process::Child),
}

impl RunningChild {
    fn wait(&mut self) -> std::io::Result<ExitStatus> {
        match self {
            Self::Pty(child) => child.wait().map(Into::into),
            Self::Captured(child) => child.wait().map(Into::into),
        }
    }

    fn kill(&mut self) -> std::io::Result<()> {
        match self {
            Self::Pty(child) => child.kill(),
            Self::Captured(child) => child.kill(),
        }
    }
}

struct ChildCleanupGuard {
    child: Option<RunningChild>,
    process_group_leader: Option<u32>,
}

impl ChildCleanupGuard {
    fn new(child: RunningChild, process_group_leader: Option<u32>) -> Self {
        Self {
            child: Some(child),
            process_group_leader,
        }
    }

    fn disarm(&mut self) -> Option<RunningChild> {
        self.process_group_leader = None;
        self.child.take()
    }
}

impl Drop for ChildCleanupGuard {
    fn drop(&mut self) {
        if let Some(mut child) = self.child.take() {
            #[cfg(unix)]
            if let Some(pid) = self.process_group_leader {
                let _ = unsafe { libc::kill(-(pid as libc::pid_t), libc::SIGKILL) };
            }
            let _ = child.kill();
            let _ = child.wait();
        }
    }
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum ProcessEvent {
    Started,
    Output {
        data: String,
    },
    Completed {
        #[serde(rename = "exitCode")]
        exit_code: u32,
    },
    Stopped,
    Warning {
        message: String,
    },
    Error {
        message: String,
    },
}

struct ActiveRun {
    master: Option<Box<dyn MasterPty>>,
    killer: Option<Box<dyn ChildKiller + Send + Sync>>,
    process_group_leader: Option<u32>,
    stopped: Arc<AtomicBool>,
}

enum RunEntry {
    Starting,
    Active(ActiveRun),
}

struct RunReservationGuard<'a> {
    runs: &'a Arc<Mutex<HashMap<String, RunEntry>>>,
    run_id: &'a str,
    active: bool,
}

impl Drop for RunReservationGuard<'_> {
    fn drop(&mut self) {
        if self.active
            && let Ok(mut runs) = self.runs.lock()
        {
            runs.remove(self.run_id);
        }
    }
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase", tag = "status")]
enum RunStatus {
    Running,
    Success {
        #[serde(rename = "exitCode")]
        exit_code: u32,
    },
    Failed {
        message: String,
    },
    Stopped,
}

#[derive(Clone, Debug, Deserialize, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct RecentRun {
    run_id: String,
    context_id: String,
    operation_id: String,
    pid: Option<u32>,
    status: RunStatus,
    started_at: String,
    title: String,
    context_label: String,
    branch: String,
    working_dir: String,
    command: String,
}

#[derive(Clone, Default)]
pub struct ProcessManager {
    runs: Arc<Mutex<HashMap<String, RunEntry>>>,
    recent: Arc<Mutex<HashMap<String, RecentRun>>>,
    config_lock: Arc<Mutex<()>>,
}

struct CommandPlan {
    executable: PathBuf,
    args: Vec<String>,
    cwd: PathBuf,
    env: HashMap<String, String>,
    stdin: Option<String>,
}

#[tauri::command]
pub fn start_run<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    manager: State<'_, ProcessManager>,
    request: StartRunRequest,
    on_event: Channel<ProcessEvent>,
) -> Result<(), String> {
    manager.start(&app, request, on_event)
}

#[tauri::command]
pub fn resize_pty(
    manager: State<'_, ProcessManager>,
    run_id: String,
    cols: u16,
    rows: u16,
) -> Result<(), String> {
    let runs = manager
        .runs
        .lock()
        .map_err(|_| "Process manager mutex poisoned")?;
    let run = match runs.get(&run_id) {
        Some(RunEntry::Active(run)) => run,
        Some(RunEntry::Starting) => return Err(format!("Process {run_id} is still starting")),
        None => return Err(format!("Unknown running process: {run_id}")),
    };
    run.master
        .as_ref()
        .ok_or_else(|| format!("Run {run_id} does not use a PTY"))?
        .resize(PtySize {
            rows,
            cols,
            pixel_width: 0,
            pixel_height: 0,
        })
        .map_err(|error| format!("Could not resize PTY for {run_id}: {error}"))
}

#[tauri::command]
pub fn stop_run(manager: State<'_, ProcessManager>, run_id: String) -> Result<(), String> {
    manager.stop(&run_id)
}

#[tauri::command]
pub fn list_recent_runs<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    manager: State<'_, ProcessManager>,
) -> Result<Vec<RecentRun>, String> {
    let mut runs = {
        let _guard = manager
            .config_lock
            .lock()
            .map_err(|_| "Run persistence mutex poisoned")?;
        let config = load_config_from_path(&config_path(&app)?)?;
        config
            .recent_runs
            .into_iter()
            .map(|run| {
                let run: RecentRun = serde_json::from_value(run)
                    .map_err(|error| format!("Could not deserialize recent run: {error}"))?;
                Ok((run.run_id.clone(), run))
            })
            .collect::<Result<HashMap<String, RecentRun>, String>>()?
    };
    for run in manager
        .recent
        .lock()
        .map_err(|_| "Process manager recent-run mutex poisoned")?
        .values()
    {
        runs.insert(run.run_id.clone(), run.clone());
    }

    let mut runs = runs.into_values().collect::<Vec<_>>();
    runs.sort_by(|left, right| right.started_at.cmp(&left.started_at));
    Ok(runs)
}

impl ProcessManager {
    fn start<R: tauri::Runtime>(
        &self,
        app: &tauri::AppHandle<R>,
        request: StartRunRequest,
        on_event: Channel<ProcessEvent>,
    ) -> Result<(), String> {
        let sink: Arc<dyn Fn(ProcessEvent) + Send + Sync> =
            Arc::new(move |event| send_event(&on_event, event));
        self.start_with_sink(app, request, sink)
    }

    pub(crate) fn validate_request<R: tauri::Runtime>(
        &self,
        app: &tauri::AppHandle<R>,
        request: &StartRunRequest,
    ) -> Result<(), String> {
        build_command_plan(app, request).map(|_| ())
    }

    fn reserve_run_id(&self, run_id: &str) -> Result<(), String> {
        let mut runs = self
            .runs
            .lock()
            .map_err(|_| "Process manager mutex poisoned")?;
        if runs.contains_key(run_id) {
            return Err(format!("A process is already running for {run_id}"));
        }
        runs.insert(run_id.to_string(), RunEntry::Starting);
        Ok(())
    }

    pub(crate) fn start_with_sink<R: tauri::Runtime>(
        &self,
        app: &tauri::AppHandle<R>,
        request: StartRunRequest,
        on_event: Arc<dyn Fn(ProcessEvent) + Send + Sync>,
    ) -> Result<(), String> {
        let config_file = config_path(app)?;
        let plan = build_command_plan(app, &request)?;
        self.start_with_plan(config_file, plan, request, on_event)
    }

    fn start_with_plan(
        &self,
        config_file: PathBuf,
        plan: CommandPlan,
        request: StartRunRequest,
        on_event: Arc<dyn Fn(ProcessEvent) + Send + Sync>,
    ) -> Result<(), String> {
        if request.run_id.trim().is_empty() {
            return Err("Run ID cannot be empty".to_string());
        }
        self.reserve_run_id(&request.run_id)?;
        let mut reservation = RunReservationGuard {
            runs: &self.runs,
            run_id: &request.run_id,
            active: true,
        };

        let stopped = Arc::new(AtomicBool::new(false));
        let (master, killer, process_group_leader, mut child_guard, mut reader): (
            Option<Box<dyn MasterPty>>,
            Option<Box<dyn ChildKiller + Send + Sync>>,
            Option<u32>,
            ChildCleanupGuard,
            Box<dyn Read + Send>,
        ) = if request.pty {
            let pty_system = native_pty_system();
            let pair = pty_system
                .openpty(PtySize {
                    rows: DEFAULT_ROWS,
                    cols: DEFAULT_COLS,
                    pixel_width: 0,
                    pixel_height: 0,
                })
                .map_err(|error| format!("Could not create PTY: {error}"))?;
            let mut command = CommandBuilder::new(&plan.executable);
            command.args(&plan.args);
            command.cwd(&plan.cwd);
            for (key, value) in &plan.env {
                command.env(key, value);
            }
            let child = pair
                .slave
                .spawn_command(command)
                .map_err(|error| format!("Could not start command: {error}"))?;
            let killer = child.clone_killer();
            let process_group_leader = pair.master.process_group_leader().map(|pid| pid as u32);
            let child_guard =
                ChildCleanupGuard::new(RunningChild::Pty(child), process_group_leader);
            let reader = pair
                .master
                .try_clone_reader()
                .map_err(|error| format!("Could not read PTY output: {error}"))?;

            if let Some(stdin) = plan.stdin {
                let mut writer = pair
                    .master
                    .take_writer()
                    .map_err(|error| format!("Could not write PTY input: {error}"))?;
                thread::spawn(move || {
                    let _ = std::io::Write::write_all(&mut writer, stdin.as_bytes());
                });
            }

            (
                Some(pair.master),
                Some(killer),
                process_group_leader,
                child_guard,
                reader,
            )
        } else {
            let mut command = Command::new(&plan.executable);
            command
                .args(&plan.args)
                .current_dir(&plan.cwd)
                .envs(&plan.env)
                .stdin(if plan.stdin.is_some() {
                    Stdio::piped()
                } else {
                    Stdio::null()
                })
                .stdout(Stdio::piped())
                .stderr(Stdio::piped());
            #[cfg(unix)]
            {
                use std::os::unix::process::CommandExt;
                command.process_group(0);
            }
            let child = command
                .spawn()
                .map_err(|error| format!("Could not start command: {error}"))?;
            let process_group_leader = child.id();
            let mut child_guard =
                ChildCleanupGuard::new(RunningChild::Captured(child), Some(process_group_leader));
            if let Some(stdin) = plan.stdin {
                let mut writer = match child_guard.child.as_mut() {
                    Some(RunningChild::Captured(c)) => c
                        .stdin
                        .take()
                        .ok_or_else(|| "Could not open process stdin".to_string())?,
                    _ => unreachable!(),
                };
                thread::spawn(move || {
                    let _ = std::io::Write::write_all(&mut writer, stdin.as_bytes());
                });
            }
            let stdout = match child_guard.child.as_mut() {
                Some(RunningChild::Captured(c)) => c
                    .stdout
                    .take()
                    .ok_or_else(|| "Could not capture process stdout".to_string())?,
                _ => unreachable!(),
            };
            let stderr = match child_guard.child.as_mut() {
                Some(RunningChild::Captured(c)) => c
                    .stderr
                    .take()
                    .ok_or_else(|| "Could not capture process stderr".to_string())?,
                _ => unreachable!(),
            };
            let reader: Box<dyn Read + Send> = Box::new(CapturedOutput::new(stdout, stderr));
            (
                None,
                None,
                Some(process_group_leader),
                child_guard,
                reader,
            )
        };

        let operation_id = request
            .operation
            .get("id")
            .and_then(Value::as_str)
            .unwrap_or("unknown")
            .to_string();
        let title = request
            .operation
            .get("name")
            .and_then(Value::as_str)
            .unwrap_or("Operation")
            .to_string();
        let recent_run = RecentRun {
            run_id: request.run_id.clone(),
            context_id: request.context_id.clone(),
            operation_id,
            pid: process_group_leader,
            status: RunStatus::Running,
            started_at: request.started_at.clone(),
            title,
            context_label: request.context_label.clone(),
            branch: request.branch.clone(),
            working_dir: request.context_id.clone(),
            command: request.command.clone(),
        };
        self.recent
            .lock()
            .map_err(|_| "Process manager recent-run mutex poisoned")?
            .insert(request.run_id.clone(), recent_run.clone());
        if let Err(error) = Self::persist_recent_run(
            &config_file,
            &self.config_lock,
            &self.recent,
            &request.run_id,
        ) {
            eprintln!("Could not persist run {}: {error}", request.run_id);
            on_event(ProcessEvent::Warning {
                message: format!("Could not persist run: {error}"),
            });
        }

        self.runs
            .lock()
            .map_err(|_| "Process manager mutex poisoned")?
            .insert(
                request.run_id.clone(),
                RunEntry::Active(ActiveRun {
                    master,
                    killer,
                    process_group_leader,
                    stopped: Arc::clone(&stopped),
                }),
            );
        reservation.active = false;
        let mut child = child_guard
            .disarm()
            .ok_or_else(|| "Process handle missing after startup".to_string())?;

        on_event(ProcessEvent::Started);

        let runs = Arc::clone(&self.runs);
        let recent = Arc::clone(&self.recent);
        let config_lock = Arc::clone(&self.config_lock);
        let run_id = request.run_id.clone();
        let is_pty = request.pty;
        thread::spawn(move || {
            let mut buffer = [0_u8; 4096];
            let mut read_error: Option<String> = None;
            loop {
                match reader.read(&mut buffer) {
                    Ok(0) => break,
                    Ok(count) => {
                        if read_error.is_none() {
                            on_event(ProcessEvent::Output {
                                data: String::from_utf8_lossy(&buffer[..count]).into_owned(),
                            });
                        }
                    }
                    Err(error) => {
                        if is_pty && is_pty_eof(&error) {
                            break;
                        }
                        if read_error.is_none() {
                            read_error = Some(format!("Could not read process output: {error}"));
                        }
                        if is_pty {
                            break;
                        }
                    }
                }
            }
            drop(reader);

            let status = child.wait();
            let stopped_now = stopped.load(Ordering::SeqCst);
            if stopped_now {
                on_event(ProcessEvent::Stopped);
                Self::update_recent_status(&recent, &run_id, RunStatus::Stopped);
                Self::persist_recent_status(&config_file, &config_lock, &recent, &run_id);
            } else if let Some(message) = read_error {
                Self::update_recent_status(
                    &recent,
                    &run_id,
                    RunStatus::Failed {
                        message: message.clone(),
                    },
                );
                Self::persist_recent_status(&config_file, &config_lock, &recent, &run_id);
                on_event(ProcessEvent::Error { message });
            } else {
                match status {
                    Ok(status) => {
                        let exit_code = status.exit_code();
                        Self::update_recent_status(
                            &recent,
                            &run_id,
                            if exit_code == 0 {
                                RunStatus::Success { exit_code }
                            } else {
                                RunStatus::Failed {
                                    message: format!("Exit code {exit_code}"),
                                }
                            },
                        );
                        Self::persist_recent_status(&config_file, &config_lock, &recent, &run_id);
                        on_event(ProcessEvent::Completed { exit_code });
                    }
                    Err(error) => {
                        let message = format!("Could not wait for process: {error}");
                        Self::update_recent_status(
                            &recent,
                            &run_id,
                            RunStatus::Failed {
                                message: message.clone(),
                            },
                        );
                        Self::persist_recent_status(&config_file, &config_lock, &recent, &run_id);
                        on_event(ProcessEvent::Error { message });
                    }
                }
            }

            if let Ok(mut runs) = runs.lock() {
                runs.remove(&run_id);
            }
        });

        Ok(())
    }

    fn update_recent_status(
        recent: &Arc<Mutex<HashMap<String, RecentRun>>>,
        run_id: &str,
        status: RunStatus,
    ) {
        if let Ok(mut recent) = recent.lock() {
            if let Some(run) = recent.get_mut(run_id) {
                run.status = status;
            }
        }
    }

    fn persist_recent_run(
        path: &Path,
        lock: &Arc<Mutex<()>>,
        recent: &Arc<Mutex<HashMap<String, RecentRun>>>,
        run_id: &str,
    ) -> Result<(), String> {
        let _guard = lock.lock().map_err(|_| "Run persistence mutex poisoned")?;
        let run = recent
            .lock()
            .map_err(|_| "Process manager recent-run mutex poisoned")?
            .get(run_id)
            .cloned();
        let Some(run) = run else {
            return Ok(());
        };
        let mut config = load_config_from_path(path)?;
        config
            .recent_runs
            .retain(|existing| existing.get("runId").and_then(Value::as_str) != Some(run_id));
        config.recent_runs.push(
            serde_json::to_value(&run)
                .map_err(|error| format!("Could not serialize run: {error}"))?,
        );
        if config.recent_runs.len() > MAX_RECENT_RUNS {
            config
                .recent_runs
                .drain(..config.recent_runs.len() - MAX_RECENT_RUNS);
        }
        crate::config::save_config_to_path(path, &config)
    }

    fn persist_recent_status(
        path: &Path,
        lock: &Arc<Mutex<()>>,
        recent: &Arc<Mutex<HashMap<String, RecentRun>>>,
        run_id: &str,
    ) {
        if let Err(error) = Self::persist_recent_run(path, lock, recent, run_id) {
            eprintln!("Could not persist run status: {error}");
        }
    }

    pub(crate) fn stop(&self, run_id: &str) -> Result<(), String> {
        let mut runs = self
            .runs
            .lock()
            .map_err(|_| "Process manager mutex poisoned")?;
        let run = match runs.get_mut(run_id) {
            Some(RunEntry::Active(run)) => run,
            Some(RunEntry::Starting) => return Err(format!("Process {run_id} is still starting")),
            None => return Err(format!("Unknown running process: {run_id}")),
        };
        run.stopped.store(true, Ordering::SeqCst);

        #[cfg(unix)]
        {
            if let Some(pid) = run.process_group_leader {
                let process_group = -(pid as libc::pid_t);
                let result = unsafe { libc::kill(process_group, libc::SIGTERM) };
                if result != 0 {
                    let error = std::io::Error::last_os_error();
                    return Err(format!("Could not terminate process group {pid}: {error}"));
                }
                let killer = run
                    .killer
                    .as_ref()
                    .and_then(|killer| Some(killer.clone_killer()));
                thread::spawn(move || {
                    thread::sleep(Duration::from_millis(750));
                    let _ = unsafe { libc::kill(-(pid as libc::pid_t), libc::SIGKILL) };
                    if let Some(mut killer) = killer {
                        let _ = killer.kill();
                    }
                });
                return Ok(());
            }
        }

        run.killer
            .as_mut()
            .ok_or_else(|| format!("Process {run_id} cannot be stopped"))?
            .kill()
            .map_err(|error| format!("Could not stop process {run_id}: {error}"))
    }

    pub fn stop_all(&self) {
        let run_ids = self
            .runs
            .lock()
            .map(|runs| runs.keys().cloned().collect::<Vec<_>>())
            .unwrap_or_default();
        for run_id in run_ids {
            let _ = self.stop(&run_id);
        }
    }
}

const CAPTURED_OUTPUT_CHANNEL_CAPACITY: usize = 256;

struct CapturedOutput {
    receiver: mpsc::Receiver<Result<Vec<u8>, std::io::Error>>,
    pending: Vec<u8>,
}

impl CapturedOutput {
    fn new(stdout: std::process::ChildStdout, stderr: std::process::ChildStderr) -> Self {
        let (sender, receiver) = mpsc::sync_channel(CAPTURED_OUTPUT_CHANNEL_CAPACITY);
        Self::from_readers(Box::new(stdout), Box::new(stderr), sender, receiver)
    }

    fn from_readers(
        stdout: Box<dyn Read + Send>,
        stderr: Box<dyn Read + Send>,
        sender: mpsc::SyncSender<Result<Vec<u8>, std::io::Error>>,
        receiver: mpsc::Receiver<Result<Vec<u8>, std::io::Error>>,
    ) -> Self {
        for mut stream in [stdout, stderr] {
            let sender = sender.clone();
            thread::spawn(move || {
                let mut buffer = [0_u8; 4096];
                loop {
                    match stream.read(&mut buffer) {
                        Ok(0) => break,
                        Ok(count) => {
                            if sender.send(Ok(buffer[..count].to_vec())).is_err() {
                                break;
                            }
                        }
                        Err(error) => {
                            let _ = sender.send(Err(error));
                            break;
                        }
                    }
                }
            });
        }
        drop(sender);
        Self {
            receiver,
            pending: Vec::new(),
        }
    }
}

impl Read for CapturedOutput {
    fn read(&mut self, buffer: &mut [u8]) -> std::io::Result<usize> {
        if self.pending.is_empty() {
            self.pending = match self.receiver.recv() {
                Ok(Ok(chunk)) => chunk,
                Ok(Err(error)) => return Err(error),
                Err(_) => return Ok(0),
            };
        }
        let count = buffer.len().min(self.pending.len());
        buffer[..count].copy_from_slice(&self.pending[..count]);
        self.pending.drain(..count);
        Ok(count)
    }
}

fn is_pty_eof(error: &std::io::Error) -> bool {
    #[cfg(unix)]
    {
        error.raw_os_error() == Some(libc::EIO)
    }
    #[cfg(not(unix))]
    {
        let _ = error;
        false
    }
}

fn send_event(channel: &Channel<ProcessEvent>, event: ProcessEvent) {
    if let Err(error) = channel.send(event) {
        eprintln!("Could not send process event: {error}");
    }
}

fn build_command_plan<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    request: &StartRunRequest,
) -> Result<CommandPlan, String> {
    let config = load_config_from_path(&config_path(app)?)?;
    if !config.trusted_context_ids.contains(&request.context_id) {
        return Err(format!("Repository is not trusted: {}", request.context_id));
    }

    let cwd = PathBuf::from(&request.context_id);
    if !cwd.is_dir() {
        return Err(format!(
            "Repository working directory does not exist: {}",
            cwd.display()
        ));
    }

    let source = request
        .operation
        .get("source")
        .and_then(Value::as_str)
        .ok_or_else(|| "Operation is missing a source".to_string())?;
    let mut plan = match source {
        "script-library" => build_library_plan(app, &config, &request.operation, &cwd)?,
        "discovered" => build_discovered_plan(&config, &request.operation)?,
        "local-project" => build_local_project_plan(&config, &request.operation, &cwd)?,
        "ad-hoc" => build_ad_hoc_plan(&config, &request.operation)?,
        _ => return Err(format!("Unsupported operation source: {source}")),
    };

    plan.cwd = cwd;
    plan.args
        .extend(operation_arguments(&request.operation, &request.values));
    plan.env.extend(
        config
            .context_env_overrides
            .iter()
            .find(|entry| entry.context_id == request.context_id)
            .map(|entry| entry.variables.clone())
            .unwrap_or_default(),
    );
    if let Some(path) = resolve_login_shell_path() {
        plan.env.insert("PATH".to_string(), path);
    }

    Ok(plan)
}

fn build_library_plan<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    config: &crate::config::WorkbenchConfig,
    operation: &Value,
    cwd: &Path,
) -> Result<CommandPlan, String> {
    let script_id = operation
        .get("scriptId")
        .and_then(Value::as_str)
        .ok_or_else(|| "Script Library operation is missing a script ID".to_string())?;
    let script = config
        .library_scripts
        .iter()
        .find(|script| script.get("id").and_then(Value::as_str) == Some(script_id))
        .ok_or_else(|| format!("Unknown library script: {script_id}"))?;
    let relative_path = script
        .get("relativePath")
        .and_then(Value::as_str)
        .ok_or_else(|| "Library script is missing a relative path".to_string())?;
    let runtime = script
        .get("runtime")
        .and_then(Value::as_str)
        .ok_or_else(|| "Library script is missing a runtime".to_string())?;
    let root = resolve_library_root(app, &config.global_settings.script_library_path)?;
    let script_path = validate_relative_path(root.join(relative_path), &root)?;
    if !script_path.is_file() {
        return Err(format!(
            "Library script does not exist: {}",
            script_path.display()
        ));
    }

    Ok(command_for_runtime(
        runtime,
        &config.global_settings.uv_binary,
        script_path,
        cwd,
    ))
}

fn build_discovered_plan(
    config: &crate::config::WorkbenchConfig,
    operation: &Value,
) -> Result<CommandPlan, String> {
    let origin = operation
        .get("discoveredFrom")
        .and_then(Value::as_str)
        .ok_or_else(|| "Discovered operation is missing its origin".to_string())?;
    let task = operation
        .get("discoveredTaskName")
        .and_then(Value::as_str)
        .ok_or_else(|| "Discovered operation is missing a task name".to_string())?;

    let (executable, args) = match origin {
        "package-json" => ("npm", vec!["run".to_string(), task.to_string()]),
        "pyproject-poe" => (
            config.global_settings.uv_binary.as_str(),
            vec!["run".to_string(), "poe".to_string(), task.to_string()],
        ),
        "pyproject-taskipy" => (
            config.global_settings.uv_binary.as_str(),
            vec!["run".to_string(), "task".to_string(), task.to_string()],
        ),
        "pyproject-nox" => (
            config.global_settings.uv_binary.as_str(),
            vec![
                "run".to_string(),
                "nox".to_string(),
                "-s".to_string(),
                task.to_string(),
            ],
        ),
        "makefile" => ("make", vec![task.to_string()]),
        "justfile" => ("just", vec![task.to_string()]),
        "shell-script" => ("bash", vec![task.to_string()]),
        _ => return Err(format!("Unsupported discovery origin: {origin}")),
    };

    Ok(CommandPlan {
        executable: PathBuf::from(executable),
        args,
        cwd: PathBuf::new(),
        env: HashMap::new(),
        stdin: None,
    })
}

fn build_local_project_plan(
    config: &crate::config::WorkbenchConfig,
    operation: &Value,
    cwd: &Path,
) -> Result<CommandPlan, String> {
    let relative_path = operation
        .get("projectScriptPath")
        .and_then(Value::as_str)
        .ok_or_else(|| "Local project operation is missing a script path".to_string())?;
    let script_path = validate_relative_path(cwd.join(relative_path), cwd)?;
    if !script_path.is_file() {
        return Err(format!(
            "Local project script does not exist: {}",
            script_path.display()
        ));
    }
    let runtime = operation
        .get("projectRuntime")
        .and_then(Value::as_str)
        .unwrap_or("bash");

    Ok(command_for_runtime(
        runtime,
        &config.global_settings.uv_binary,
        script_path,
        cwd,
    ))
}

fn build_ad_hoc_plan(
    config: &crate::config::WorkbenchConfig,
    operation: &Value,
) -> Result<CommandPlan, String> {
    let kind = operation
        .get("adHocKind")
        .and_then(Value::as_str)
        .ok_or_else(|| "Ad hoc operation is missing a kind".to_string())?;
    let command = operation
        .get("adHocCommand")
        .and_then(Value::as_str)
        .map(str::trim)
        .filter(|command| !command.is_empty())
        .ok_or_else(|| "Ad hoc operation is missing a command".to_string())?;

    let (executable, args, stdin) = match kind {
        "command" => {
            let words = shell_words::split(command)
                .map_err(|error| format!("Could not parse ad hoc command: {error}"))?;
            let mut words = words.into_iter();
            let executable = words
                .next()
                .ok_or_else(|| "Ad hoc command cannot be empty".to_string())?;
            (PathBuf::from(executable), words.collect(), None)
        }
        "python" => (
            PathBuf::from(&config.global_settings.uv_binary),
            vec!["run".to_string(), "-".to_string()],
            Some(command.to_string()),
        ),
        "shell" => (
            PathBuf::from("bash"),
            vec!["-s".to_string()],
            Some(command.to_string()),
        ),
        _ => return Err(format!("Unsupported ad hoc kind: {kind}")),
    };

    Ok(CommandPlan {
        executable,
        args,
        cwd: PathBuf::new(),
        env: HashMap::new(),
        stdin,
    })
}

fn command_for_runtime(
    runtime: &str,
    uv_binary: &str,
    script_path: PathBuf,
    cwd: &Path,
) -> CommandPlan {
    let (executable, args) = match runtime {
        "uv" => (
            PathBuf::from(uv_binary),
            vec![
                "run".to_string(),
                script_path.to_string_lossy().into_owned(),
            ],
        ),
        "bash" => (
            PathBuf::from("bash"),
            vec![script_path.to_string_lossy().into_owned()],
        ),
        "node" => (
            PathBuf::from("node"),
            vec![script_path.to_string_lossy().into_owned()],
        ),
        "executable" => (script_path, Vec::new()),
        _ => (
            PathBuf::from("bash"),
            vec![script_path.to_string_lossy().into_owned()],
        ),
    };

    CommandPlan {
        executable,
        args,
        cwd: cwd.to_path_buf(),
        env: HashMap::new(),
        stdin: None,
    }
}

fn operation_arguments(operation: &Value, values: &HashMap<String, Value>) -> Vec<String> {
    let Some(arguments) = operation.get("args").and_then(Value::as_array) else {
        return Vec::new();
    };

    let mut result = Vec::new();
    for argument in arguments {
        let Some(key) = argument.get("key").and_then(Value::as_str) else {
            continue;
        };
        let value = values
            .get(key)
            .cloned()
            .or_else(|| argument.get("defaultValue").cloned());
        let Some(value) = value else {
            continue;
        };
        let argument_type = argument
            .get("type")
            .and_then(Value::as_str)
            .unwrap_or("text");
        let flag = argument.get("flag").and_then(Value::as_str).unwrap_or("");

        if argument_type == "boolean" {
            if value.as_bool() == Some(true) && !flag.is_empty() {
                result.push(flag.to_string());
            }
        } else if let Some(value) = value.as_str().filter(|value| !value.is_empty()) {
            if !flag.is_empty() {
                result.push(flag.to_string());
            }
            result.push(value.to_string());
        } else if let Some(value) = value.as_i64() {
            if !flag.is_empty() {
                result.push(flag.to_string());
            }
            result.push(value.to_string());
        } else if let Some(value) = value.as_f64() {
            if !flag.is_empty() {
                result.push(flag.to_string());
            }
            result.push(value.to_string());
        }
    }
    result
}

fn validate_relative_path(path: PathBuf, root: &Path) -> Result<PathBuf, String> {
    let relative = path.strip_prefix(root).map_err(|_| {
        format!(
            "Path must remain inside {}: {}",
            root.display(),
            path.display()
        )
    })?;
    if relative
        .components()
        .any(|component| matches!(component, Component::ParentDir | Component::RootDir))
    {
        return Err(format!(
            "Path must remain inside {}: {}",
            root.display(),
            path.display()
        ));
    }
    let canonical_root = root.canonicalize().map_err(|error| {
        format!(
            "Could not resolve root directory {}: {error}",
            root.display()
        )
    })?;
    let canonical_path = path.canonicalize().map_err(|error| {
        format!(
            "Path does not exist at {}: {error}",
            path.display()
        )
    })?;
    if !canonical_path.starts_with(&canonical_root) {
        return Err(format!(
            "Path resolves outside {}: {}",
            canonical_root.display(),
            canonical_path.display()
        ));
    }
    Ok(canonical_path)
}

fn resolve_login_shell_path() -> Option<String> {
    #[cfg(unix)]
    {
        let output = std::process::Command::new("/bin/sh")
            .args(["-lc", "printf %s \"$PATH\""])
            .output()
            .ok()?;
        if output.status.success() {
            let path = String::from_utf8_lossy(&output.stdout).trim().to_string();
            if !path.is_empty() {
                return Some(path);
            }
        }
    }
    None
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn operation_arguments_add_flags_and_defaults() {
        let operation = serde_json::json!({
            "args": [
                {"key":"fix","flag":"--fix","type":"boolean","defaultValue":true},
                {"key":"scope","flag":"--scope","type":"select","defaultValue":"all"}
            ]
        });

        assert_eq!(
            operation_arguments(&operation, &HashMap::new()),
            vec!["--fix", "--scope", "all"]
        );
    }

    #[test]
    fn captured_output_merges_stdout_and_stderr() {
        let mut child = Command::new("sh")
            .args(["-c", "printf stdout; printf stderr >&2"])
            .stdout(Stdio::piped())
            .stderr(Stdio::piped())
            .spawn()
            .unwrap();
        let stdout = child.stdout.take().unwrap();
        let stderr = child.stderr.take().unwrap();
        let mut output = CapturedOutput::new(stdout, stderr);
        let mut contents = String::new();

        output.read_to_string(&mut contents).unwrap();
        child.wait().unwrap();

        assert!(contents.contains("stdout"));
        assert!(contents.contains("stderr"));
    }

    #[test]
    fn ad_hoc_command_is_split_without_a_shell() {
        let config = crate::config::WorkbenchConfig::default();
        let operation = serde_json::json!({
            "adHocKind": "command",
            "adHocCommand": "printf '%s' \"hello world\""
        });

        let plan = build_ad_hoc_plan(&config, &operation).unwrap();

        assert_eq!(plan.executable, PathBuf::from("printf"));
        assert_eq!(plan.args, vec!["%s", "hello world"]);
        assert!(plan.stdin.is_none());
    }

    #[test]
    fn completed_event_serializes_a_numeric_exit_code() {
        let event = serde_json::to_value(ProcessEvent::Completed { exit_code: 0 }).unwrap();

        assert_eq!(event["kind"], "completed");
        assert_eq!(event["exitCode"], 0);
        assert!(event.get("exit_code").is_none());
    }

    #[test]
    fn recent_run_round_trips_with_tagged_status() {
        let run = RecentRun {
            run_id: "run-1".to_string(),
            context_id: "/repo".to_string(),
            operation_id: "test".to_string(),
            pid: Some(42),
            status: RunStatus::Success { exit_code: 0 },
            started_at: "2025-01-01T00:00:00Z".to_string(),
            title: "Test".to_string(),
            context_label: "repo".to_string(),
            branch: "main".to_string(),
            working_dir: "/repo".to_string(),
            command: "npm test".to_string(),
        };

        let value = serde_json::to_value(&run).unwrap();
        let restored: RecentRun = serde_json::from_value(value.clone()).unwrap();

        assert_eq!(value["runId"], "run-1");
        assert_eq!(value["status"]["status"], "success");
        assert_eq!(value["status"]["exitCode"], 0);
        assert_eq!(restored.run_id, run.run_id);
    }

    #[test]
    fn reserve_run_id_prevents_concurrent_duplicates_and_rolls_back_on_drop() {
        let manager = ProcessManager::default();
        manager.reserve_run_id("run-1").unwrap();

        let err = manager.reserve_run_id("run-1").unwrap_err();
        assert!(err.contains("already running"));

        {
            let _guard = RunReservationGuard {
                runs: &manager.runs,
                run_id: "run-1",
                active: true,
            };
        }

        // Reservation was rolled back on guard drop, so run-1 can be reserved again.
        manager.reserve_run_id("run-1").unwrap();
    }

    #[test]
    fn captured_output_propagates_read_errors() {
        struct FailingReader;
        impl Read for FailingReader {
            fn read(&mut self, _buf: &mut [u8]) -> std::io::Result<usize> {
                Err(std::io::Error::new(std::io::ErrorKind::BrokenPipe, "pipe broke"))
            }
        }
        struct EmptyReader;
        impl Read for EmptyReader {
            fn read(&mut self, _buf: &mut [u8]) -> std::io::Result<usize> {
                Ok(0)
            }
        }

        let (sender, receiver) = mpsc::sync_channel(4);
        let mut output = CapturedOutput::from_readers(
            Box::new(FailingReader),
            Box::new(EmptyReader),
            sender,
            receiver,
        );
        let mut buf = [0_u8; 64];
        let err = output.read(&mut buf).unwrap_err();
        assert_eq!(err.kind(), std::io::ErrorKind::BrokenPipe);
    }

    #[test]
    fn captured_output_drains_healthy_stream_after_other_stream_errors() {
        struct FailingReader;
        impl Read for FailingReader {
            fn read(&mut self, _buf: &mut [u8]) -> std::io::Result<usize> {
                Err(std::io::Error::new(std::io::ErrorKind::BrokenPipe, "pipe broke"))
            }
        }
        struct BurstReader {
            remaining: usize,
        }
        impl Read for BurstReader {
            fn read(&mut self, buf: &mut [u8]) -> std::io::Result<usize> {
                if self.remaining == 0 {
                    return Ok(0);
                }
                let n = buf.len().min(self.remaining);
                buf[..n].fill(b'x');
                self.remaining -= n;
                Ok(n)
            }
        }

        // Small bounded channel (capacity 2) with 32KB burst: would deadlock if not drained.
        let (sender, receiver) = mpsc::sync_channel(2);
        let mut output = CapturedOutput::from_readers(
            Box::new(FailingReader),
            Box::new(BurstReader {
                remaining: 32 * 1024,
            }),
            sender,
            receiver,
        );

        let mut buf = [0_u8; 4096];
        let mut saw_error = false;
        let mut drained_bytes = 0usize;
        loop {
            match output.read(&mut buf) {
                Ok(0) => break,
                Ok(n) => drained_bytes += n,
                Err(_) => saw_error = true,
            }
        }
        assert!(saw_error);
        assert_eq!(drained_bytes, 32 * 1024);
    }

    #[test]
    fn child_cleanup_guard_kills_and_reaps_child_on_drop() {
        #[cfg(unix)]
        let mut command = Command::new("sleep");
        #[cfg(unix)]
        let guarded = {
            use std::os::unix::process::CommandExt;
            command
                .arg("10")
                .stdout(Stdio::null())
                .stderr(Stdio::null())
                .process_group(0)
                .spawn()
                .unwrap()
        };
        #[cfg(not(unix))]
        let guarded = Command::new("sleep")
            .arg("10")
            .stdout(Stdio::null())
            .stderr(Stdio::null())
            .spawn()
            .unwrap();
        let guarded_pid = guarded.id();
        assert_ne!(guarded_pid, 0);
        {
            let _guard = ChildCleanupGuard::new(RunningChild::Captured(guarded), Some(guarded_pid));
        }

        #[cfg(unix)]
        {
            // waitpid should return ECHILD because the guard already reaped it.
            let mut status: libc::c_int = 0;
            let res = unsafe { libc::waitpid(guarded_pid as libc::pid_t, &mut status, libc::WNOHANG) };
            assert_eq!(res, -1);
        }
    }

    #[cfg(unix)]
    #[test]
    fn validate_relative_path_rejects_symlinks_escaping_root() {
        use std::os::unix::fs::symlink;
        let base = std::env::temp_dir().join(format!("dev-dock-symlink-test-{}", std::process::id()));
        let root = base.join("root");
        let outside = base.join("outside.sh");
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&root).unwrap();
        std::fs::write(&outside, "#!/bin/sh\n").unwrap();
        symlink(&outside, root.join("escape.sh")).unwrap();

        let err = validate_relative_path(root.join("escape.sh"), &root).unwrap_err();
        assert!(err.contains("resolves outside"));

        std::fs::remove_dir_all(&base).unwrap();
    }

    #[test]
    fn start_with_plan_runs_process_and_cleans_up_on_stop() {
        let base = std::env::temp_dir().join(format!(
            "dev-dock-pm-integration-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&base).unwrap();
        let config_file = base.join("devdock.json");

        let manager = ProcessManager::default();
        let (tx, rx) = mpsc::channel();
        let sink: Arc<dyn Fn(ProcessEvent) + Send + Sync> = Arc::new(move |event| {
            let _ = tx.send(event);
        });

        let plan = CommandPlan {
            executable: PathBuf::from("sleep"),
            args: vec!["10".to_string()],
            cwd: base.clone(),
            env: HashMap::new(),
            stdin: None,
        };
        let request = StartRunRequest {
            run_id: "integration-stop-1".to_string(),
            context_id: base.to_string_lossy().into_owned(),
            operation: serde_json::json!({
                "id": "op-sleep",
                "name": "Sleep",
                "source": "ad-hoc",
                "adHocKind": "command",
                "adHocCommand": "sleep 10"
            }),
            values: HashMap::new(),
            pty: false,
            started_at: "2026-01-01T00:00:00Z".to_string(),
            context_label: "test".to_string(),
            branch: "main".to_string(),
            command: "sleep 10".to_string(),
        };

        manager
            .start_with_plan(config_file, plan, request, sink)
            .unwrap();

        let mut saw_started = false;
        while let Ok(event) = rx.recv_timeout(Duration::from_secs(2)) {
            if matches!(event, ProcessEvent::Started) {
                saw_started = true;
                break;
            }
        }
        assert!(saw_started);
        assert!(manager.runs.lock().unwrap().contains_key("integration-stop-1"));

        manager.stop("integration-stop-1").unwrap();

        let mut saw_stopped = false;
        while let Ok(event) = rx.recv_timeout(Duration::from_secs(3)) {
            if matches!(event, ProcessEvent::Stopped) {
                saw_stopped = true;
                break;
            }
        }
        assert!(saw_stopped);

        for _ in 0..20 {
            if !manager.runs.lock().unwrap().contains_key("integration-stop-1") {
                break;
            }
            thread::sleep(Duration::from_millis(25));
        }
        assert!(!manager.runs.lock().unwrap().contains_key("integration-stop-1"));

        let _ = std::fs::remove_dir_all(&base);
    }

    #[test]
    fn persistence_failure_emits_warning_without_terminating_process() {
        let base = std::env::temp_dir().join(format!(
            "dev-dock-pm-warn-{}",
            std::process::id()
        ));
        let _ = std::fs::remove_dir_all(&base);
        std::fs::create_dir_all(&base).unwrap();
        // Point config_file at an existing directory so writing to it fails.
        let bad_config_file = base.clone();

        let manager = ProcessManager::default();
        let (tx, rx) = mpsc::channel();
        let sink: Arc<dyn Fn(ProcessEvent) + Send + Sync> = Arc::new(move |event| {
            let _ = tx.send(event);
        });

        let plan = CommandPlan {
            executable: PathBuf::from("sh"),
            args: vec!["-c".to_string(), "printf hello".to_string()],
            cwd: base.clone(),
            env: HashMap::new(),
            stdin: None,
        };
        let request = StartRunRequest {
            run_id: "integration-warn-1".to_string(),
            context_id: base.to_string_lossy().into_owned(),
            operation: serde_json::json!({
                "id": "op-echo",
                "name": "Echo",
                "source": "ad-hoc",
                "adHocKind": "command",
                "adHocCommand": "sh -c 'printf hello'"
            }),
            values: HashMap::new(),
            pty: false,
            started_at: "2026-01-01T00:00:00Z".to_string(),
            context_label: "test".to_string(),
            branch: "main".to_string(),
            command: "sh -c 'printf hello'".to_string(),
        };

        manager
            .start_with_plan(bad_config_file, plan, request, sink)
            .unwrap();

        let mut saw_warning = false;
        let mut saw_completed_zero = false;
        let mut saw_error = false;
        while let Ok(event) = rx.recv_timeout(Duration::from_secs(2)) {
            match event {
                ProcessEvent::Warning { .. } => saw_warning = true,
                ProcessEvent::Error { .. } => saw_error = true,
                ProcessEvent::Completed { exit_code: 0 } => {
                    saw_completed_zero = true;
                    break;
                }
                _ => {}
            }
        }
        assert!(saw_warning);
        assert!(!saw_error);
        assert!(saw_completed_zero);

        let _ = std::fs::remove_dir_all(&base);
    }
}
