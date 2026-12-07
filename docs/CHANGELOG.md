# Changelog

All notable changes and release notes for **Kiro Account Manager** are documented in this file.

## [Unreleased]

- Upcoming features and fixes for the next release will be listed here.

---

## [v0.0.2] - 2026-12-07

### Automatic OAuth & Kiro IDE Integration
- **Temporary `kiro://` Protocol Catcher:** Automatically intercepts `kiro://` OAuth callbacks for **Gmail (Google)** and **GitHub** logins without manual URL copying, then immediately restores the original `Kiro.exe` handler.
- **One-Click Kiro IDE Import:** Added `import_from_kiro_ide` to read active sessions directly from `~/.aws/sso/cache/kiro-auth-token.json` and fetch usage limits.
- **Live Kiro IDE Status:** Top bar now polls `Kiro.exe` silently (`Açık` / `Kapalı`) in real time.

### Usage & Branding
- **Startup Usage Sync:** Automatically fetches all accounts' remaining credits concurrently on startup to display the combined pool total.
- **Custom App Icons & MSI/Portable Updater:** Updated Windows/macOS/Linux application icons from `public/icon.png` and added install-mode detection (`.msi` vs portable `.exe`) for GitHub Releases updates.

---

## [v0.0.1] - 2026-12-05

Initial **Tauri v2 + Rust + React** release of Kiro Account Manager.

### 1-Email → 3-Account Matrix (Multi-IdP)
- **3 Provider Linking Methods:** Connect a single email across **Gmail (Google)**, **Amazon (AWS Builder ID)**, and **GitHub** as independent Kiro accounts with separate quotas.
- **Unified Wizard & Matrix View:** Group accounts by email, track remaining credits and status per slot, and switch the active account with one click.

### `Kiro.exe` Switching, Auto-Switch & Machine ID
- **Instant Account Switching:** Automatically refreshes tokens before switching, writes `~/.aws/sso/cache/kiro-auth-token.json` (plus `<clientIdHash>.json` for Builder ID), syncs Kiro CLI when present, and supports **one-click rollback** via `.bak`.
- **Auto-Switch:** Automatically switches to the next highest-credit active account when usage drops below the configured threshold.
- **Machine ID Management:** Read, randomize, back up, and restore the Windows Registry `MachineGuid`.

### Encrypted Vault, Reverse Proxy & UI
- **AES-256-GCM + OS Keyring:** Encrypts all tokens and account data locally with an OS credential store master key, plus password-protected encrypted export/import.
- **Rust Axum Reverse Proxy:** Local OpenAI (`/v1/chat/completions`, `/v1/models`) and Claude (`/v1/messages`) compatible server with `round-robin` / `sticky` rotation and automatic failover on `402` / `403` / `429`.
- **Modern UI & System Tray:** Frameless rounded window, dark/light mode, 6 accent themes, Turkish/English localization, system tray quick-switching, and GitHub Releases update checker.
