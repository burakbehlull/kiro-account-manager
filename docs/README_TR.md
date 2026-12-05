# Kiro Account Manager (Tauri v2)

[English](../README.md) | **Türkçe Döküman**

**Kiro IDE** için geliştirilmiş; **Tauri v2 + Rust + React** tabanlı, hafif, güvenli ve çoklu kimlik sağlayıcı (Multi-IdP) destekli masaüstü hesap yöneticisi ve **OpenAI / Claude uyumlu API Reverse Proxy** uygulaması.

---

## 🎯 Projenin Amacı

Kiro kimlik doğrulaması kullanıcıları `(email, sağlayıcı)` ikilisine göre ayırır. Bu sayede **tek bir e-posta adresi**, 3 farklı kimlik sağlayıcı üzerinden 3 bağımsız hesap ve kota olarak kullanılabilir:

1. **Gmail (Google)** — Doğrudan Google OAuth 2.0 (PKCE)
2. **Amazon (AWS Builder ID)** — AWS OIDC Cihaz Yetkilendirme / PKCE
3. **GitHub** — GitHub OAuth 2.0 (PKCE)

**Kiro Account Manager**, bu 3 slotu tek bir **E-posta Matrisi** altında birleştirir; token'ları **AES-256-GCM + OS Keyring** ile şifreli saklar; `GetUsageLimits` API'si ile kalan krediyi izler ve kota azaldığında `Kiro.exe` / Kiro CLI oturumunu veya yerel Rust Reverse Proxy havuzunu otomatik olarak sıradaki aktif hesaba geçirir.

---

## ✨ Temel Özellikler

- **Tek Mail → 3 Hesap Matrisi (`(email, idp)`):** Sağlayıcıları tek tek ekleyebilir veya **"Tek Mail → 3 Hesap Bağla"** sihirbazıyla Gmail, Amazon Builder ID ve GitHub hesaplarını tek e-posta altında toplayabilirsiniz.
- **`Kiro.exe` İçin Tek Tıkla & Otomatik Geçiş:** Geçiş öncesi token'ı otomatik yeniler, `~/.aws/sso/cache/kiro-auth-token.json` (ve Builder ID için `<clientIdHash>.json`) dosyasını yazar, varsa Kiro CLI SQLite veritabanını günceller ve `.bak` yedeği ile **tek tıkla geri alma (rollback)** sunar.
- **Şifreli Kasa & Yedekleme:** Tüm hesap ve token verilerini işletim sistemi kasasında (`keyring`) tutulan anahtarla **AES-256-GCM** şifreler; parola korumalı dışa/içe aktarım destekler.
- **Rust API Reverse Proxy (`axum`):** `/v1/models`, `/v1/chat/completions` (OpenAI) ve `/v1/messages` (Claude) endpoint'lerini SSE streaming, `round-robin` / `sticky` rotasyon ve `402` / `403` / `429` otomatik failover desteğiyle sunar.
- **Machine ID Yönetimi:** Windows Registry (`MachineGuid`) üzerinden cihaz kimliğini okur, rastgele üretir, orijinalini yedekler ve geri yükler.
- **Sistem Tepsisi & Çift Dil:** Sistem tepsisinden tek tıkla sıradaki hesaba geçiş, Türkçe (`tr`) / İngilizce (`en`) dil desteği, Koyu/Açık tema ve 6 vurgu rengi.

---

## 🚀 Kurulum ve Kullanım

### Gereksinimler
- **Node.js** (v20+)
- **Rust & Cargo** (stable)
- **Windows:** Native Tauri derlemesi için Visual Studio C++ Build Tools (`link.exe`)

### Komutlar
```bash
# Frontend bağımlılıklarını yükle
npm install

# Masaüstü uygulamasını geliştirme modunda başlat
npm run tauri dev

# Frontend birim testlerini çalıştır (Vitest)
npm test

# Frontend derlemesini al (TypeScript + Vite)
npm run build

# Masaüstü kurulum paketini üret
npm run tauri build
```

*(Windows PowerShell'de `npm.ps1` politikası engeli varsa `npm` yerine `npm.cmd` kullanabilirsiniz.)*

---

## 🛠️ Kullanılan Teknolojiler

| Katman | Teknolojiler |
|---|---|
| **Masaüstü & Backend** | Tauri v2, Rust (2024 edition), `tokio`, `axum` (HTTP/SSE Reverse Proxy), `reqwest` (`rustls-tls`) |
| **Güvenlik & Sistem** | `aes-gcm` (AES-256-GCM), `keyring` (OS Credential Manager), `sha1` / `sha2`, `base64`, `winreg` (Windows) |
| **Frontend** | React 19, TypeScript, Vite, Zustand, Tailwind CSS v4 |
| **UI Bileşenleri** | `shadcn/ui`, Magic UI (`BorderBeam`, `NumberTicker`, `ShimmerButton`), Eldora UI (`SpotlightCard`), 21st.dev (`CircularGauge`, `SharkPill`), `lucide-react` |
| **Test** | Vitest (`src/types/account.test.ts`), Rust `cargo check --tests` |

---

## 📚 Diğer Dökümanlar
- [English README](../README.md)
- [Mimari ve Geçiş Planı](plan.md)
- [Adım Adım Yapılacaklar Listesi](todo-plan.md)
