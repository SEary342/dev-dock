pub mod repositories;
mod vscode;

// Learn more about Tauri commands at https://tauri.app/develop/calling-rust/

pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            repositories::discover_repositories,
            vscode::open_repository_in_vscode
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
