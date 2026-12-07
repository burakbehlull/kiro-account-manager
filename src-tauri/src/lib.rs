pub mod auth;
pub mod kiro_ide;
pub mod machine_id;
pub mod models;
pub mod proxy;
pub mod storage;
pub mod tray;
pub mod updater;

#[cfg_attr(mobile, tauri::mobile_entry_point)]
pub fn run() {
    tauri::Builder::default()
        .manage(auth::AuthSessionState::default())
        .manage(proxy::server::ProxyStateHandle::default())
        .plugin(tauri_plugin_opener::init())
        .setup(|app| {
            let _ = tray::setup_tray(app.handle());
            Ok(())
        })
        .invoke_handler(tauri::generate_handler![
            storage::load_vault,
            storage::save_vault,
            storage::export_encrypted_vault,
            storage::import_encrypted_vault,
            auth::start_social_auth,
            auth::complete_social_auth,
            auth::cancel_social_auth,
            auth::start_oidc_auth,
            auth::poll_oidc_auth,
            auth::refresh_account_token,
            auth::check_account_usage,
            kiro_ide::switch_to_kiro_ide,
            kiro_ide::rollback_kiro_ide,
            kiro_ide::check_kiro_running,
            kiro_ide::import_from_kiro_ide,
            machine_id::generate_random_machine_id,
            machine_id::get_machine_id_info,
            machine_id::set_os_machine_id,
            machine_id::restore_original_machine_id,
            proxy::server::start_proxy,
            proxy::server::stop_proxy,
            proxy::server::get_proxy_status,
            proxy::server::update_proxy_pool,
            tray::update_tray_tooltip,
            updater::check_for_updates,
        ])
        .run(tauri::generate_context!())
        .expect("error while running tauri application");
}
