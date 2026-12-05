pub mod auth;
pub mod models;
pub mod storage;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(auth::AuthSessionState::default())
        .plugin(tauri_plugin_opener::init())
        .invoke_handler(tauri::generate_handler![
            storage::load_vault,
            storage::save_vault,
            storage::export_encrypted_vault,
            storage::import_encrypted_vault,
            auth::start_social_auth,
            auth::complete_social_auth,
            auth::start_oidc_auth,
            auth::poll_oidc_auth,
            auth::refresh_account_token,
            auth::check_account_usage,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
