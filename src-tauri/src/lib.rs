mod config;
mod file_utility;
mod library_scripts;
mod operation_validation;
mod pipelines;
mod process_manager;
mod providers;
pub mod repositories;
mod script_discovery;
mod vscode;
use tauri::Manager;

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/

#[tauri::command]
fn get_app_version<R: tauri::Runtime>(app: tauri::AppHandle<R>) -> String {
    app.package_info().version.to_string()
}

pub fn run() {
    let app = tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .manage(process_manager::ProcessManager::default())
        .manage(pipelines::PipelineManager::default())
        .plugin(tauri_plugin_dialog::init())
        .invoke_handler(tauri::generate_handler![
            config::load_workbench_config,
            config::save_global_settings,
            config::create_group,
            config::rename_group,
            config::delete_group,
            config::assign_context_group,
            config::reorder_groups,
            config::reorder_contexts,
            config::set_context_trusted,
            config::register_operation,
            config::remove_operation,
            config::save_operation_preset,
            config::save_context_env_overrides,
            library_scripts::list_library_scripts,
            library_scripts::create_library_script,
            operation_validation::validate_operation,
            process_manager::start_run,
            process_manager::resize_pty,
            process_manager::stop_run,
            process_manager::list_recent_runs,
            pipelines::load_pipeline,
            pipelines::save_pipeline,
            pipelines::start_pipeline_run,
            pipelines::cancel_pipeline_run,
            pipelines::list_pipeline_runs,
            providers::resolve_provider_choices,
            repositories::discover_repositories,
            repositories::load_cached_repositories,
            repositories::inspect_repository_details,
            repositories::refresh_repository_git,
            script_discovery::discover_local_scripts,
            vscode::open_repository_in_vscode,
            file_utility::reveal_in_file_manager,
            get_app_version,
        ])
        .build(tauri::generate_context!())
        .expect("error while building tauri application");

    app.run(|app_handle, event| {
        if matches!(event, tauri::RunEvent::Exit) {
            app_handle
                .state::<process_manager::ProcessManager>()
                .stop_all();
        }
    });
}
