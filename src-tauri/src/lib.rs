pub mod models;
pub mod storage;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            storage::load_vault,
            storage::save_vault,
            storage::export_encrypted_vault,
            storage::import_encrypted_vault,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
