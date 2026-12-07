use base64::{engine::general_purpose::URL_SAFE_NO_PAD, Engine as _};
use reqwest::Client;
use serde::{Deserialize, Serialize};
use sha2::{Digest, Sha256};
use std::collections::HashMap;
use std::sync::Mutex;
use std::time::{SystemTime, UNIX_EPOCH};
use tauri::{AppHandle, Emitter, Manager, State};
use tokio::io::{AsyncReadExt, AsyncWriteExt};
use tokio::net::TcpListener;
use tokio::sync::oneshot;
use uuid::Uuid;

use crate::models::account::{
    Account, AccountCredentials, AccountStatus, AccountSubscription, AccountUsage, IdpType,
    SubscriptionType,
};

const KIRO_AUTH_ENDPOINT: &str = "https://prod.us-east-1.auth.desktop.kiro.dev";
const KIRO_REDIRECT_URI: &str = "kiro://kiro.kiroAgent/authenticate-success";
const DEFAULT_BUILDER_START_URL: &str = "https://view.awsapps.com/start";

const KIRO_SCOPES: &[&str] = &[
    "codewhisperer:completions",
    "codewhisperer:analysis",
    "codewhisperer:conversations",
    "codewhisperer:transformations",
    "codewhisperer:taskassist",
];

#[derive(Debug, Clone)]
pub struct PendingSocialAuth {
    pub provider: IdpType,
    pub code_verifier: String,
    pub state: String,
    pub expected_email: Option<String>,
}

#[derive(Debug, Clone)]
pub struct PendingOidcAuth {
    pub provider: IdpType,
    pub region: String,
    pub start_url: String,
    pub client_id: String,
    pub client_secret: String,
    pub device_code: String,
    pub expected_email: Option<String>,
}

#[derive(Default)]
pub struct AuthSessionState {
    pub social: Mutex<Option<PendingSocialAuth>>,
    pub oidc: Mutex<Option<PendingOidcAuth>>,
    pub protocol_backup: Mutex<Option<Option<String>>>,
    pub social_shutdown: Mutex<Option<oneshot::Sender<()>>>,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct SocialAuthStartResult {
    pub auth_url: String,
    pub state: String,
    pub redirect_uri: String,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct OidcAuthStartResult {
    pub user_code: String,
    pub verification_uri: String,
    pub expires_in: u64,
    pub interval: u64,
}

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct AuthPollResult {
    pub status: String, // "pending" | "completed" | "failed"
    pub account: Option<Account>,
    pub error: Option<String>,
}

fn now_ms() -> i64 {
    SystemTime::now()
        .duration_since(UNIX_EPOCH)
        .map(|d| d.as_millis() as i64)
        .unwrap_or(0)
}

fn generate_pkce_pair() -> (String, String, String) {
    // 64 rastgele byte (4 UUIDv4) -> base64url code_verifier
    let mut raw = [0u8; 64];
    for chunk in raw.chunks_mut(16) {
        chunk.copy_from_slice(Uuid::new_v4().as_bytes());
    }
    let code_verifier = URL_SAFE_NO_PAD.encode(raw);

    let mut hasher = Sha256::new();
    hasher.update(code_verifier.as_bytes());
    let challenge_bytes = hasher.finalize();
    let code_challenge = URL_SAFE_NO_PAD.encode(challenge_bytes);

    let mut state_raw = [0u8; 32];
    state_raw[..16].copy_from_slice(Uuid::new_v4().as_bytes());
    state_raw[16..].copy_from_slice(Uuid::new_v4().as_bytes());
    let state = URL_SAFE_NO_PAD.encode(state_raw);

    (code_verifier, code_challenge, state)
}

fn http_client() -> Result<Client, String> {
    Client::builder()
        .timeout(std::time::Duration::from_secs(30))
        .build()
        .map_err(|e| format!("HTTP istemci hatası: {}", e))
}

#[cfg(windows)]
fn backup_and_set_kiro_protocol(port: u16) -> Option<String> {
    use winreg::enums::*;
    use winreg::RegKey;

    let port_file = std::env::temp_dir().join("kiro_mgr_oauth_port.txt");
    let _ = std::fs::write(&port_file, port.to_string());

    let hkcu = RegKey::predef(HKEY_CURRENT_USER);
    let existing = hkcu
        .open_subkey_with_flags(r"Software\Classes\kiro\shell\open\command", KEY_READ)
        .ok()
        .and_then(|k| k.get_value::<String, _>("").ok());

    if let Ok(exe_path) = std::env::current_exe() {
        if let Ok((kiro_key, _)) = hkcu.create_subkey(r"Software\Classes\kiro") {
            let _ = kiro_key.set_value("", &"URL:Kiro Protocol");
            let _ = kiro_key.set_value("URL Protocol", &"");
        }
        if let Ok((cmd_key, _)) = hkcu.create_subkey(r"Software\Classes\kiro\shell\open\command") {
            let cmd_val = format!("\"{}\" --oauth-callback \"%1\"", exe_path.display());
            let _ = cmd_key.set_value("", &cmd_val);
        }
    }

    existing
}

#[cfg(not(windows))]
fn backup_and_set_kiro_protocol(port: u16) -> Option<String> {
    let port_file = std::env::temp_dir().join("kiro_mgr_oauth_port.txt");
    let _ = std::fs::write(&port_file, port.to_string());
    None
}

#[cfg(windows)]
fn restore_kiro_protocol(backup: Option<String>) {
    use winreg::enums::*;
    use winreg::RegKey;

    let _ = std::fs::remove_file(std::env::temp_dir().join("kiro_mgr_oauth_port.txt"));
    let hkcu = RegKey::predef(HKEY_CURRENT_USER);

    match backup {
        Some(orig) => {
            if let Ok((cmd_key, _)) =
                hkcu.create_subkey(r"Software\Classes\kiro\shell\open\command")
            {
                let _ = cmd_key.set_value("", &orig);
            }
        }
        None => {
            let _ = hkcu.delete_subkey_all(r"Software\Classes\kiro");
        }
    }
}

#[cfg(not(windows))]
fn restore_kiro_protocol(_backup: Option<String>) {
    let _ = std::fs::remove_file(std::env::temp_dir().join("kiro_mgr_oauth_port.txt"));
}

fn cleanup_social_hook(auth_state: &AuthSessionState) {
    if let Ok(mut tx_guard) = auth_state.social_shutdown.lock() {
        if let Some(tx) = tx_guard.take() {
            let _ = tx.send(());
        }
    }
    if let Ok(mut bak_guard) = auth_state.protocol_backup.lock() {
        if let Some(backup) = bak_guard.take() {
            restore_kiro_protocol(backup);
        }
    }
}

/// Adım 4.1, 4.2, 4.4: Gmail (Google) veya GitHub için PKCE giriş URL'si üretir ve geçici `kiro://` yakalayıcı başlatır.
#[tauri::command]
pub async fn start_social_auth(
    app: AppHandle,
    auth_state: State<'_, AuthSessionState>,
    provider: IdpType,
    expected_email: Option<String>,
) -> Result<SocialAuthStartResult, String> {
    let idp_param = match provider {
        IdpType::Google => "Google",
        IdpType::Github => "Github",
        _ => return Err("Sosyal giriş yalnızca Google ve Github destekler".to_string()),
    };

    cleanup_social_hook(&auth_state);

    let (code_verifier, code_challenge, state) = generate_pkce_pair();
    let auth_url = format!(
        "{}/login?idp={}&redirect_uri={}&code_challenge={}&code_challenge_method=S256&state={}",
        KIRO_AUTH_ENDPOINT,
        idp_param,
        urlencoding_encode(KIRO_REDIRECT_URI),
        code_challenge,
        state
    );

    let pending = PendingSocialAuth {
        provider,
        code_verifier,
        state: state.clone(),
        expected_email,
    };

    {
        let mut guard = auth_state.social.lock().map_err(|e| e.to_string())?;
        *guard = Some(pending.clone());
    }

    // Geçici kiro:// yakalayıcı sunucusunu başlat
    if let Ok(listener) = TcpListener::bind("127.0.0.1:0").await {
        if let Ok(addr) = listener.local_addr() {
            let backup = backup_and_set_kiro_protocol(addr.port());
            if let Ok(mut bak_guard) = auth_state.protocol_backup.lock() {
                *bak_guard = Some(backup);
            }
            let (tx, mut rx) = oneshot::channel::<()>();
            if let Ok(mut tx_guard) = auth_state.social_shutdown.lock() {
                *tx_guard = Some(tx);
            }

            let app_handle = app.clone();
            tokio::spawn(async move {
                tokio::select! {
                    _ = &mut rx => {}
                    accept_res = listener.accept() => {
                        if let Ok((mut socket, _)) = accept_res {
                            let mut buf = vec![0u8; 8192];
                            if let Ok(n) = socket.read(&mut buf).await {
                                let raw = String::from_utf8_lossy(&buf[..n]).to_string();
                                let _ = socket.write_all(b"HTTP/1.1 200 OK\r\nContent-Length: 2\r\n\r\nOK").await;
                                let body = raw.split("\r\n\r\n").nth(1).unwrap_or("").trim().to_string();
                                if !body.is_empty() {
                                    let st = app_handle.state::<AuthSessionState>();
                                    cleanup_social_hook(&st);
                                    if let Ok(mut s_guard) = st.social.lock() {
                                        *s_guard = None;
                                    }
                                    match exchange_social_token(&pending, &body).await {
                                        Ok(account) => {
                                            let _ = app_handle.emit("social-auth-completed", account);
                                        }
                                        Err(err) => {
                                            let _ = app_handle.emit("social-auth-error", err);
                                        }
                                    }
                                }
                            }
                        }
                    }
                }
            });
        }
    }

    Ok(SocialAuthStartResult {
        auth_url,
        state,
        redirect_uri: KIRO_REDIRECT_URI.to_string(),
    })
}

#[tauri::command]
pub fn cancel_social_auth(auth_state: State<AuthSessionState>) {
    cleanup_social_hook(&auth_state);
    if let Ok(mut guard) = auth_state.social.lock() {
        *guard = None;
    }
}

fn urlencoding_encode(input: &str) -> String {
    let mut out = String::with_capacity(input.len());
    for byte in input.bytes() {
        match byte {
            b'A'..=b'Z' | b'a'..=b'z' | b'0'..=b'9' | b'-' | b'_' | b'.' | b'~' => {
                out.push(byte as char);
            }
            _ => out.push_str(&format!("%{:02X}", byte)),
        }
    }
    out
}

fn extract_code_and_state(callback_input: &str) -> Result<(String, Option<String>), String> {
    let trimmed = callback_input.trim();
    if let Some(query_idx) = trimmed.find('?') {
        let query = &trimmed[query_idx + 1..];
        let mut params = HashMap::new();
        for pair in query.split('&') {
            if let Some((k, v)) = pair.split_once('=') {
                params.insert(k.to_string(), v.to_string());
            }
        }
        let code = params
            .get("code")
            .cloned()
            .ok_or_else(|| "Callback URL içinde 'code' parametresi bulunamadı".to_string())?;
        let state = params.get("state").cloned();
        return Ok((code, state));
    }

    if trimmed.is_empty() {
        return Err("Callback URL veya yetkilendirme kodu boş olamaz".to_string());
    }
    Ok((trimmed.to_string(), None))
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct SocialTokenResponse {
    access_token: String,
    refresh_token: Option<String>,
    profile_arn: Option<String>,
    expires_in: Option<i64>,
}

async fn exchange_social_token(
    pending: &PendingSocialAuth,
    callback_input: &str,
) -> Result<Account, String> {
    let (code, returned_state) = extract_code_and_state(callback_input)?;
    if let Some(st) = returned_state {
        if st != pending.state {
            return Err("OAuth state uyuşmazlığı: güvenlik nedeniyle işlem iptal edildi".to_string());
        }
    }

    let client = http_client()?;
    let res = client
        .post(format!("{}/oauth/token", KIRO_AUTH_ENDPOINT))
        .json(&serde_json::json!({
            "code": code,
            "code_verifier": pending.code_verifier,
            "redirect_uri": KIRO_REDIRECT_URI,
        }))
        .send()
        .await
        .map_err(|e| format!("Token isteği başarısız: {}", e))?;

    if !res.status().is_success() {
        let err_text = res.text().await.unwrap_or_default();
        return Err(format!("Token değişimi reddedildi: {}", err_text));
    }

    let token_data: SocialTokenResponse = res
        .json()
        .await
        .map_err(|e| format!("Token yanıtı ayrıştırılamadı: {}", e))?;

    let expires_in = token_data.expires_in.unwrap_or(3600);
    let now = now_ms();

    let mut account = Account {
        id: Uuid::new_v4().to_string(),
        email: pending.expected_email.clone().unwrap_or_default(),
        idp: pending.provider.clone(),
        user_id: None,
        status: AccountStatus::Active,
        credentials: AccountCredentials {
            access_token: token_data.access_token,
            refresh_token: token_data.refresh_token.unwrap_or_default(),
            expires_at: now + expires_in * 1000,
            client_id: None,
            client_secret: None,
            region: Some("us-east-1".to_string()),
            start_url: None,
            auth_method: "social".to_string(),
            provider: pending.provider.clone(),
            profile_arn: token_data.profile_arn,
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

    // Mümkünse hemen kullanıcı e-posta ve kota bilgilerini çek
    if let Ok((email, user_id, usage, sub)) = fetch_usage_limits_internal(
        &account.credentials.access_token,
        account.credentials.profile_arn.as_deref(),
        account.credentials.region.as_deref(),
    )
    .await
    {
        if let Some(e) = email {
            if !e.is_empty() {
                account.email = e;
            }
        }
        account.user_id = user_id;
        account.usage = Some(usage);
        account.subscription = sub;
    }

    Ok(account)
}

/// Callback URL (`kiro://...`) veya doğrudan `code` ile token değişimi yapıp hesabı döndürür.
#[tauri::command]
pub async fn complete_social_auth(
    auth_state: State<'_, AuthSessionState>,
    callback_input: String,
) -> Result<Account, String> {
    let pending = {
        let guard = auth_state.social.lock().map_err(|e| e.to_string())?;
        guard
            .clone()
            .ok_or_else(|| "Aktif bir sosyal giriş oturumu bulunamadı".to_string())?
    };

    cleanup_social_hook(&auth_state);
    if let Ok(mut guard) = auth_state.social.lock() {
        *guard = None;
    }

    exchange_social_token(&pending, &callback_input).await
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct OidcRegisterResponse {
    client_id: String,
    client_secret: String,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct OidcDeviceAuthResponse {
    device_code: String,
    user_code: String,
    verification_uri: String,
    verification_uri_complete: Option<String>,
    interval: Option<u64>,
    expires_in: Option<u64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct OidcTokenResponse {
    access_token: String,
    refresh_token: Option<String>,
    expires_in: Option<i64>,
}

/// Adım 4.3: Amazon (AWS Builder ID / IAM IdC) OIDC cihaz kodu akışını başlatır.
#[tauri::command]
pub async fn start_oidc_auth(
    auth_state: State<'_, AuthSessionState>,
    region: Option<String>,
    start_url: Option<String>,
    expected_email: Option<String>,
) -> Result<OidcAuthStartResult, String> {
    let region = region.unwrap_or_else(|| "us-east-1".to_string());
    let effective_start_url = start_url.unwrap_or_else(|| DEFAULT_BUILDER_START_URL.to_string());
    let provider = if effective_start_url == DEFAULT_BUILDER_START_URL {
        IdpType::BuilderId
    } else {
        IdpType::AWSIdC
    };
    let oidc_base = format!("https://oidc.{}.amazonaws.com", region);
    let client = http_client()?;

    let reg_res = client
        .post(format!("{}/client/register", oidc_base))
        .json(&serde_json::json!({
            "clientName": "Kiro Account Manager",
            "clientType": "public",
            "scopes": KIRO_SCOPES,
            "grantTypes": ["urn:ietf:params:oauth:grant-type:device_code", "refresh_token"],
            "issuerUrl": effective_start_url,
        }))
        .send()
        .await
        .map_err(|e| format!("OIDC istemci kaydı başarısız: {}", e))?;

    if !reg_res.status().is_success() {
        let err = reg_res.text().await.unwrap_or_default();
        return Err(format!("OIDC istemci kaydı hatası: {}", err));
    }
    let reg: OidcRegisterResponse = reg_res.json().await.map_err(|e| e.to_string())?;

    let dev_res = client
        .post(format!("{}/device_authorization", oidc_base))
        .json(&serde_json::json!({
            "clientId": reg.client_id,
            "clientSecret": reg.client_secret,
            "startUrl": effective_start_url,
        }))
        .send()
        .await
        .map_err(|e| format!("OIDC cihaz yetkilendirme hatası: {}", e))?;

    if !dev_res.status().is_success() {
        let err = dev_res.text().await.unwrap_or_default();
        return Err(format!("OIDC cihaz yetkilendirme reddedildi: {}", err));
    }
    let dev: OidcDeviceAuthResponse = dev_res.json().await.map_err(|e| e.to_string())?;

    let mut guard = auth_state.oidc.lock().map_err(|e| e.to_string())?;
    *guard = Some(PendingOidcAuth {
        provider,
        region,
        start_url: effective_start_url,
        client_id: reg.client_id,
        client_secret: reg.client_secret,
        device_code: dev.device_code,
        expected_email,
    });

    Ok(OidcAuthStartResult {
        user_code: dev.user_code,
        verification_uri: dev.verification_uri_complete.unwrap_or(dev.verification_uri),
        expires_in: dev.expires_in.unwrap_or(600),
        interval: dev.interval.unwrap_or(5),
    })
}

/// Amazon (Builder ID) cihaz yetkilendirmesini yoklar (poll).
#[tauri::command]
pub async fn poll_oidc_auth(
    auth_state: State<'_, AuthSessionState>,
) -> Result<AuthPollResult, String> {
    let pending = {
        let guard = auth_state.oidc.lock().map_err(|e| e.to_string())?;
        guard
            .clone()
            .ok_or_else(|| "Aktif OIDC giriş oturumu bulunamadı".to_string())?
    };

    let oidc_base = format!("https://oidc.{}.amazonaws.com", pending.region);
    let client = http_client()?;

    let res = client
        .post(format!("{}/token", oidc_base))
        .json(&serde_json::json!({
            "clientId": pending.client_id,
            "clientSecret": pending.client_secret,
            "deviceCode": pending.device_code,
            "grantType": "urn:ietf:params:oauth:grant-type:device_code",
        }))
        .send()
        .await
        .map_err(|e| format!("OIDC token yoklama hatası: {}", e))?;

    if !res.status().is_success() {
        let text = res.text().await.unwrap_or_default();
        if text.contains("authorization_pending") || text.contains("slow_down") {
            return Ok(AuthPollResult {
                status: "pending".to_string(),
                account: None,
                error: None,
            });
        }
        return Ok(AuthPollResult {
            status: "failed".to_string(),
            account: None,
            error: Some(text),
        });
    }

    let token_data: OidcTokenResponse = res.json().await.map_err(|e| e.to_string())?;
    if let Ok(mut guard) = auth_state.oidc.lock() {
        *guard = None;
    }

    let now = now_ms();
    let expires_in = token_data.expires_in.unwrap_or(3600);

    let mut account = Account {
        id: Uuid::new_v4().to_string(),
        email: pending.expected_email.unwrap_or_default(),
        idp: pending.provider.clone(),
        user_id: None,
        status: AccountStatus::Active,
        credentials: AccountCredentials {
            access_token: token_data.access_token,
            refresh_token: token_data.refresh_token.unwrap_or_default(),
            expires_at: now + expires_in * 1000,
            client_id: Some(pending.client_id),
            client_secret: Some(pending.client_secret),
            region: Some(pending.region),
            start_url: Some(pending.start_url),
            auth_method: "IdC".to_string(),
            provider: pending.provider,
            profile_arn: None,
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

    if let Ok((email, user_id, usage, sub)) = fetch_usage_limits_internal(
        &account.credentials.access_token,
        None,
        account.credentials.region.as_deref(),
    )
    .await
    {
        if let Some(e) = email {
            if !e.is_empty() {
                account.email = e;
            }
        }
        account.user_id = user_id;
        account.usage = Some(usage);
        account.subscription = sub;
    }

    Ok(AuthPollResult {
        status: "completed".to_string(),
        account: Some(account),
        error: None,
    })
}

/// Adım 4.5: Süresi dolmadan token yenileme (Social & IdC)
#[tauri::command]
pub async fn refresh_account_token(account: Account) -> Result<Account, String> {
    let client = http_client()?;
    let mut updated = account.clone();
    let now = now_ms();

    if account.credentials.auth_method == "social" {
        let res = client
            .post(format!("{}/refreshToken", KIRO_AUTH_ENDPOINT))
            .json(&serde_json::json!({
                "refreshToken": account.credentials.refresh_token,
            }))
            .send()
            .await
            .map_err(|e| format!("Social token yenileme hatası: {}", e))?;

        if !res.status().is_success() {
            let err = res.text().await.unwrap_or_default();
            return Err(format!("Social token yenilenemedi: {}", err));
        }

        let data: SocialTokenResponse = res.json().await.map_err(|e| e.to_string())?;
        updated.credentials.access_token = data.access_token;
        if let Some(rt) = data.refresh_token {
            if !rt.is_empty() {
                updated.credentials.refresh_token = rt;
            }
        }
        if let Some(arn) = data.profile_arn {
            updated.credentials.profile_arn = Some(arn);
        }
        updated.credentials.expires_at = now + data.expires_in.unwrap_or(3600) * 1000;
    } else {
        let region = account
            .credentials
            .region
            .as_deref()
            .unwrap_or("us-east-1");
        let client_id = account
            .credentials
            .client_id
            .as_deref()
            .ok_or_else(|| "clientId eksik".to_string())?;
        let client_secret = account
            .credentials
            .client_secret
            .as_deref()
            .ok_or_else(|| "clientSecret eksik".to_string())?;

        let res = client
            .post(format!("https://oidc.{}.amazonaws.com/token", region))
            .json(&serde_json::json!({
                "clientId": client_id,
                "clientSecret": client_secret,
                "refreshToken": account.credentials.refresh_token,
                "grantType": "refresh_token",
            }))
            .send()
            .await
            .map_err(|e| format!("OIDC token yenileme hatası: {}", e))?;

        if !res.status().is_success() {
            let err = res.text().await.unwrap_or_default();
            return Err(format!("OIDC token yenilenemedi: {}", err));
        }

        let data: OidcTokenResponse = res.json().await.map_err(|e| e.to_string())?;
        updated.credentials.access_token = data.access_token;
        if let Some(rt) = data.refresh_token {
            if !rt.is_empty() {
                updated.credentials.refresh_token = rt;
            }
        }
        updated.credentials.expires_at = now + data.expires_in.unwrap_or(3600) * 1000;
    }

    updated.status = AccountStatus::Active;
    updated.last_error = None;
    updated.updated_at = now;
    Ok(updated)
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RestUsageResponse {
    user_info: Option<RestUserInfo>,
    subscription_info: Option<RestSubscriptionInfo>,
    usage_breakdown_list: Option<Vec<RestUsageBreakdown>>,
    next_date_reset: Option<f64>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RestUserInfo {
    email: Option<String>,
    user_id: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RestSubscriptionInfo {
    #[serde(rename = "type")]
    sub_type: Option<String>,
    subscription_title: Option<String>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RestUsageBreakdown {
    current_usage: Option<f64>,
    current_usage_with_precision: Option<f64>,
    usage_limit: Option<f64>,
    usage_limit_with_precision: Option<f64>,
    free_trial_info: Option<RestFreeTrialInfo>,
}

#[derive(Deserialize)]
#[serde(rename_all = "camelCase")]
struct RestFreeTrialInfo {
    current_usage: Option<f64>,
    current_usage_with_precision: Option<f64>,
    usage_limit: Option<f64>,
    usage_limit_with_precision: Option<f64>,
}

async fn fetch_usage_limits_internal(
    access_token: &str,
    profile_arn: Option<&str>,
    region: Option<&str>,
) -> Result<
    (
        Option<String>,
        Option<String>,
        AccountUsage,
        Option<AccountSubscription>,
    ),
    String,
> {
    let base = if region.unwrap_or("us-east-1").starts_with("eu-") {
        "https://q.eu-central-1.amazonaws.com"
    } else {
        "https://q.us-east-1.amazonaws.com"
    };

    let mut url = format!(
        "{}/getUsageLimits?origin=AI_EDITOR&resourceType=AGENTIC_REQUEST&isEmailRequired=true",
        base
    );
    if let Some(arn) = profile_arn {
        if !arn.is_empty() {
            url.push_str(&format!("&profileArn={}", urlencoding_encode(arn)));
        }
    }

    let client = http_client()?;
    let res = client
        .get(&url)
        .bearer_auth(access_token)
        .send()
        .await
        .map_err(|e| format!("GetUsageLimits isteği başarısız: {}", e))?;

    if !res.status().is_success() {
        let status = res.status().as_u16();
        let err = res.text().await.unwrap_or_default();
        return Err(format!("HTTP {}: {}", status, err));
    }

    let parsed: RestUsageResponse = res
        .json()
        .await
        .map_err(|e| format!("Usage yanıtı ayrıştırılamadı: {}", e))?;

    let mut total_current = 0.0;
    let mut total_limit = 0.0;
    let mut base_current = None;
    let mut base_limit = None;
    let mut free_current = None;
    let mut free_limit = None;

    if let Some(list) = parsed.usage_breakdown_list {
        if let Some(first) = list.first() {
            let bc = first
                .current_usage_with_precision
                .or(first.current_usage)
                .unwrap_or(0.0);
            let bl = first
                .usage_limit_with_precision
                .or(first.usage_limit)
                .unwrap_or(0.0);
            base_current = Some(bc);
            base_limit = Some(bl);
            total_current += bc;
            total_limit += bl;

            if let Some(ft) = &first.free_trial_info {
                let fc = ft
                    .current_usage_with_precision
                    .or(ft.current_usage)
                    .unwrap_or(0.0);
                let fl = ft
                    .usage_limit_with_precision
                    .or(ft.usage_limit)
                    .unwrap_or(0.0);
                free_current = Some(fc);
                free_limit = Some(fl);
                total_current += fc;
                total_limit += fl;
            }
        }
    }

    let percent_used = if total_limit > 0.0 {
        (total_current / total_limit) * 100.0
    } else {
        0.0
    };

    let usage = AccountUsage {
        current: total_current,
        limit: total_limit,
        percent_used,
        base_current,
        base_limit,
        free_trial_current: free_current,
        free_trial_limit: free_limit,
        next_reset_date: parsed.next_date_reset.map(|ts| ts.to_string()),
        last_updated: now_ms(),
    };

    let sub = parsed.subscription_info.map(|s| {
        let raw = s.sub_type.unwrap_or_default();
        let subscription_type = if raw.contains("PRO_PLUS") {
            SubscriptionType::ProPlus
        } else if raw.contains("PRO") {
            SubscriptionType::Pro
        } else if raw.contains("ENTERPRISE") {
            SubscriptionType::Enterprise
        } else {
            SubscriptionType::Free
        };
        AccountSubscription {
            subscription_type,
            title: s.subscription_title,
            days_remaining: None,
            expires_at: None,
        }
    });

    let email = parsed.user_info.as_ref().and_then(|u| u.email.clone());
    let user_id = parsed.user_info.and_then(|u| u.user_id);

    Ok((email, user_id, usage, sub))
}

/// Adım 4.5: Hesabın güncel kredi/abonelik durumunu sorgular.
#[tauri::command]
pub async fn check_account_usage(account: Account) -> Result<Account, String> {
    let mut target = account;
    // Süre dolmasına 5 dakikadan az kaldıysa önce token yenile
    if target.credentials.expires_at > 0 && target.credentials.expires_at - now_ms() < 5 * 60 * 1000
    {
        if let Ok(refreshed) = refresh_account_token(target.clone()).await {
            target = refreshed;
        }
    }

    match fetch_usage_limits_internal(
        &target.credentials.access_token,
        target.credentials.profile_arn.as_deref(),
        target.credentials.region.as_deref(),
    )
    .await
    {
        Ok((email, user_id, usage, sub)) => {
            if let Some(e) = email {
                if !e.is_empty() {
                    target.email = e;
                }
            }
            if user_id.is_some() {
                target.user_id = user_id;
            }
            target.status = if usage.limit > 0.0 && usage.current >= usage.limit {
                AccountStatus::Exhausted
            } else {
                AccountStatus::Active
            };
            target.usage = Some(usage);
            target.subscription = sub;
            target.last_error = None;
            target.updated_at = now_ms();
            Ok(target)
        }
        Err(err) => {
            if err.contains("423") || err.to_lowercase().contains("suspended") {
                target.status = AccountStatus::Banned;
            } else {
                target.status = AccountStatus::Error;
            }
            target.last_error = Some(err.clone());
            target.updated_at = now_ms();
            Err(err)
        }
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn pkce_pair_generates_valid_values() {
        let (verifier, challenge, state) = generate_pkce_pair();
        assert!(verifier.len() >= 43);
        assert!(challenge.len() >= 43);
        assert!(!state.is_empty());
        assert_ne!(verifier, challenge);
    }

    #[test]
    fn extract_code_and_state_parses_kiro_uri() {
        let (code, state) = extract_code_and_state(
            "kiro://kiro.kiroAgent/authenticate-success?code=abc123&state=xyz789",
        )
        .unwrap();
        assert_eq!(code, "abc123");
        assert_eq!(state.as_deref(), Some("xyz789"));
    }
}
