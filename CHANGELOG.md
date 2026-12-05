# Changelog

Tüm önemli değişiklikler ve sürüm notları bu dosyada tutulur.

## [Unreleased]

- Bir sonraki sürüm için eklenen özellikler burada toplanacaktır.

---

## [v0.0.1] - 2026-12-05

Kiro Account Manager'ın ilk Tauri v2 + Rust sürümü.

### Tek Mail → 3 Hesap (Multi-IdP Matrisi)
- **3 Farklı Bağlama Yöntemi:** Tek bir e-posta adresini **Gmail (Google)**, **Amazon (AWS Builder ID)** ve **GitHub** üzerinden 3 bağımsız Kiro hesabı olarak ekleyip yönetme desteği.
- **Birleşik Sihirbaz & Matris Görünümü:** E-posta bazlı gruplama, her slotun kalan kredi/durum takibi ve tek tıkla aktif hesaba geçiş.

### `Kiro.exe` Geçişi, Oto-Geçiş & Machine ID
- **Anlık Hesap Değiştirme:** Geçiş öncesi otomatik token yenileme, `~/.aws/sso/cache/kiro-auth-token.json` yazımı, Kiro CLI senkronizasyonu ve `.bak` yedeği ile tek tıkla geri alma (rollback).
- **Oto-Geçiş (Auto-Switch):** Belirlenen kredi eşiğinin altına düşüldüğünde havuzdaki sıradaki en yüksek kredili aktif hesaba otomatik geçiş.
- **Machine ID Yönetimi:** Windows Registry (`MachineGuid`) okuma, rastgele ID üretme, orijinal ID yedekleme ve geri yükleme.

### Şifreli Kasa, Reverse Proxy & Arayüz
- **AES-256-GCM + OS Keyring:** Tüm token ve hesap verilerinin yerel kasada şifreli saklanması ve parola korumalı dışa/içe aktarım.
- **Rust Axum Reverse Proxy:** OpenAI (`/v1/chat/completions`, `/v1/models`) ve Claude (`/v1/messages`) uyumlu yerel sunucu; `round-robin` / `sticky` rotasyon ve `402/403/429` otomatik failover.
- **Modern Arayüz & Sistem Tepsisi:** Çerçevesiz yuvarlatılmış pencere, koyu/açık tema, 6 vurgu rengi, Türkçe/İngilizce dil desteği, sistem tepsisinden hızlı geçiş ve GitHub Releases güncelleyici.
