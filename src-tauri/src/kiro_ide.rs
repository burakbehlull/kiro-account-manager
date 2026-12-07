use serde::{Deserialize, Serialize};
use sha1::{Digest, Sha1};
use std::fs;
use std::path::PathBuf;
use std::process::Command;
use std::time::{SystemTime, UNIX_EPOCH};
use uuid::Uuid;

use crate::auth::{check_account_usage, refresh_account_token};
use crate::models::account::{Account, AccountCredentials, AccountStatus, IdpType};

const DEFAULT_BUILDER_START_URL: &str = "https://view.awsapps.com/start";
const SOCIAL_PROFILE_ARN: &str = "arn:aws:codewhisperer:us-east-1:699475941385:profile/EHGA3GRVQMUK";
const BUILDER_ID_PROFILE_ARN: &str = "arn:aws:codewhisperer:us-east-1:638616132270:profile/AAAACCCCXXXX";

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SwitchResult {
    pub success: bool,
    pub token_path: String,
    pub kiro_running: bool,
    pub cli_synced: bool,
    pub updated_account: Account,
    pub message: String,
}

fn home_dir() -> Result<PathBuf, String> {
    #[cfg(windows)]
    {
        std::env::var("USERPROFILE")
            .map(PathBuf::from)
            .map_err(|_| "USERPROFILE ortam değişkeni bulunamadı".to_string())
    }
    #[cfg(not(windows))]
    {
        std::env::var("HOME")
            .map(PathBuf::from)
            .map_err(|_| "HOME ortam değişkeni bulunamadı".to_string())
    }
}

fn sso_cache_dir() -> Result<PathBuf, String> {
    Ok(home_dir()?.join(".aws").join("sso").join("cache"))
}

fn is_kiro_ide_running() -> bool {
    #[cfg(windows)]
    {
        use std::os::windows::process::CommandExt;
        const CREATE_NO_WINDOW: u32 = 0x08000000;
        if let Ok(output) = Command::new("tasklist")
            .args(["/FI", "IMAGENAME eq Kiro.exe", "/NH"])
            .creation_flags(CREATE_NO_WINDOW)
            .output()
        {
            let text = String::from_utf8_lossy(&output.stdout).to_lowercase();
            return text.contains("kiro.exe");
        }
        false
    }
    #[cfg(not(windows))]
    {
        if let Ok(output) = Command::new("pgrep").args(["-f", "Kiro"]).output() {
            return output.status.success();
        }
        false
    }
}

fn compute_client_id_hash(start_url: &str) -> String {
    let payload = format!(r#"{{"startUrl":"{}"}}"#, start_url);
    let mut hasher = Sha1::new();
    hasher.update(payload.as_bytes());
    hasher
        .finalize()
        .iter()
        .map(|b| format!("{:02x}", b))
        .collect()
}

fn epoch_ms_to_iso(ms: i64) -> String {
    // Basit ISO-8601 UTC dönüşümü (chrono bağımlılığı olmadan)
    let secs = (ms / 1000).max(0) as u64;
    let days = secs / 86400;
    let rem = secs % 86400;
    let hour = rem / 3600;
    let min = (rem % 3600) / 60;
    let sec = rem % 60;

    // 1970-01-01'den gün hesaplama
    let mut year = 1970u64;
    let mut d = days;
    loop {
        let leap = (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0);
        let ydays = if leap { 366 } else { 365 };
        if d < ydays {
            break;
        }
        d -= ydays;
        year += 1;
    }
    let leap = (year % 4 == 0 && year % 100 != 0) || (year % 400 == 0);
    let mdays = [
        31,
        if leap { 29 } else { 28 },
        31,
        30,
        31,
        30,
        31,
        31,
        30,
        31,
        30,
        31,
    ];
    let mut month = 1u64;
    for m in mdays {
        if d < m {
            break;
        }
        d -= m;
        month += 1;
    }
    let day = d + 1;
    format!(
        "{:04}-{:02}-{:02}T{:02}:{:02}:{:02}.000Z",
        year, month, day, hour, min, sec
    )
}

fn try_sync_kiro_cli(account: &Account, profile_arn: &str) -> bool {
    let db_path = {
        #[cfg(windows)]
        {
            std::env::var("LOCALAPPDATA")
                .map(|p| PathBuf::from(p).join("kiro-cli").join("data.sqlite3"))
                .ok()
        }
        #[cfg(not(windows))]
        {
            home_dir()
                .ok()
                .map(|h| h.join(".local").join("share").join("kiro-cli").join("data.sqlite3"))
        }
    };

    let Some(path) = db_path else {
        return false;
    };
    if !path.exists() {
        return false;
    }

    let token_json = serde_json::json!({
        "access_token": account.credentials.access_token,
        "refresh_token": account.credentials.refresh_token,
        "expires_at": epoch_ms_to_iso(account.credentials.expires_at),
        "region": account.credentials.region.as_deref().unwrap_or("us-east-1"),
        "profile_arn": profile_arn,
    });
    let escaped = token_json.to_string().replace('\'', "''");
    let key = if account.credentials.auth_method == "social" {
        "kirocli:social:token"
    } else {
        "kirocli:odic:token"
    };
    let sql = format!(
        "INSERT OR REPLACE INTO auth_kv (key, value) VALUES ('{}', '{}');",
        key, escaped
    );

    Command::new("sqlite3")
        .arg(path)
        .arg(sql)
        .output()
        .map(|o| o.status.success())
        .unwrap_or(false)
}

/// Adım 6.1 & 6.2: Hesaba geçmeden önce token'ı yeniler, mevcut oturumu yedekler ve Kiro.exe token dosyasını yazar.
#[tauri::command]
pub async fn switch_to_kiro_ide(
    account: Account,
    sync_cli: Option<bool>,
) -> Result<SwitchResult, String> {
    // 1. Token yenile (başarısız olursa mevcut token ile devam et)
    let active_account = if !account.credentials.refresh_token.is_empty() {
        refresh_account_token(account.clone()).await.unwrap_or(account)
    } else {
        account
    };

    let cache_dir = sso_cache_dir()?;
    fs::create_dir_all(&cache_dir).map_err(|e| format!("SSO cache dizini oluşturulamadı: {}", e))?;

    let token_path = cache_dir.join("kiro-auth-token.json");
    let backup_path = cache_dir.join("kiro-auth-token.json.bak");

    // 2. Rollback için mevcut dosyayı yedekle
    if token_path.exists() {
        let _ = fs::copy(&token_path, &backup_path);
    }

    let is_social = active_account.credentials.auth_method == "social"
        || matches!(active_account.idp, IdpType::Google | IdpType::Github);

    let provider_str = match active_account.idp {
        IdpType::Google => "Google",
        IdpType::Github => "Github",
        IdpType::BuilderId => "BuilderId",
        IdpType::AWSIdC => "Enterprise",
    };

    let resolved_profile_arn = active_account
        .credentials
        .profile_arn
        .clone()
        .unwrap_or_else(|| {
            if is_social {
                SOCIAL_PROFILE_ARN.to_string()
            } else {
                BUILDER_ID_PROFILE_ARN.to_string()
            }
        });

    let expires_iso = epoch_ms_to_iso(active_account.credentials.expires_at);
    let region = active_account
        .credentials
        .region
        .as_deref()
        .unwrap_or("us-east-1");
    let start_url = active_account
        .credentials
        .start_url
        .as_deref()
        .unwrap_or(DEFAULT_BUILDER_START_URL);
    let client_id_hash = compute_client_id_hash(start_url);

    let token_json = if is_social {
        serde_json::json!({
            "accessToken": active_account.credentials.access_token,
            "refreshToken": active_account.credentials.refresh_token,
            "profileArn": resolved_profile_arn,
            "expiresAt": expires_iso,
            "authMethod": "social",
            "provider": provider_str,
        })
    } else {
        serde_json::json!({
            "accessToken": active_account.credentials.access_token,
            "refreshToken": active_account.credentials.refresh_token,
            "expiresAt": expires_iso,
            "clientIdHash": client_id_hash,
            "authMethod": "IdC",
            "provider": provider_str,
            "region": region,
            "profileArn": resolved_profile_arn,
        })
    };

    fs::write(
        &token_path,
        serde_json::to_string_pretty(&token_json).map_err(|e| e.to_string())?,
    )
    .map_err(|e| format!("kiro-auth-token.json yazılamadı: {}", e))?;

    // 3. BuilderId / IdC için <clientIdHash>.json dosyasını yaz
    if !is_social {
        if let (Some(cid), Some(csec)) = (
            &active_account.credentials.client_id,
            &active_account.credentials.client_secret,
        ) {
            let client_reg_path = cache_dir.join(format!("{}.json", client_id_hash));
            let client_json = serde_json::json!({
                "clientId": cid,
                "clientSecret": csec,
                "expiresAt": epoch_ms_to_iso(active_account.credentials.expires_at + 89 * 86400 * 1000),
                "scopes": [
                    "codewhisperer:completions",
                    "codewhisperer:analysis",
                    "codewhisperer:conversations",
                    "codewhisperer:transformations",
                    "codewhisperer:taskassist"
                ]
            });
            let _ = fs::write(
                client_reg_path,
                serde_json::to_string_pretty(&client_json).unwrap_or_default(),
            );
        }
    }

    let kiro_running = is_kiro_ide_running();
    let cli_synced = if sync_cli.unwrap_or(true) {
        try_sync_kiro_cli(&active_account, &resolved_profile_arn)
    } else {
        false
    };

    let message = if kiro_running {
        "Hesap yazıldı. Kiro.exe şu anda çalışıyor; yeni oturumu alması için Kiro IDE'yi yeniden başlatın.".to_string()
    } else {
        "Hesap Kiro.exe oturumuna başarıyla aktarıldı.".to_string()
    };

    Ok(SwitchResult {
        success: true,
        token_path: token_path.to_string_lossy().to_string(),
        kiro_running,
        cli_synced,
        updated_account: active_account,
        message,
    })
}

/// Adım 6.2: Son sağlam Kiro.exe oturumuna tek tıkla geri dönüş (rollback).
#[tauri::command]
pub fn rollback_kiro_ide() -> Result<String, String> {
    let cache_dir = sso_cache_dir()?;
    let token_path = cache_dir.join("kiro-auth-token.json");
    let backup_path = cache_dir.join("kiro-auth-token.json.bak");

    if !backup_path.exists() {
        return Err("Geri yüklenecek önceki bir oturum yedeği (.bak) bulunamadı".to_string());
    }

    fs::copy(&backup_path, &token_path).map_err(|e| format!("Yedek geri yüklenemedi: {}", e))?;
    Ok("Önceki sağlam Kiro oturumu geri yüklendi.".to_string())
}

#[tauri::command]
pub fn check_kiro_running() -> bool {
    is_kiro_ide_running()
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct KiroTokenFile {
    access_token: Option<String>,
    refresh_token: Option<String>,
    profile_arn: Option<String>,
    auth_method: Option<String>,
    provider: Option<String>,
    region: Option<String>,
    client_id_hash: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct KiroClientRegFile {
    client_id: Option<String>,
    client_secret: Option<String>,
}

/// Kiro IDE'nin yerel oturum dosyasından (~/.aws/sso/cache/kiro-auth-token.json) aktif hesabı okur ve doğrular.
#[tauri::command]
pub async fn import_from_kiro_ide() -> Result<Account, String> {
    let cache_dir = sso_cache_dir()?;
    let token_path = cache_dir.join("kiro-auth-token.json");
    if !token_path.exists() {
        return Err("kiro-auth-token.json bulunamadı. Lütfen önce Kiro IDE'de giriş yapın.".to_string());
    }

    let raw = fs::read_to_string(&token_path)
        .map_err(|e| format!("kiro-auth-token.json okunamadı: {}", e))?;
    let token_file: KiroTokenFile =
        serde_json::from_str(&raw).map_err(|e| format!("Token dosyası ayrıştırılamadı: {}", e))?;

    let access_token = token_file.access_token.unwrap_or_default();
    let refresh_token = token_file.refresh_token.unwrap_or_default();
    if access_token.is_empty() && refresh_token.is_empty() {
        return Err("Kiro IDE oturumunda geçerli token bulunamadı.".to_string());
    }

    let provider_str = token_file.provider.unwrap_or_else(|| "BuilderId".to_string());
    let idp = match provider_str.to_lowercase().as_str() {
        "google" => IdpType::Google,
        "github" => IdpType::Github,
        "enterprise" | "awsidc" => IdpType::AWSIdC,
        _ => IdpType::BuilderId,
    };

    let is_social = token_file.auth_method.as_deref() == Some("social")
        || matches!(idp, IdpType::Google | IdpType::Github);
    let auth_method = if is_social {
        "social".to_string()
    } else {
        "IdC".to_string()
    };

    let mut client_id = None;
    let mut client_secret = None;
    if !is_social {
        if let Some(hash) = &token_file.client_id_hash {
            let reg_path = cache_dir.join(format!("{}.json", hash));
            if reg_path.exists() {
                if let Ok(reg_raw) = fs::read_to_string(&reg_path) {
                    if let Ok(reg) = serde_json::from_str::<KiroClientRegFile>(&reg_raw) {
                        client_id = reg.client_id;
                        client_secret = reg.client_secret;
                    }
                }
            }
        }
    }

    let now = SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0);

    let account = Account {
        id: Uuid::new_v4().to_string(),
        email: String::new(),
        idp: idp.clone(),
        user_id: None,
        status: AccountStatus::Active,
        credentials: AccountCredentials {
            access_token,
            refresh_token,
            expires_at: now + 300 * 1000, // check_account_usage gerekirse yeniler
            client_id,
            client_secret,
            region: Some(token_file.region.unwrap_or_else(|| "us-east-1".to_string())),
            start_url: if is_social {
                None
            } else {
                Some(DEFAULT_BUILDER_START_URL.to_string())
            },
            auth_method,
            provider: idp,
            profile_arn: token_file.profile_arn,
        },
        usage: None,
        subscription: None,
        machine_id: None,
        group_id: None,
        tags: Vec::new(),
        last_error: None,
        created_at: now,
        updated_at: now,
    };

    check_account_usage(account).await
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn client_id_hash_is_40_hex_chars() {
        let hash = compute_client_id_hash(DEFAULT_BUILDER_START_URL);
        assert_eq!(hash.len(), 40);
        assert!(hash.chars().all(|c| c.is_ascii_hexdigit()));
    }

    #[test]
    fn epoch_ms_formats_iso_utc() {
        let iso = epoch_ms_to_iso(1_735_689_600_000);
        assert_eq!(iso, "2025-01-01T00:00:00.000Z");
    }
}
