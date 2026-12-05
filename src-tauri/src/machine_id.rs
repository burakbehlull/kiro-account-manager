use serde::{Deserialize, Serialize};
use std::fs;
use std::path::PathBuf;
use tauri::{AppHandle, Manager};
use uuid::Uuid;

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct MachineIdInfo {
    pub current_id: String,
    pub original_id: Option<String>,
    pub os: String,
}

fn backup_file(app: &AppHandle) -> Result<PathBuf, String> {
    let dir = app.path().app_data_dir().map_err(|e| e.to_string())?;
    fs::create_dir_all(&dir).map_err(|e| e.to_string())?;
    Ok(dir.join("original_machine_id.txt"))
}

#[tauri::command]
pub fn generate_random_machine_id() -> String {
    Uuid::new_v4().to_string().to_lowercase()
}

#[tauri::command]
pub fn get_machine_id_info(app: AppHandle) -> Result<MachineIdInfo, String> {
    let current_id = read_os_machine_id()?;
    let bak = backup_file(&app)?;
    let original_id = if bak.exists() {
        fs::read_to_string(&bak).ok().map(|s| s.trim().to_string())
    } else {
        // İlk okumada orijinal Machine ID'yi otomatik yedekle
        let _ = fs::write(&bak, &current_id);
        Some(current_id.clone())
    };

    Ok(MachineIdInfo {
        current_id,
        original_id,
        os: std::env::consts::OS.to_string(),
    })
}

#[tauri::command]
pub fn set_os_machine_id(app: AppHandle, new_id: String) -> Result<MachineIdInfo, String> {
    let cleaned = new_id.trim().to_lowercase();
    if cleaned.len() < 8 {
        return Err("Geçersiz Machine ID formatı".to_string());
    }

    // Yedek yoksa önce mevcut ID'yi yedekle
    let bak = backup_file(&app)?;
    if !bak.exists() {
        if let Ok(curr) = read_os_machine_id() {
            let _ = fs::write(&bak, curr);
        }
    }

    write_os_machine_id(&cleaned)?;
    get_machine_id_info(app)
}

#[tauri::command]
pub fn restore_original_machine_id(app: AppHandle) -> Result<MachineIdInfo, String> {
    let bak = backup_file(&app)?;
    if !bak.exists() {
        return Err("Orijinal Machine ID yedeği bulunamadı".to_string());
    }
    let orig = fs::read_to_string(&bak)
        .map_err(|e| e.to_string())?
        .trim()
        .to_string();
    write_os_machine_id(&orig)?;
    get_machine_id_info(app)
}

#[cfg(windows)]
fn read_os_machine_id() -> Result<String, String> {
    use winreg::enums::*;
    use winreg::RegKey;

    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let subkey = hklm
        .open_subkey_with_flags(r"SOFTWARE\Microsoft\Cryptography", KEY_READ)
        .map_err(|e| format!("Registry okuma hatası: {}", e))?;
    let val: String = subkey
        .get_value("MachineGuid")
        .map_err(|e| format!("MachineGuid okunamadı: {}", e))?;
    Ok(val.trim().to_lowercase())
}

#[cfg(windows)]
fn write_os_machine_id(new_id: &str) -> Result<(), String> {
    use winreg::enums::*;
    use winreg::RegKey;

    let hklm = RegKey::predef(HKEY_LOCAL_MACHINE);
    let subkey = hklm
        .open_subkey_with_flags(r"SOFTWARE\Microsoft\Cryptography", KEY_SET_VALUE)
        .map_err(|e| {
            format!(
                "MachineGuid yazma izni reddedildi (Yönetici olarak çalıştırın): {}",
                e
            )
        })?;
    subkey
        .set_value("MachineGuid", &new_id)
        .map_err(|e| format!("MachineGuid güncellenemedi: {}", e))?;
    Ok(())
}

#[cfg(not(windows))]
fn read_os_machine_id() -> Result<String, String> {
    if let Ok(id) = fs::read_to_string("/etc/machine-id") {
        return Ok(id.trim().to_string());
    }
    Err("Bu işletim sisteminde Machine ID okunamadı".to_string())
}

#[cfg(not(windows))]
fn write_os_machine_id(_new_id: &str) -> Result<(), String> {
    Err("Machine ID yazma şu anda Windows Registry üzerinde destekleniyor".to_string())
}
