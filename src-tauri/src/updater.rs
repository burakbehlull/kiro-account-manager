use reqwest::Client;
use serde::{Deserialize, Serialize};

const GITHUB_LATEST_RELEASE_API: &str =
    "https://api.github.com/repos/burakbehlull/kiro-account-manager/releases/latest";
const GITHUB_RELEASES_PAGE: &str =
    "https://github.com/burakbehlull/kiro-account-manager/releases/";

#[derive(Debug, Serialize)]
#[serde(rename_all = "camelCase")]
pub struct UpdateCheckResult {
    pub current_version: String,
    pub latest_version: Option<String>,
    pub has_update: bool,
    pub install_mode: String, // "msi" | "portable"
    pub release_url: String,
    pub download_url: Option<String>,
    pub release_notes: Option<String>,
    pub error: Option<String>,
}

#[derive(Deserialize)]
struct GitHubRelease {
    tag_name: String,
    html_url: Option<String>,
    body: Option<String>,
    assets: Option<Vec<GitHubAsset>>,
}

#[derive(Deserialize)]
struct GitHubAsset {
    name: String,
    browser_download_url: String,
}

fn parse_semver(v: &str) -> (u64, u64, u64) {
    let clean = v.trim().trim_start_matches('v').trim_start_matches('V');
    let mut parts = clean.split('.').map(|s| {
        s.split('-')
            .next()
            .unwrap_or("0")
            .parse::<u64>()
            .unwrap_or(0)
    });
    let major = parts.next().unwrap_or(0);
    let minor = parts.next().unwrap_or(0);
    let patch = parts.next().unwrap_or(0);
    (major, minor, patch)
}

pub fn is_newer_version(current: &str, latest: &str) -> bool {
    parse_semver(latest) > parse_semver(current)
}

fn detect_install_mode() -> &'static str {
    if let Ok(exe_path) = std::env::current_exe() {
        let lower = exe_path.to_string_lossy().to_lowercase();
        if lower.contains("program files") || lower.contains(r"appdata\local\programs") {
            return "msi";
        }
    }
    "portable"
}

fn pick_matching_asset(assets: Vec<GitHubAsset>, install_mode: &str) -> Option<String> {
    if install_mode == "msi" {
        // Kurulu sürümde önce .msi, yoksa setup .exe
        if let Some(msi) = assets
            .iter()
            .find(|a| a.name.to_lowercase().ends_with(".msi"))
        {
            return Some(msi.browser_download_url.clone());
        }
        if let Some(setup) = assets.iter().find(|a| {
            let n = a.name.to_lowercase();
            n.ends_with(".exe") && n.contains("setup")
        }) {
            return Some(setup.browser_download_url.clone());
        }
    } else {
        // Portable sürümde setup olmayan .exe
        if let Some(portable) = assets.iter().find(|a| {
            let n = a.name.to_lowercase();
            n.ends_with(".exe") && !n.contains("setup")
        }) {
            return Some(portable.browser_download_url.clone());
        }
    }

    // Eşleşme yoksa ilk .exe veya .msi'ye düş
    assets
        .into_iter()
        .find(|a| {
            let n = a.name.to_lowercase();
            n.ends_with(".exe") || n.ends_with(".msi")
        })
        .map(|a| a.browser_download_url)
}

#[tauri::command]
pub async fn check_for_updates() -> UpdateCheckResult {
    let current = env!("CARGO_PKG_VERSION").to_string();
    let install_mode = detect_install_mode().to_string();

    let client = match Client::builder()
        .timeout(std::time::Duration::from_secs(12))
        .build()
    {
        Ok(c) => c,
        Err(e) => {
            return UpdateCheckResult {
                current_version: current,
                latest_version: None,
                has_update: false,
                install_mode,
                release_url: GITHUB_RELEASES_PAGE.to_string(),
                download_url: None,
                release_notes: None,
                error: Some(e.to_string()),
            };
        }
    };

    let res = client
        .get(GITHUB_LATEST_RELEASE_API)
        .header("User-Agent", "kiro-account-manager")
        .header("Accept", "application/vnd.github+json")
        .send()
        .await;

    match res {
        Ok(resp) if resp.status().is_success() => match resp.json::<GitHubRelease>().await {
            Ok(rel) => {
                let has_update = is_newer_version(&current, &rel.tag_name);
                let download_url = rel
                    .assets
                    .and_then(|list| pick_matching_asset(list, &install_mode));
                UpdateCheckResult {
                    current_version: current,
                    latest_version: Some(rel.tag_name),
                    has_update,
                    install_mode,
                    release_url: rel
                        .html_url
                        .unwrap_or_else(|| GITHUB_RELEASES_PAGE.to_string()),
                    download_url,
                    release_notes: rel.body,
                    error: None,
                }
            }
            Err(e) => UpdateCheckResult {
                current_version: current,
                latest_version: None,
                has_update: false,
                install_mode,
                release_url: GITHUB_RELEASES_PAGE.to_string(),
                download_url: None,
                release_notes: None,
                error: Some(e.to_string()),
            },
        },
        Ok(resp) => UpdateCheckResult {
            current_version: current,
            latest_version: None,
            has_update: false,
            install_mode,
            release_url: GITHUB_RELEASES_PAGE.to_string(),
            download_url: None,
            release_notes: None,
            error: Some(format!("HTTP {}", resp.status().as_u16())),
        },
        Err(e) => UpdateCheckResult {
            current_version: current,
            latest_version: None,
            has_update: false,
            install_mode,
            release_url: GITHUB_RELEASES_PAGE.to_string(),
            download_url: None,
            release_notes: None,
            error: Some(e.to_string()),
        },
    }
}

#[cfg(test)]
mod tests {
    use super::*;

    #[test]
    fn semver_comparison_works() {
        assert!(is_newer_version("0.0.1", "v0.0.2"));
        assert!(is_newer_version("0.0.1", "v0.1.0"));
        assert!(!is_newer_version("0.0.1", "v0.0.1"));
        assert!(!is_newer_version("0.1.0", "v0.0.9"));
    }

    #[test]
    fn picks_msi_for_installed_and_exe_for_portable() {
        let make_assets = || {
            vec![
                GitHubAsset {
                    name: "kiro-account-manager.exe".to_string(),
                    browser_download_url: "https://example.com/portable.exe".to_string(),
                },
                GitHubAsset {
                    name: "KiroAccountManager_0.0.2_x64.msi".to_string(),
                    browser_download_url: "https://example.com/app.msi".to_string(),
                },
            ]
        };

        assert_eq!(
            pick_matching_asset(make_assets(), "msi").as_deref(),
            Some("https://example.com/app.msi")
        );
        assert_eq!(
            pick_matching_asset(make_assets(), "portable").as_deref(),
            Some("https://example.com/portable.exe")
        );
    }
}
