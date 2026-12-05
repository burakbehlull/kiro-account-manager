# Kiro Account Manager (Tauri v2)

**English** | [Türkçe Döküman](docs/README_TR.md)

A lightweight, secure, cross-platform desktop application built with **Tauri v2 + Rust + React** for managing multiple **Kiro IDE** accounts, switching active sessions seamlessly, and serving an **OpenAI & Claude compatible local API Reverse Proxy**.

---

## 🎯 Project Purpose

Kiro authenticates users per `(email, provider)` pair — meaning a single email address can be linked across **3 separate Identity Providers (IdPs)** as independent accounts with separate quotas:

1. **Gmail (Google)** — Direct Google OAuth 2.0 (PKCE)
2. **Amazon (AWS Builder ID)** — AWS OIDC Device Authorization / PKCE
3. **GitHub** — GitHub OAuth 2.0 (PKCE)

**Kiro Account Manager** unifies all 3 slots under a single **Email Matrix** view, encrypts all tokens locally with **AES-256-GCM + OS Keyring**, monitors credit usage via `GetUsageLimits`, and automatically switches `Kiro.exe` / Kiro CLI or rotates accounts through a built-in Rust reverse proxy when credits run low.

---

## ✨ Key Features

- **1-Email → 3-Account Matrix (`(email, idp)`):** Add providers individually or use the **1 Email → Link 3 Accounts** wizard to connect Gmail, Amazon Builder ID, and GitHub under one email group.
- **One-Click & Auto-Switch for `Kiro.exe`:** Refreshes tokens automatically before switching, writes `~/.aws/sso/cache/kiro-auth-token.json` (and `<clientIdHash>.json` for Builder ID), syncs Kiro CLI SQLite when present, and supports **one-click rollback** (`.bak`).
- **Encrypted Vault & Backups:** Stores credentials encrypted with **AES-256-GCM** using a master key in the OS credential store (`keyring`), plus password-protected encrypted export/import.
- **Rust API Reverse Proxy (`axum`):** Exposes `/v1/models`, `/v1/chat/completions` (OpenAI), and `/v1/messages` (Claude) with SSE streaming, `round-robin` / `sticky` rotation, and automatic failover on `402` / `403` / `429` errors.
- **Machine ID Management:** Read, randomize, back up, and restore the OS Machine ID (`MachineGuid` on Windows).
- **System Tray & Bilingual UI:** Quick account switching from the system tray and full **Turkish (`tr`)** / **English (`en`)** localization with dark/light mode and 6 accent themes.

---

## 🚀 Usage & Development

### Prerequisites

- **Node.js** (v20+)
- **Rust & Cargo** (stable)
- **Windows:** Visual Studio C++ Build Tools (`link.exe`) for native Tauri builds

### Commands

```bash
# Install frontend dependencies
npm install

# Run desktop app in development mode
npm run tauri dev

# Run frontend unit tests (Vitest)
npm test

# Build frontend (TypeScript + Vite)
npm run build

# Build production desktop installer
npm run tauri build
```

_(On Windows PowerShell, if `npm.ps1` is blocked by execution policy, use `npm.cmd` instead of `npm`.)_

---

## 🛠️ Tech Stack

| Layer                 | Technologies                                                                                                                                                |
| --------------------- | ----------------------------------------------------------------------------------------------------------------------------------------------------------- |
| **Desktop & Backend** | Tauri v2, Rust (2024 edition), `tokio`, `axum` (HTTP/SSE Reverse Proxy), `reqwest` (`rustls-tls`)                                                           |
| **Security & OS**     | `aes-gcm` (AES-256-GCM), `keyring` (OS Credential Manager), `sha1` / `sha2`, `base64`, `winreg` (Windows)                                                   |
| **Frontend**          | React 19, TypeScript, Vite, Zustand, Tailwind CSS v4                                                                                                        |
| **UI Components**     | `shadcn/ui`, Magic UI (`BorderBeam`, `NumberTicker`, `ShimmerButton`), Eldora UI (`SpotlightCard`), 21st.dev (`CircularGauge`, `SharkPill`), `lucide-react` |
| **Testing**           | Vitest (`src/types/account.test.ts`), Rust `cargo check --tests`                                                                                            |

---

## 📚 Documentation

- [Türkçe Döküman](docs/README_TR.md)
