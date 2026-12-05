use aes_gcm::{
    aead::{Aead, KeyInit},
    Aes256Gcm, Nonce,
};
use keyring::Entry;
use sha2::{Digest, Sha256};
use std::fs;
use std::path::{Path, PathBuf};
use tauri::{AppHandle, Manager};
use uuid::Uuid;

use crate::models::account::AppVaultData;

const KEYRING_SERVICE: &str = "com.kiro.accountmanager";
const KEYRING_USER: &str = "vault_master_key";
const VAULT_FILE: &str = "vault.enc";
const FALLBACK_KEY_FILE: &str = ".vault.key";

fn generate_random_key() -> [u8; 32] {
    let mut key = [0u8; 32];
    let p1 = Uuid::new_v4();
    let p2 = Uuid::new_v4();
    key[..16].copy_from_slice(p1.as_bytes());
    key[16..].copy_from_slice(p2.as_bytes());
    key
}

fn encode_hex(bytes: &[u8]) -> String {
    bytes.iter().map(|b| format!("{:02x}", b)).collect()
}

fn decode_hex(hex: &str) -> Result<Vec<u8>, String> {
    let trimmed = hex.trim();
    if trimmed.len() % 2 != 0 {
        return Err("Geçersiz hex uzunluğu".to_string());
    }
    (0..trimmed.len())
        .step_by(2)
        .map(|i| u8::from_str_radix(&trimmed[i..i + 2], 16).map_err(|e| e.to_string()))
        .collect()
}

fn get_or_create_master_key(app_dir: &Path) -> Result<[u8; 32], String> {
    // 1. Önce OS Keyring (Windows Credential Manager / macOS Keychain / Secret Service) dene
    if let Ok(entry) = Entry::new(KEYRING_SERVICE, KEYRING_USER) {
        if let Ok(secret) = entry.get_password() {
            if let Ok(bytes) = decode_hex(&secret) {
                if bytes.len() == 32 {
                    let mut arr = [0u8; 32];
                    arr.copy_from_slice(&bytes);
                    return Ok(arr);
                }
            }
        }
        let new_key = generate_random_key();
        if entry.set_password(&encode_hex(&new_key)).is_ok() {
            return Ok(new_key);
        }
    }

    // 2. OS Keyring erişilemezse yerel anahtar dosyasına fallback yap
    let key_path = app_dir.join(FALLBACK_KEY_FILE);
    if key_path.exists() {
        let hex_str = fs::read_to_string(&key_path).map_err(|e| e.to_string())?;
        let bytes = decode_hex(&hex_str)?;
        if bytes.len() == 32 {
            let mut arr = [0u8; 32];
            arr.copy_from_slice(&bytes);
            return Ok(arr);
        }
    }

    let new_key = generate_random_key();
    fs::create_dir_all(app_dir).map_err(|e| e.to_string())?;
    fs::write(&key_path, encode_hex(&new_key)).map_err(|e| e.to_string())?;
    Ok(new_key)
}

pub fn encrypt_bytes(key: &[u8; 32], plaintext: &[u8]) -> Result<Vec<u8>, String> {
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| e.to_string())?;
    let nonce_uuid = Uuid::new_v4();
    let nonce_bytes = &nonce_uuid.as_bytes()[..12];
    let nonce = Nonce::from_slice(nonce_bytes);

    let ciphertext = cipher
        .encrypt(nonce, plaintext)
        .map_err(|e| format!("Şifreleme hatası: {}", e))?;

    let mut out = Vec::with_capacity(12 + ciphertext.len());
    out.extend_from_slice(nonce_bytes);
    out.extend_from_slice(&ciphertext);
    Ok(out)
}

pub fn decrypt_bytes(key: &[u8; 32], data: &[u8]) -> Result<Vec<u8>, String> {
    if data.len() < 12 {
        return Err("Şifreli veri bozuk veya eksik".to_string());
    }
    let (nonce_bytes, ciphertext) = data.split_at(12);
    let cipher = Aes256Gcm::new_from_slice(key).map_err(|e| e.to_string())?;
    let nonce = Nonce::from_slice(nonce_bytes);

    cipher
        .decrypt(nonce, ciphertext)
        .map_err(|e| format!("Şifre çözme hatası: {}", e))
}

pub fn derive_key_from_password(password: &str) -> [u8; 32] {
    let mut hasher = Sha256::new();
    hasher.update(password.as_bytes());
    let result = hasher.finalize();
    let mut key = [0u8; 32];
    key.copy_from_slice(&result);
    key
}

fn vault_path(app: &AppHandle) -> Result<(PathBuf, PathBuf), String> {
    let app_dir = app
        .path()
        .app_data_dir()
        .map_err(|e| format!("App data dizini alınamadı: {}", e))?;
    fs::create_dir_all(&app_dir).map_err(|e| e.to_string())?;
    Ok((app_dir.clone(), app_dir.join(VAULT_FILE)))
}

#[tauri::command]
pub fn load_vault(app: AppHandle) -> Result<AppVaultData, String> {
    let (app_dir, file_path) = vault_path(&app)?;
    if !file_path.exists() {
        return Ok(AppVaultData::default());
    }
    let key = get_or_create_master_key(&app_dir)?;
    let encrypted = fs::read(&file_path).map_err(|e| e.to_string())?;
    let decrypted = decrypt_bytes(&key, &encrypted)?;
    serde_json::from_slice(&decrypted).map_err(|e| format!("Vault JSON ayrıştırma hatası: {}", e))
}

#[tauri::command]
pub fn save_vault(app: AppHandle, data: AppVaultData) -> Result<(), String> {
    let (app_dir, file_path) = vault_path(&app)?;
    let key = get_or_create_master_key(&app_dir)?;
    let json_bytes = serde_json::to_vec(&data).map_err(|e| e.to_string())?;
    let encrypted = encrypt_bytes(&key, &json_bytes)?;
    fs::write(&file_path, encrypted).map_err(|e| e.to_string())?;
    Ok(())
}

#[tauri::command]
pub fn export_encrypted_vault(data: AppVaultData, password: String) -> Result<String, String> {
    let key = derive_key_from_password(&password);
    let json_bytes = serde_json::to_vec(&data).map_err(|e| e.to_string())?;
    let encrypted = encrypt_bytes(&key, &json_bytes)?;
    Ok(encode_hex(&encrypted))
}

#[tauri::command]
pub fn import_encrypted_vault(payload_hex: String, password: String) -> Result<AppVaultData, String> {
    let key = derive_key_from_password(&password);
    let encrypted = decode_hex(&payload_hex)?;
    let decrypted = decrypt_bytes(&key, &encrypted)?;
    serde_json::from_slice(&decrypted).map_err(|e| format!("Yedek çözülemedi: {}", e))
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn aes_gcm_roundtrip_works() {
        let key = generate_random_key();
        let data = AppVaultData::default();
        let json = serde_json::to_vec(&data).unwrap();
        let encrypted = encrypt_bytes(&key, &json).unwrap();
        let decrypted = decrypt_bytes(&key, &encrypted).unwrap();
        let parsed: AppVaultData = serde_json::from_slice(&decrypted).unwrap();
        assert_eq!(parsed.version, 1);
        assert_eq!(parsed.settings.language, "tr");
    }

    #[test]
    fn password_export_import_roundtrip() {
        let data = AppVaultData::default();
        let hex = export_encrypted_vault(data, "gizli-parola-123".to_string()).unwrap();
        let imported = import_encrypted_vault(hex.clone(), "gizli-parola-123".to_string()).unwrap();
        assert_eq!(imported.version, 1);
        assert!(import_encrypted_vault(hex, "yanlis-parola".to_string()).is_err());
    }
}
