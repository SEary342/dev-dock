use std::{
    collections::{HashMap, HashSet},
    path::Path,
    sync::{
        Arc, Mutex,
        atomic::{AtomicBool, Ordering},
        mpsc,
    },
    thread,
    time::{SystemTime, UNIX_EPOCH},
};

use serde::{Deserialize, Serialize};
use serde_json::{Map, Value};
use tauri::{State, ipc::Channel};

use crate::{
    config::{config_path, load_config_from_path, save_config_to_path},
    operation_validation::validate_operation,
    process_manager::{ProcessEvent, ProcessManager, StartRunRequest},
};

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PipelineJob {
    pub id: String,
    pub operation_id: String,
    #[serde(default)]
    pub values: HashMap<String, Value>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub preset_id: Option<String>,
    #[serde(flatten)]
    pub unknown: Map<String, Value>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PipelineStage {
    pub id: String,
    pub name: String,
    pub jobs: Vec<PipelineJob>,
    #[serde(flatten)]
    pub unknown: Map<String, Value>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct ProjectPipeline {
    pub id: String,
    pub repository_id: String,
    pub stages: Vec<PipelineStage>,
    pub updated_at: String,
    #[serde(flatten)]
    pub unknown: Map<String, Value>,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PipelineRunStatus {
    Running,
    Passed,
    Failed,
    Cancelled,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PipelineStageStatus {
    Queued,
    Running,
    Passed,
    Failed,
    Cancelled,
    Skipped,
}

#[derive(Clone, Copy, Debug, Deserialize, Serialize, PartialEq, Eq)]
#[serde(rename_all = "lowercase")]
pub enum PipelineJobStatus {
    Queued,
    Running,
    Passed,
    Failed,
    Cancelled,
    Skipped,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PipelineJobRun {
    pub job_id: String,
    pub operation_id: String,
    pub operation_name: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub process_run_id: Option<String>,
    pub status: PipelineJobStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub started_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ended_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub exit_code: Option<u32>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub error_summary: Option<String>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PipelineStageRun {
    pub stage_id: String,
    pub stage_name: String,
    pub status: PipelineStageStatus,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub started_at: Option<String>,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ended_at: Option<String>,
    pub jobs: Vec<PipelineJobRun>,
}

#[derive(Clone, Debug, Deserialize, Serialize, PartialEq)]
#[serde(rename_all = "camelCase")]
pub struct PipelineRun {
    pub run_id: String,
    pub pipeline_id: String,
    pub pipeline_updated_at: String,
    pub repository_id: String,
    pub context_id: String,
    pub context_label: String,
    pub working_dir: String,
    pub branch: String,
    pub status: PipelineRunStatus,
    pub started_at: String,
    #[serde(default, skip_serializing_if = "Option::is_none")]
    pub ended_at: Option<String>,
    pub stages: Vec<PipelineStageRun>,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct PipelineWorkingContext {
    pub id: String,
    pub repo_name: String,
    pub label: String,
    pub branch: String,
    pub path: String,
    pub common_git_dir: String,
}

#[derive(Clone, Debug, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct StartPipelineRunRequest {
    pub run_id: String,
    pub pipeline: ProjectPipeline,
    pub context: PipelineWorkingContext,
    #[serde(default)]
    pub operations: Vec<Value>,
}

#[derive(Clone, Debug, Serialize)]
#[serde(rename_all = "camelCase", tag = "kind")]
pub enum PipelineEvent {
    RunUpdated {
        run: PipelineRun,
    },
    JobOutput {
        #[serde(rename = "jobId")]
        job_id: String,
        #[serde(rename = "processRunId")]
        process_run_id: String,
        data: String,
    },
}

struct ActivePipelineRun {
    cancelled: Arc<AtomicBool>,
    active_process_run_ids: Arc<Mutex<Vec<String>>>,
}

#[derive(Default)]
pub struct PipelineManager {
    active_runs: Arc<Mutex<HashMap<String, ActivePipelineRun>>>,
    history: Arc<Mutex<HashMap<String, PipelineRun>>>,
}

impl PipelineManager {
    fn record_snapshot(&self, run: &PipelineRun) {
        if let Ok(mut history) = self.history.lock() {
            history.insert(run.run_id.clone(), run.clone());
        }
    }
}

pub(crate) fn canonical_repository_id(common_git_dir: &str, path: &str) -> String {
    let trimmed = common_git_dir.trim();
    if !trimmed.is_empty() {
        trimmed.to_string()
    } else {
        path.trim().to_string()
    }
}

#[tauri::command]
pub fn load_pipeline<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    repository_id: String,
) -> Result<Option<ProjectPipeline>, String> {
    load_pipeline_at_path(&config_path(&app)?, &repository_id)
}

#[tauri::command]
pub fn save_pipeline<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    pipeline: ProjectPipeline,
) -> Result<ProjectPipeline, String> {
    save_pipeline_at_path(&config_path(&app)?, pipeline)
}

#[tauri::command]
pub fn list_pipeline_runs(
    manager: State<'_, PipelineManager>,
    repository_id: Option<String>,
) -> Result<Vec<PipelineRun>, String> {
    let history = manager
        .history
        .lock()
        .map_err(|_| "Pipeline history mutex poisoned")?;
    let mut runs = history
        .values()
        .filter(|run| {
            repository_id
                .as_deref()
                .is_none_or(|repo_id| run.repository_id == repo_id)
        })
        .cloned()
        .collect::<Vec<_>>();
    runs.sort_by(|left, right| right.started_at.cmp(&left.started_at));
    Ok(runs)
}

#[tauri::command]
pub fn cancel_pipeline_run(
    pipeline_manager: State<'_, PipelineManager>,
    process_manager: State<'_, ProcessManager>,
    run_id: String,
) -> Result<(), String> {
    let process_run_ids = request_pipeline_cancellation(&pipeline_manager.active_runs, &run_id)?;
    let mut stop_errors = Vec::new();
    for process_run_id in process_run_ids {
        if let Err(error) = process_manager.stop(&process_run_id)
            && !is_benign_stop_race(&error)
        {
            stop_errors.push(format!("{process_run_id}: {error}"));
        }
    }
    if !stop_errors.is_empty() {
        return Err(format!(
            "Cancelled pipeline run {run_id}, but failed to stop some processes: {}",
            stop_errors.join("; ")
        ));
    }
    Ok(())
}

fn request_pipeline_cancellation(
    active_runs: &Arc<Mutex<HashMap<String, ActivePipelineRun>>>,
    run_id: &str,
) -> Result<Vec<String>, String> {
    let active_runs = active_runs
        .lock()
        .map_err(|_| "Pipeline manager mutex poisoned")?;
    let active = active_runs
        .get(run_id)
        .ok_or_else(|| format!("Unknown active pipeline run: {run_id}"))?;
    // Set `cancelled` before snapshotting `active_process_run_ids` so any job
    // registering after the snapshot is guaranteed to observe `cancelled == true`
    // in its post-start check.
    active.cancelled.store(true, Ordering::SeqCst);
    let process_run_ids = active
        .active_process_run_ids
        .lock()
        .map_err(|_| "Pipeline active processes mutex poisoned")?
        .clone();
    Ok(process_run_ids)
}

fn is_benign_stop_race(error: &str) -> bool {
    error.starts_with("Unknown running process:") || error.ends_with("is still starting")
}

#[tauri::command]
pub fn start_pipeline_run<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    pipeline_manager: State<'_, PipelineManager>,
    process_manager: State<'_, ProcessManager>,
    request: StartPipelineRunRequest,
    on_event: Channel<PipelineEvent>,
) -> Result<PipelineRun, String> {
    if request.run_id.trim().is_empty() {
        return Err("Pipeline run ID cannot be empty".to_string());
    }

    let config = load_config_from_path(&config_path(&app)?)?;
    if !config.trusted_context_ids.contains(&request.context.id) {
        return Err(format!(
            "Repository is not trusted: {}",
            request.context.id
        ));
    }

    let resolved_ops = validate_pipeline_for_context(
        &request.pipeline,
        &request.context,
        &request.operations,
        &config.operations,
    )?;

    for stage in &request.pipeline.stages {
        for job in &stage.jobs {
            let operation = resolved_ops
                .get(&job.operation_id)
                .ok_or_else(|| format!("Missing operation: {}", job.operation_id))?;
            let probe_request = build_job_start_request(
                &format!("{}:{}", request.run_id, job.id),
                &request.context,
                operation,
                job,
                &utc_iso_timestamp(),
            );
            process_manager.validate_request(&app, &probe_request)?;
        }
    }

    let repository_id = canonical_repository_id(
        &request.context.common_git_dir,
        &request.context.path,
    );
    let initial_run = create_initial_pipeline_run(
        &request.run_id,
        &request.pipeline,
        &repository_id,
        &request.context,
        &resolved_ops,
        utc_iso_timestamp(),
    );

    let cancelled = Arc::new(AtomicBool::new(false));
    let active_process_run_ids = Arc::new(Mutex::new(Vec::new()));

    {
        let mut active_runs = pipeline_manager
            .active_runs
            .lock()
            .map_err(|_| "Pipeline manager mutex poisoned")?;
        if active_runs.contains_key(&request.run_id) {
            return Err(format!(
                "A pipeline run is already active for {}",
                request.run_id
            ));
        }
        active_runs.insert(
            request.run_id.clone(),
            ActivePipelineRun {
                cancelled: Arc::clone(&cancelled),
                active_process_run_ids: Arc::clone(&active_process_run_ids),
            },
        );
    }

    pipeline_manager.record_snapshot(&initial_run);
    send_pipeline_event(
        &on_event,
        PipelineEvent::RunUpdated {
            run: initial_run.clone(),
        },
    );

    let app_handle = app.clone();
    let process_manager = process_manager.inner().clone();
    let active_runs_map = Arc::clone(&pipeline_manager.active_runs);
    let history_map = Arc::clone(&pipeline_manager.history);
    let pipeline = request.pipeline;
    let context = request.context;

    let initial_run_for_thread = initial_run.clone();

    thread::spawn(move || {
        execute_pipeline(
            app_handle,
            process_manager,
            active_runs_map,
            history_map,
            initial_run_for_thread,
            pipeline,
            context,
            resolved_ops,
            cancelled,
            active_process_run_ids,
            on_event,
        );
    });

    Ok(initial_run)
}

fn load_pipeline_at_path(path: &Path, repository_id: &str) -> Result<Option<ProjectPipeline>, String> {
    let trimmed = repository_id.trim();
    if trimmed.is_empty() {
        return Err("Repository identity cannot be empty".to_string());
    }
    let config = load_config_from_path(path)?;
    Ok(config
        .pipelines
        .into_iter()
        .find(|pipeline| pipeline.repository_id == trimmed))
}

fn save_pipeline_at_path(
    path: &Path,
    mut pipeline: ProjectPipeline,
) -> Result<ProjectPipeline, String> {
    let repository_id = pipeline.repository_id.trim().to_string();
    if repository_id.is_empty() {
        return Err("Pipeline repositoryId cannot be empty".to_string());
    }
    if pipeline.id.trim().is_empty() {
        pipeline.id = format!("pipeline-{:x}", unix_millis());
    }
    pipeline.repository_id = repository_id.clone();
    pipeline.updated_at = utc_iso_timestamp();

    let mut config = load_config_from_path(path)?;
    if let Some(existing) = config
        .pipelines
        .iter_mut()
        .find(|existing| existing.repository_id == repository_id)
    {
        *existing = pipeline.clone();
    } else {
        config.pipelines.push(pipeline.clone());
    }
    save_config_to_path(path, &config)?;
    Ok(pipeline)
}

fn validate_pipeline_for_context(
    pipeline: &ProjectPipeline,
    context: &PipelineWorkingContext,
    provided_operations: &[Value],
    saved_operations: &[Value],
) -> Result<HashMap<String, Value>, String> {
    let has_jobs = pipeline.stages.iter().any(|stage| !stage.jobs.is_empty());
    if !has_jobs {
        return Err("Pipeline must contain at least one job".to_string());
    }

    let expected_repo_id = canonical_repository_id(&context.common_git_dir, &context.path);
    if !pipeline.repository_id.trim().is_empty() && pipeline.repository_id != expected_repo_id {
        return Err(format!(
            "Pipeline repository {} does not match selected repository {}",
            pipeline.repository_id, expected_repo_id
        ));
    }

    let mut seen_job_ids = HashSet::new();
    let mut resolved = HashMap::new();
    for stage in &pipeline.stages {
        for job in &stage.jobs {
            if job.id.trim().is_empty() {
                return Err("Pipeline job ID cannot be empty".to_string());
            }
            if !seen_job_ids.insert(job.id.as_str()) {
                return Err(format!("Duplicate pipeline job ID: {}", job.id));
            }
            if resolved.contains_key(&job.operation_id) {
                continue;
            }
            let operation = provided_operations
                .iter()
                .chain(saved_operations.iter())
                .find(|op| op.get("id").and_then(Value::as_str) == Some(job.operation_id.as_str()))
                .cloned()
                .ok_or_else(|| {
                    format!("Referenced operation does not exist: {}", job.operation_id)
                })?;

            let name = operation
                .get("name")
                .and_then(Value::as_str)
                .unwrap_or(&job.operation_id);

            if operation.get("hidden").and_then(Value::as_bool) == Some(true) {
                return Err(format!(
                    "Referenced operation \"{name}\" is hidden for this repository"
                ));
            }

            if let Some(owner_repo) = operation.get("ownerRepo").and_then(Value::as_str)
                && !owner_repo.is_empty()
                && owner_repo != context.repo_name
            {
                return Err(format!(
                    "Operation \"{name}\" belongs to \"{owner_repo}\", not \"{}\"",
                    context.repo_name
                ));
            }

            validate_operation(operation.clone(), context.path.clone())?;
            resolved.insert(job.operation_id.clone(), operation);
        }
    }

    Ok(resolved)
}

fn create_initial_pipeline_run(
    run_id: &str,
    pipeline: &ProjectPipeline,
    repository_id: &str,
    context: &PipelineWorkingContext,
    resolved_ops: &HashMap<String, Value>,
    started_at: String,
) -> PipelineRun {
    let stages = pipeline
        .stages
        .iter()
        .map(|stage| PipelineStageRun {
            stage_id: stage.id.clone(),
            stage_name: stage.name.clone(),
            status: PipelineStageStatus::Queued,
            started_at: None,
            ended_at: None,
            jobs: stage
                .jobs
                .iter()
                .map(|job| {
                    let operation_name = resolved_ops
                        .get(&job.operation_id)
                        .and_then(|op| op.get("name"))
                        .and_then(Value::as_str)
                        .unwrap_or(&job.operation_id)
                        .to_string();
                    PipelineJobRun {
                        job_id: job.id.clone(),
                        operation_id: job.operation_id.clone(),
                        operation_name,
                        process_run_id: None,
                        status: PipelineJobStatus::Queued,
                        started_at: None,
                        ended_at: None,
                        exit_code: None,
                        error_summary: None,
                    }
                })
                .collect(),
        })
        .collect();

    PipelineRun {
        run_id: run_id.to_string(),
        pipeline_id: pipeline.id.clone(),
        pipeline_updated_at: pipeline.updated_at.clone(),
        repository_id: repository_id.to_string(),
        context_id: context.id.clone(),
        context_label: context.label.clone(),
        working_dir: context.path.clone(),
        branch: context.branch.clone(),
        status: PipelineRunStatus::Running,
        started_at,
        ended_at: None,
        stages,
    }
}

fn build_job_start_request(
    process_run_id: &str,
    context: &PipelineWorkingContext,
    operation: &Value,
    job: &PipelineJob,
    started_at: &str,
) -> StartRunRequest {
    let op_name = operation
        .get("name")
        .and_then(Value::as_str)
        .unwrap_or(&job.operation_id);
    let pty = operation
        .get("mode")
        .and_then(Value::as_str)
        .is_some_and(|mode| mode == "long-running");

    StartRunRequest {
        run_id: process_run_id.to_string(),
        context_id: context.id.clone(),
        operation: operation.clone(),
        values: job.values.clone(),
        pty,
        started_at: started_at.to_string(),
        context_label: context.label.clone(),
        branch: context.branch.clone(),
        command: op_name.to_string(),
    }
}

enum JobCompletion {
    Finished {
        job_id: String,
        status: PipelineJobStatus,
        exit_code: Option<u32>,
        error_summary: Option<String>,
    },
}

#[allow(clippy::too_many_arguments)]
fn execute_pipeline<R: tauri::Runtime>(
    app: tauri::AppHandle<R>,
    process_manager: ProcessManager,
    active_runs: Arc<Mutex<HashMap<String, ActivePipelineRun>>>,
    history: Arc<Mutex<HashMap<String, PipelineRun>>>,
    mut run: PipelineRun,
    pipeline: ProjectPipeline,
    context: PipelineWorkingContext,
    resolved_ops: HashMap<String, Value>,
    cancelled: Arc<AtomicBool>,
    active_process_run_ids: Arc<Mutex<Vec<String>>>,
    on_event: Channel<PipelineEvent>,
) {
    let mut pipeline_failed = false;

    for (stage_index, stage) in pipeline.stages.iter().enumerate() {
        if cancelled.load(Ordering::SeqCst) || pipeline_failed {
            mark_stage_skipped(&mut run.stages[stage_index]);
            emit_run_update(&history, &on_event, &run);
            continue;
        }

        let stage_failed = run_stage(
            &app,
            &process_manager,
            &history,
            &mut run,
            stage_index,
            stage,
            &context,
            &resolved_ops,
            &cancelled,
            &active_process_run_ids,
            &on_event,
        );
        if stage_failed {
            pipeline_failed = true;
        }
    }

    run.status = if cancelled.load(Ordering::SeqCst) {
        PipelineRunStatus::Cancelled
    } else if pipeline_failed {
        PipelineRunStatus::Failed
    } else {
        PipelineRunStatus::Passed
    };
    run.ended_at = Some(utc_iso_timestamp());

    if let Ok(mut active) = active_runs.lock() {
        active.remove(&run.run_id);
    }
    emit_run_update(&history, &on_event, &run);
}

#[allow(clippy::too_many_arguments)]
fn run_stage<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    process_manager: &ProcessManager,
    history: &Arc<Mutex<HashMap<String, PipelineRun>>>,
    run: &mut PipelineRun,
    stage_index: usize,
    stage: &PipelineStage,
    context: &PipelineWorkingContext,
    resolved_ops: &HashMap<String, Value>,
    cancelled: &Arc<AtomicBool>,
    active_process_run_ids: &Arc<Mutex<Vec<String>>>,
    on_event: &Channel<PipelineEvent>,
) -> bool {
    run.stages[stage_index].status = PipelineStageStatus::Running;
    run.stages[stage_index].started_at = Some(utc_iso_timestamp());

    if stage.jobs.is_empty() {
        run.stages[stage_index].status = PipelineStageStatus::Passed;
        run.stages[stage_index].ended_at = Some(utc_iso_timestamp());
        emit_run_update(history, on_event, run);
        return false;
    }

    let (tx, rx) = mpsc::channel::<JobCompletion>();
    let mut started_count = 0usize;
    let mut stage_failed = false;

    for (job_index, job) in stage.jobs.iter().enumerate() {
        if cancelled.load(Ordering::SeqCst) {
            run.stages[stage_index].jobs[job_index].status = PipelineJobStatus::Skipped;
            continue;
        }

        let Some(operation) = resolved_ops.get(&job.operation_id) else {
            run.stages[stage_index].jobs[job_index].status = PipelineJobStatus::Failed;
            run.stages[stage_index].jobs[job_index].ended_at = Some(utc_iso_timestamp());
            run.stages[stage_index].jobs[job_index].error_summary =
                Some(format!("Missing operation: {}", job.operation_id));
            stage_failed = true;
            continue;
        };

        let spawned = spawn_pipeline_job(
            app,
            process_manager,
            &run.run_id,
            &mut run.stages[stage_index].jobs[job_index],
            job,
            operation,
            context,
            cancelled,
            active_process_run_ids,
            &tx,
            on_event,
        );
        match spawned {
            Ok(()) => started_count += 1,
            Err(error) => {
                run.stages[stage_index].jobs[job_index].status = PipelineJobStatus::Failed;
                run.stages[stage_index].jobs[job_index].ended_at = Some(utc_iso_timestamp());
                run.stages[stage_index].jobs[job_index].error_summary = Some(error);
                stage_failed = true;
            }
        }
    }

    emit_run_update(history, on_event, run);

    for _ in 0..started_count {
        let Ok(JobCompletion::Finished {
            job_id,
            status,
            exit_code,
            error_summary,
        }) = rx.recv()
        else {
            break;
        };

        if let Some(job_run) = run.stages[stage_index]
            .jobs
            .iter_mut()
            .find(|item| item.job_id == job_id)
        {
            apply_job_completion(job_run, status, exit_code, error_summary);
        }

        if status == PipelineJobStatus::Failed {
            stage_failed = true;
        }
        emit_run_update(history, on_event, run);
    }

    let stage_status = compute_stage_status(
        &run.stages[stage_index].jobs,
        cancelled.load(Ordering::SeqCst),
    );
    if stage_status == PipelineStageStatus::Failed {
        stage_failed = true;
    }
    run.stages[stage_index].status = stage_status;
    run.stages[stage_index].ended_at = Some(utc_iso_timestamp());
    emit_run_update(history, on_event, run);
    stage_failed
}

#[allow(clippy::too_many_arguments)]
fn spawn_pipeline_job<R: tauri::Runtime>(
    app: &tauri::AppHandle<R>,
    process_manager: &ProcessManager,
    pipeline_run_id: &str,
    job_run: &mut PipelineJobRun,
    job: &PipelineJob,
    operation: &Value,
    context: &PipelineWorkingContext,
    cancelled: &Arc<AtomicBool>,
    active_process_run_ids: &Arc<Mutex<Vec<String>>>,
    tx: &mpsc::Sender<JobCompletion>,
    on_event: &Channel<PipelineEvent>,
) -> Result<(), String> {
    let process_run_id = format!("{pipeline_run_id}:{}", job.id);
    let job_started = utc_iso_timestamp();
    let start_request =
        build_job_start_request(&process_run_id, context, operation, job, &job_started);

    job_run.process_run_id = Some(process_run_id.clone());
    job_run.status = PipelineJobStatus::Running;
    job_run.started_at = Some(job_started);

    if let Ok(mut ids) = active_process_run_ids.lock() {
        ids.push(process_run_id.clone());
    }

    let on_event_for_sink = on_event.clone();
    let sink = make_job_event_sink(
        job.id.clone(),
        process_run_id.clone(),
        Arc::clone(active_process_run_ids),
        tx.clone(),
        Arc::new(move |event| send_pipeline_event(&on_event_for_sink, event)),
    );

    if let Err(error) = process_manager.start_with_sink(app, start_request, sink) {
        remove_active_process_id(active_process_run_ids, &process_run_id);
        return Err(error);
    }

    // Close the startup/cancellation race window: if cancellation arrived while
    // `start_with_sink` was spawning the child, terminate it immediately.
    // Keep `process_run_id` registered and return `Ok(())` even if `stop()` fails
    // so the stage still waits for the running process instead of orphaning it.
    if cancelled.load(Ordering::SeqCst) {
        apply_post_start_cancellation(process_manager.stop(&process_run_id), job_run);
    }

    Ok(())
}

fn apply_post_start_cancellation(stop_result: Result<(), String>, job_run: &mut PipelineJobRun) {
    if let Err(error) = stop_result
        && !error.starts_with("Unknown running process:")
    {
        job_run.error_summary = Some(format!(
            "Pipeline cancelled during startup, but failed to stop job process: {error}"
        ));
    }
}

fn apply_job_completion(
    job_run: &mut PipelineJobRun,
    status: PipelineJobStatus,
    exit_code: Option<u32>,
    error_summary: Option<String>,
) {
    job_run.status = status;
    job_run.ended_at = Some(utc_iso_timestamp());
    job_run.exit_code = exit_code;
    job_run.error_summary = match (job_run.error_summary.take(), error_summary) {
        (Some(existing), Some(new_err)) => Some(format!("{existing}; {new_err}")),
        (Some(existing), None) => Some(existing),
        (None, new_err) => new_err,
    };
}

fn make_job_event_sink(
    job_id: String,
    process_run_id: String,
    active_process_run_ids: Arc<Mutex<Vec<String>>>,
    tx: mpsc::Sender<JobCompletion>,
    emit_event: Arc<dyn Fn(PipelineEvent) + Send + Sync>,
) -> Arc<dyn Fn(ProcessEvent) + Send + Sync> {
    let completed_sent = Arc::new(AtomicBool::new(false));
    Arc::new(move |event| match event {
        ProcessEvent::Started => {}
        ProcessEvent::Warning { message } => {
            eprintln!("Pipeline job {job_id} ({process_run_id}) warning: {message}");
        }
        ProcessEvent::Output { data } => {
            emit_event(PipelineEvent::JobOutput {
                job_id: job_id.clone(),
                process_run_id: process_run_id.clone(),
                data,
            });
        }
        ProcessEvent::Completed { exit_code } => {
            if !completed_sent.swap(true, Ordering::SeqCst) {
                remove_active_process_id(&active_process_run_ids, &process_run_id);
                let (status, error_summary) = if exit_code == 0 {
                    (PipelineJobStatus::Passed, None)
                } else {
                    (
                        PipelineJobStatus::Failed,
                        Some(format!("Exited with code {exit_code}")),
                    )
                };
                let _ = tx.send(JobCompletion::Finished {
                    job_id: job_id.clone(),
                    status,
                    exit_code: Some(exit_code),
                    error_summary,
                });
            }
        }
        ProcessEvent::Stopped => {
            if !completed_sent.swap(true, Ordering::SeqCst) {
                remove_active_process_id(&active_process_run_ids, &process_run_id);
                let _ = tx.send(JobCompletion::Finished {
                    job_id: job_id.clone(),
                    status: PipelineJobStatus::Cancelled,
                    exit_code: None,
                    error_summary: Some("Cancelled by user".to_string()),
                });
            }
        }
        ProcessEvent::Error { message } => {
            if !completed_sent.swap(true, Ordering::SeqCst) {
                remove_active_process_id(&active_process_run_ids, &process_run_id);
                let _ = tx.send(JobCompletion::Finished {
                    job_id: job_id.clone(),
                    status: PipelineJobStatus::Failed,
                    exit_code: None,
                    error_summary: Some(message),
                });
            }
        }
    })
}

fn mark_stage_skipped(stage: &mut PipelineStageRun) {
    stage.status = PipelineStageStatus::Skipped;
    for job in &mut stage.jobs {
        if job.status == PipelineJobStatus::Queued {
            job.status = PipelineJobStatus::Skipped;
        }
    }
}

fn compute_stage_status(jobs: &[PipelineJobRun], was_cancelled: bool) -> PipelineStageStatus {
    if jobs.iter().any(|job| job.status == PipelineJobStatus::Failed) {
        PipelineStageStatus::Failed
    } else if was_cancelled
        || jobs
            .iter()
            .any(|job| job.status == PipelineJobStatus::Cancelled)
    {
        PipelineStageStatus::Cancelled
    } else {
        PipelineStageStatus::Passed
    }
}

fn remove_active_process_id(active_ids: &Arc<Mutex<Vec<String>>>, process_run_id: &str) {
    if let Ok(mut ids) = active_ids.lock() {
        ids.retain(|id| id != process_run_id);
    }
}

fn emit_run_update(
    history: &Arc<Mutex<HashMap<String, PipelineRun>>>,
    on_event: &Channel<PipelineEvent>,
    run: &PipelineRun,
) {
    if let Ok(mut history) = history.lock() {
        history.insert(run.run_id.clone(), run.clone());
    }
    send_pipeline_event(on_event, PipelineEvent::RunUpdated { run: run.clone() });
}

fn send_pipeline_event(channel: &Channel<PipelineEvent>, event: PipelineEvent) {
    if let Err(error) = channel.send(event) {
        eprintln!("Could not send pipeline event: {error}");
    }
}

fn unix_millis() -> u128 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|duration| duration.as_millis())
        .unwrap_or(0)
}

fn utc_iso_timestamp() -> String {
    let duration = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .unwrap_or_default();
    let total_seconds = duration.as_secs();
    let millis = duration.subsec_millis();
    let days = (total_seconds / 86_400) as i64;
    let seconds_of_day = total_seconds % 86_400;
    let hour = seconds_of_day / 3_600;
    let minute = (seconds_of_day % 3_600) / 60;
    let second = seconds_of_day % 60;

    // Civil-from-days algorithm (Howard Hinnant)
    let z = days + 719_468;
    let era = if z >= 0 { z } else { z - 146_096 } / 146_097;
    let doe = (z - era * 146_097) as u64;
    let yoe = (doe - doe / 1_460 + doe / 36_524 - doe / 146_096) / 365;
    let y = (yoe as i64) + era * 400;
    let doy = doe - (365 * yoe + yoe / 4 - yoe / 100);
    let mp = (5 * doy + 2) / 153;
    let d = doy - (153 * mp + 2) / 5 + 1;
    let m = if mp < 10 { mp + 3 } else { mp - 9 };
    let year = y + if m <= 2 { 1 } else { 0 };

    format!("{year:04}-{m:02}-{d:02}T{hour:02}:{minute:02}:{second:02}.{millis:03}Z")
}

#[cfg(test)]
mod tests {
    use std::{
        fs,
        path::PathBuf,
        sync::atomic::{AtomicUsize, Ordering},
    };

    use serde_json::json;

    use super::*;

    static NEXT_TEST_ID: AtomicUsize = AtomicUsize::new(0);

    fn temp_dir(prefix: &str) -> PathBuf {
        let seq = NEXT_TEST_ID.fetch_add(1, Ordering::Relaxed);
        let dir = std::env::temp_dir().join(format!("{prefix}-{}-{seq}", std::process::id()));
        fs::create_dir_all(&dir).unwrap();
        dir
    }

    fn sample_context(path: &Path, common_git_dir: &str) -> PipelineWorkingContext {
        PipelineWorkingContext {
            id: path.to_string_lossy().into_owned(),
            repo_name: "dev-dock".to_string(),
            label: "dev-dock".to_string(),
            branch: "main".to_string(),
            path: path.to_string_lossy().into_owned(),
            common_git_dir: common_git_dir.to_string(),
        }
    }

    fn sample_pipeline(repository_id: &str) -> ProjectPipeline {
        ProjectPipeline {
            id: "pipeline-1".to_string(),
            repository_id: repository_id.to_string(),
            stages: vec![
                PipelineStage {
                    id: "stage-1".to_string(),
                    name: "Fast checks".to_string(),
                    jobs: vec![PipelineJob {
                        id: "job-1".to_string(),
                        operation_id: "op-1".to_string(),
                        values: HashMap::new(),
                        preset_id: None,
                        unknown: Map::new(),
                    }],
                    unknown: Map::new(),
                },
                PipelineStage {
                    id: "stage-2".to_string(),
                    name: "Tests".to_string(),
                    jobs: vec![PipelineJob {
                        id: "job-2".to_string(),
                        operation_id: "op-2".to_string(),
                        values: HashMap::new(),
                        preset_id: None,
                        unknown: Map::new(),
                    }],
                    unknown: Map::new(),
                },
            ],
            updated_at: "2026-01-01T00:00:00.000Z".to_string(),
            unknown: Map::new(),
        }
    }

    #[test]
    fn saves_and_loads_pipeline_by_canonical_repository_id_across_worktrees() {
        let dir = temp_dir("dev-dock-pipeline-config");
        let config_file = dir.join("devdock.json");
        let canonical_git = "/Users/dev/repos/app/.git";

        let saved = save_pipeline_at_path(&config_file, sample_pipeline(canonical_git)).unwrap();
        assert_eq!(saved.repository_id, canonical_git);

        let loaded = load_pipeline_at_path(&config_file, canonical_git)
            .unwrap()
            .expect("pipeline should be found");
        assert_eq!(loaded.id, "pipeline-1");
        assert_eq!(loaded.stages.len(), 2);

        // Updating for the same canonical repository replaces rather than duplicates
        let mut updated = loaded.clone();
        updated.stages[0].name = "Updated checks".to_string();
        save_pipeline_at_path(&config_file, updated).unwrap();
        let config = load_config_from_path(&config_file).unwrap();
        assert_eq!(config.pipelines.len(), 1);
        assert_eq!(config.pipelines[0].stages[0].name, "Updated checks");

        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn validates_operations_existence_visibility_and_applicability() {
        let dir = temp_dir("dev-dock-pipeline-validation");
        let context = sample_context(&dir, "/tmp/repo/.git");
        let pipeline = sample_pipeline("/tmp/repo/.git");

        // Missing operation
        let err = validate_pipeline_for_context(&pipeline, &context, &[], &[]).unwrap_err();
        assert!(err.contains("does not exist"));

        // Hidden operation
        let ops_hidden = vec![
            json!({"id": "op-1", "name": "Build", "source": "discovered", "hidden": true}),
            json!({"id": "op-2", "name": "Test", "source": "discovered"}),
        ];
        let err = validate_pipeline_for_context(&pipeline, &context, &ops_hidden, &[]).unwrap_err();
        assert!(err.contains("hidden"));

        // Wrong repository owner
        let ops_wrong_repo = vec![
            json!({"id": "op-1", "name": "Build", "source": "discovered", "ownerRepo": "other-repo"}),
            json!({"id": "op-2", "name": "Test", "source": "discovered"}),
        ];
        let err =
            validate_pipeline_for_context(&pipeline, &context, &ops_wrong_repo, &[]).unwrap_err();
        assert!(err.contains("other-repo"));

        // Valid operations
        let ops_valid = vec![
            json!({"id": "op-1", "name": "Build", "source": "discovered", "ownerRepo": "dev-dock"}),
            json!({"id": "op-2", "name": "Test", "source": "script-library"}),
        ];
        let resolved =
            validate_pipeline_for_context(&pipeline, &context, &ops_valid, &[]).unwrap();
        assert_eq!(resolved.len(), 2);

        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn computes_stage_status_and_skips_later_stages_on_failure_or_cancel() {
        let failed_jobs = vec![
            PipelineJobRun {
                job_id: "j1".to_string(),
                operation_id: "op1".to_string(),
                operation_name: "Build".to_string(),
                process_run_id: Some("r1".to_string()),
                status: PipelineJobStatus::Passed,
                started_at: None,
                ended_at: None,
                exit_code: Some(0),
                error_summary: None,
            },
            PipelineJobRun {
                job_id: "j2".to_string(),
                operation_id: "op2".to_string(),
                operation_name: "Lint".to_string(),
                process_run_id: Some("r2".to_string()),
                status: PipelineJobStatus::Failed,
                started_at: None,
                ended_at: None,
                exit_code: Some(1),
                error_summary: Some("Exited with code 1".to_string()),
            },
        ];
        assert_eq!(
            compute_stage_status(&failed_jobs, false),
            PipelineStageStatus::Failed
        );

        let cancelled_jobs = vec![PipelineJobRun {
            job_id: "j1".to_string(),
            operation_id: "op1".to_string(),
            operation_name: "Build".to_string(),
            process_run_id: Some("r1".to_string()),
            status: PipelineJobStatus::Cancelled,
            started_at: None,
            ended_at: None,
            exit_code: None,
            error_summary: Some("Cancelled by user".to_string()),
        }];
        assert_eq!(
            compute_stage_status(&cancelled_jobs, true),
            PipelineStageStatus::Cancelled
        );

        let mut skipped_stage = PipelineStageRun {
            stage_id: "s2".to_string(),
            stage_name: "Tests".to_string(),
            status: PipelineStageStatus::Queued,
            started_at: None,
            ended_at: None,
            jobs: vec![PipelineJobRun {
                job_id: "j3".to_string(),
                operation_id: "op3".to_string(),
                operation_name: "Test".to_string(),
                process_run_id: None,
                status: PipelineJobStatus::Queued,
                started_at: None,
                ended_at: None,
                exit_code: None,
                error_summary: None,
            }],
        };
        mark_stage_skipped(&mut skipped_stage);
        assert_eq!(skipped_stage.status, PipelineStageStatus::Skipped);
        assert_eq!(skipped_stage.jobs[0].status, PipelineJobStatus::Skipped);
    }

    #[test]
    fn rejects_duplicate_job_ids_before_execution() {
        let dir = temp_dir("dev-dock-dup-job-ids");
        let context = sample_context(&dir, "/tmp/repo/.git");
        let mut pipeline = sample_pipeline("/tmp/repo/.git");
        pipeline.stages[1].jobs[0].id = "job-1".to_string();

        let ops = vec![
            json!({"id": "op-1", "name": "Build", "source": "discovered"}),
            json!({"id": "op-2", "name": "Test", "source": "discovered"}),
        ];

        let err = validate_pipeline_for_context(&pipeline, &context, &ops, &[]).unwrap_err();
        assert!(err.contains("Duplicate pipeline job ID"));

        fs::remove_dir_all(dir).unwrap();
    }

    #[test]
    fn job_event_sink_ignores_non_terminal_warnings_and_handles_completion() {
        let (tx, rx) = mpsc::channel();
        let active_ids = Arc::new(Mutex::new(vec!["run:job-1".to_string()]));
        let sink = make_job_event_sink(
            "job-1".to_string(),
            "run:job-1".to_string(),
            Arc::clone(&active_ids),
            tx,
            Arc::new(|_| {}),
        );

        sink(ProcessEvent::Warning {
            message: "Could not persist run: disk full".to_string(),
        });
        assert!(rx.try_recv().is_err());
        assert_eq!(active_ids.lock().unwrap().len(), 1);

        sink(ProcessEvent::Completed { exit_code: 0 });
        let JobCompletion::Finished {
            job_id,
            status,
            exit_code,
            error_summary,
        } = rx.recv().unwrap();
        assert_eq!(job_id, "job-1");
        assert_eq!(status, PipelineJobStatus::Passed);
        assert_eq!(exit_code, Some(0));
        assert!(error_summary.is_none());
        assert!(active_ids.lock().unwrap().is_empty());
    }

    #[test]
    fn stop_race_classifier_distinguishes_benign_races_from_os_errors() {
        assert!(is_benign_stop_race("Unknown running process: r1"));
        assert!(is_benign_stop_race("Process r1 is still starting"));
        assert!(!is_benign_stop_race("Could not terminate process group 42: EPERM"));
    }

    #[test]
    fn post_start_cancellation_failure_preserves_tracking_and_error_summary() {
        let mut job_run = PipelineJobRun {
            job_id: "job-1".to_string(),
            operation_id: "op-1".to_string(),
            operation_name: "Build".to_string(),
            process_run_id: Some("run-1:job-1".to_string()),
            status: PipelineJobStatus::Running,
            started_at: Some("2026-01-01T00:00:00.000Z".to_string()),
            ended_at: None,
            exit_code: None,
            error_summary: None,
        };

        // Simulate cancellation arriving during startup and stop() failing with EPERM.
        apply_post_start_cancellation(
            Err("Could not terminate process group 42: EPERM".to_string()),
            &mut job_run,
        );
        assert!(
            job_run
                .error_summary
                .as_deref()
                .unwrap()
                .contains("failed to stop job process")
        );

        // When the process eventually exits 0, the cancellation-failure warning is preserved.
        apply_job_completion(&mut job_run, PipelineJobStatus::Passed, Some(0), None);
        assert_eq!(job_run.status, PipelineJobStatus::Passed);
        assert!(
            job_run
                .error_summary
                .as_deref()
                .unwrap()
                .contains("Pipeline cancelled during startup, but failed to stop job process")
        );
    }

    #[test]
    fn cancellation_sets_flag_before_snapshot_closing_startup_race() {
        use std::sync::Barrier;

        let active_runs = Arc::new(Mutex::new(HashMap::new()));
        let cancelled = Arc::new(AtomicBool::new(false));
        let active_process_run_ids = Arc::new(Mutex::new(vec!["run-1:job-existing".to_string()]));

        active_runs.lock().unwrap().insert(
            "run-1".to_string(),
            ActivePipelineRun {
                cancelled: Arc::clone(&cancelled),
                active_process_run_ids: Arc::clone(&active_process_run_ids),
            },
        );

        let barrier = Arc::new(Barrier::new(2));
        let barrier_worker = Arc::clone(&barrier);
        let ids_worker = Arc::clone(&active_process_run_ids);
        let cancelled_worker = Arc::clone(&cancelled);

        // Worker thread waits until cancellation has completed its snapshot, then
        // registers a new process ID and performs the post-start cancellation check.
        let handle = thread::spawn(move || {
            barrier_worker.wait();
            ids_worker
                .lock()
                .unwrap()
                .push("run-1:job-late".to_string());
            cancelled_worker.load(Ordering::SeqCst)
        });

        let snapshot = request_pipeline_cancellation(&active_runs, "run-1").unwrap();
        assert_eq!(snapshot, vec!["run-1:job-existing".to_string()]);
        assert!(cancelled.load(Ordering::SeqCst));

        barrier.wait();
        let saw_cancelled_after_snapshot = handle.join().unwrap();
        assert!(saw_cancelled_after_snapshot);
    }
}
