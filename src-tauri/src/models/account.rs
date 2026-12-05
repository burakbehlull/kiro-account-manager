use serde::{Deserialize, Serialize};

#[derive(Debug, Clone, PartialEq, Eq, Hash, Serialize, Deserialize)]
pub enum IdpType {
    Google,
    Github,
    BuilderId,
    AWSIdC,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub enum AccountStatus {
    Active,
    Exhausted,
    Expired,
    Banned,
    Error,
}

#[derive(Debug, Clone, PartialEq, Eq, Serialize, Deserialize)]
pub enum SubscriptionType {
    #[serde(rename = "FREE")]
    Free,
    #[serde(rename = "PRO")]
    Pro,
    #[serde(rename = "PRO_PLUS")]
    ProPlus,
    #[serde(rename = "ENTERPRISE")]
    Enterprise,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountCredentials {
    pub access_token: String,
    pub refresh_token: String,
    pub expires_at: i64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub client_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub client_secret: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub region: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub start_url: Option<String>,
    pub auth_method: String, // "social" | "IdC"
    pub provider: IdpType,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub profile_arn: Option<String>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountUsage {
    pub current: f64,
    pub limit: f64,
    pub percent_used: f64,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub base_current: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub base_limit: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub free_trial_current: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub free_trial_limit: Option<f64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub next_reset_date: Option<String>,
    pub last_updated: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AccountSubscription {
    pub subscription_type: SubscriptionType,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub title: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub days_remaining: Option<i64>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub expires_at: Option<i64>,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct Account {
    pub id: String,
    pub email: String,
    pub idp: IdpType,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub user_id: Option<String>,
    pub status: AccountStatus,
    pub credentials: AccountCredentials,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub usage: Option<AccountUsage>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub subscription: Option<AccountSubscription>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub machine_id: Option<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub group_id: Option<String>,
    #[serde(default)]
    pub tags: Vec<String>,
    #[serde(skip_serializing_if = "Option::is_none")]
    pub last_error: Option<String>,
    pub created_at: i64,
    pub updated_at: i64,
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppSettings {
    pub language: String,
    pub theme: String,
    pub accent_color: String,
    pub auto_refresh_enabled: bool,
    pub auto_refresh_interval_sec: u64,
    pub auto_switch_enabled: bool,
    pub auto_switch_threshold: f64,
    pub proxy_enabled: bool,
    pub proxy_port: u16,
}

impl Default for AppSettings {
    fn default() -> Self {
        Self {
            language: "tr".to_string(),
            theme: "dark".to_string(),
            accent_color: "indigo".to_string(),
            auto_refresh_enabled: true,
            auto_refresh_interval_sec: 300,
            auto_switch_enabled: false,
            auto_switch_threshold: 5.0,
            proxy_enabled: false,
            proxy_port: 8787,
        }
    }
}

#[derive(Debug, Clone, Serialize, Deserialize)]
#[serde(rename_all = "camelCase")]
pub struct AppVaultData {
    pub version: u32,
    pub accounts: Vec<Account>,
    pub active_account_id: Option<String>,
    pub settings: AppSettings,
}

impl Default for AppVaultData {
    fn default() -> Self {
        Self {
            version: 1,
            accounts: Vec::new(),
            active_account_id: None,
            settings: AppSettings::default(),
        }
    }
}

/// (email, idp) bileşik anahtarı üretir. Aynı e-posta farklı IdP'lerle ayrı hesap sayılır.
pub fn account_composite_key(email: &str, idp: &IdpType) -> String {
    format!("{}::{:?}", email.trim().to_lowercase(), idp)
}
