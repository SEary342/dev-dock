mod config;
mod library_scripts;
mod operation_validation;
mod providers;
pub mod repositories;
mod script_discovery;
mod vscode;

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_dialog::init())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            config::load_workbench_config,
            config::save_global_settings,
            config::create_group,
            config::rename_group,
            config::delete_group,
            config::assign_context_group,
            config::set_context_trusted,
            config::register_operation,
            config::remove_operation,
            config::save_operation_preset,
            config::save_context_env_overrides,
            config::register_library_script,
            library_scripts::list_library_scripts,
            library_scripts::create_library_script,
            operation_validation::validate_operation,
            providers::resolve_provider_choices,
            repositories::discover_repositories,
            repositories::refresh_repository_git,
            script_discovery::discover_local_scripts,
            vscode::open_repository_in_vscode
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
