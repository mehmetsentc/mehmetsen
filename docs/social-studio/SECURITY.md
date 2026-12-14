# Güvenlik Durumu

> Faz 00 kod denetimi, 14 Ara 2026. Hiçbir güvenlik ayarı değiştirilmedi. Sır değerleri raporlara yazılmaz; yalnız env değişken **adları** geçer.

## Mevcut kontroller

| Konu | Durum | Yer |
|---|---|---|
| Token şifreleme | ✅ AES-256-GCM, rastgele 12 bayt IV; anahtar yoksa yazmayı reddeder | `src/lib/crypto/secretCrypto.ts` |
| OAuth state | ✅ 32 bayt state + `__Host-` HttpOnly çerez bağı, hash saklanır, 10 dk, tek kullanım, callback'te yetki yeniden kontrol | `accounts/oauthState.ts` |
| PKCE | ❌ hiçbir akışta yok | — |
| CSRF | ✅ Bearer Firebase ID token + mutasyonlarda same-origin | `connect/routeHelpers.ts` |
| Webhook imzası | ✅ Meta `X-Hub-Signature-256` (timing-safe), TikTok HMAC + yaş kontrolü | `/api/social/webhooks/{meta,tiktok}` |
| Replay koruması | ✅ webhook olayları mesaj/olay kimliğiyle idempotent; TikTok 73 sa yaş sınırı | — |
| `appsecret_proof` | ❌ Graph çağrılarında gönderilmiyor | — |
| Platform ID'leri | ✅ string, regex doğrulamalı | `accounts/types.ts` |
| RBAC | ⚠️ CMS izinleri (`system:settings` vb.); `social:manage` tanımlı ama kullanılmıyor; menü `social:view` ile gösteriliyor, sunucu `system:settings` istiyor | `src/types/cms.ts`, `accounts/authz.ts` |
| Tenant izolasyonu | ❌ workspace kavramı yok (sahiplik: merkez/il/yayıncı/kişisel) | `accounts/access.ts` |
| Denetim kaydı | ✅ ~25 eylem türü, sırlar maskeli; yazma hatası işlemi durdurmaz | `accounts/audit.ts` |
| Disconnect | ⚠️ yerelde sır silinir; platformda yalnız TikTok revoke edilir | `actorSocial.ts` |
| Rate limit | ⚠️ hesap başına günlük sınır/aralık/sessiz saat var; API uçlarında genel rate limit kontrol edilmedi | `automation/limits.ts` |

## Tespit edilen riskler (öncelik sırasıyla)

| # | Risk | Etki | Öneri | Faz |
|---|---|---|---|---|
| S1 | Eski `config/socialMedia` içinde Facebook/Instagram tokenları **düz metin** | Firestore sızıntısında doğrudan hesap ele geçirme | Şifreli secret store'a taşı, alanı sil | 03 |
| S2 | Eski BYO Facebook OAuth state tarayıcıya bağlı değil, tek kullanımlık değil (30 dk), callback'te oturum kontrolü yok | Login CSRF / hesap karıştırma | Yeni `oauthState` mekanizmasına geçir ya da akışı kapat | 03/05 |
| S3 | `isNewsroomAuthorized` sırrı `?secret=` sorgu parametresinde kabul ediyor, `===` karşılaştırma | Sır loglarda/proxylerde görünür; zamanlama saldırısı (düşük) | Yalnız Authorization başlığı + timing-safe | 01 sonrası küçük düzeltme |
| S4 | `/api/admin/social/update-token` yalnız CRON_SECRET ile korunuyor ve düz metin token yazıyor | S1'i büyütür | Kaldır veya CMS yetkisi + şifreli depo | 03 |
| S5 | X global anahtarı hesap modeli ve yayın defteri dışında | Mükerrer tweet, sahipsiz kimlik | Faz 10'da hesap modeline al | 10 |
| S6 | Tek şifreleme anahtarı, anahtar kimliği/rotasyon yok; Gmail anahtarına geri düşüyor | Anahtar sızıntısında tüm tokenlar | Anahtar kimliği + rotasyon, ayrı anahtar | 02 |
| S7 | PKCE yok, `appsecret_proof` yok | Kod yakalama/token kötüye kullanımı riskini azaltan katman eksik | Uygulanabilen akışlara ekle (TikTok, X OAuth2, Google) | 05–10 |
| S8 | Meta/Google grant'ları disconnect'te revoke edilmiyor | Kullanıcı bağlantıyı kestiğini sanır | Platform revoke çağrısı ekle | 03 |
| S9 | TikTok refresh token rotasyonu kilitsiz yazılıyor | Eşzamanlı yayında token kaybı | Transaksiyon/lease | 09 |
| S10 | Admin gelen kutusu/kayıtlar merkez yöneticilere global | Çok kiracılıda veri sızıntısı | Workspace filtresi | 02 |

## KVKK / GDPR

- Mesaj ve yorum içerikleri Firestore'da saklanıyor (`socialMessages`, `socialComments`). Saklama süresi ve silme politikası **belgelenmemiş** — Faz 13/14'te tanımlanmalı.
- Meta Data Deletion callback'i bu fazda doğrulanmadı (Faz 04).
