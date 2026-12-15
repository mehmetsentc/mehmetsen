# Güvenlik Durumu

> Faz 00 kod denetimi, 14 Ara 2026. Hiçbir güvenlik ayarı değiştirilmedi. Sır değerleri raporlara yazılmaz; yalnız env değişken **adları** geçer.

## Mevcut kontroller

| Konu | Durum | Yer |
|---|---|---|
| Token şifreleme | ✅ AES-256-GCM, rastgele 12 bayt IV; anahtar yoksa yazmayı reddeder | `src/lib/crypto/secretCrypto.ts` |
| OAuth state | ✅ 32 bayt state + `__Host-` HttpOnly çerez bağı, hash saklanır, 10 dk, tek kullanım, callback'te yetki yeniden kontrol | `accounts/oauthState.ts` |
| PKCE | ⚠️ Faz 03: Google/YouTube'da S256. Meta ve TikTok'ta yok ([gerekçe](OAUTH_SECURITY_MATRIX.md)) | `connect/googleOAuth.ts` |
| Eski BYO FB OAuth state | ✅ Faz 00.1'den beri bağlama çerezi + tek kullanım | `src/lib/social/legacyFacebookAppOAuthState.ts` |
| Cron sırrı | ✅ Faz 00.1'den beri yalnız başlık, timing-safe | `src/lib/newsroomAuth.ts` |
| CSRF | ✅ Bearer Firebase ID token + mutasyonlarda same-origin | `connect/routeHelpers.ts` |
| Webhook imzası | ✅ Meta `X-Hub-Signature-256` (timing-safe), TikTok HMAC + yaş kontrolü | `/api/social/webhooks/{meta,tiktok}` |
| Replay koruması | ✅ webhook olayları mesaj/olay kimliğiyle idempotent; TikTok 73 sa yaş sınırı | — |
| `appsecret_proof` | ❌ Graph çağrılarında gönderilmiyor | — |
| Platform ID'leri | ✅ string, regex doğrulamalı | `accounts/types.ts` |
| RBAC | ⚠️ CMS izinleri (`system:settings` vb.); `social:manage` tanımlı ama kullanılmıyor; menü `social:view` ile gösteriliyor, sunucu `system:settings` istiyor | `src/types/cms.ts`, `accounts/authz.ts` |
| Tenant izolasyonu | ✅ Faz 02: workspace + üyelik + 8 rol / 31 izin, merkezi 7 adımlı koruma, işçi/webhook/medya/AI/uyum izolasyonu; bayrak arkasında (varsayılan kapalı). 24 çapraz kiracı testi PASS | `src/lib/social/workspace/*`, [TENANT_SECURITY_MATRIX.md](TENANT_SECURITY_MATRIX.md) |
| Denetim kaydı | ✅ ~25 eylem türü, sırlar maskeli; yazma hatası işlemi durdurmaz | `accounts/audit.ts` |
| Disconnect | ⚠️ yerelde sır silinir; platformda yalnız TikTok revoke edilir | `actorSocial.ts` |
| Rate limit | ⚠️ hesap başına günlük sınır/aralık/sessiz saat var; API uçlarında genel rate limit kontrol edilmedi | `automation/limits.ts` |

## Tespit edilen riskler (öncelik sırasıyla)

| # | Risk | Etki | Öneri | Faz |
|---|---|---|---|---|
| S1 | Eski `config/socialMedia` içinde Facebook/Instagram tokenları **düz metin** | Firestore sızıntısında doğrudan hesap ele geçirme | Şifreli secret store'a taşı, alanı sil | 03 |
| S2 | ~~Eski BYO Facebook OAuth state tarayıcıya bağlı değil, tek kullanımlık değil~~ | — | ✅ **Çözüldü (Faz 00.1)**: bağlama çerezi, tek kullanım, 10 dk, cms_session + güncel yetki | 00.1 |
| S3 | ~~`isNewsroomAuthorized` `?secret=` kabul ediyor~~ | — | ✅ **Çözüldü (Faz 00.1)**: yalnız başlık, timing-safe. Kalan: `football-sync`, `on-this-day` kendi `?secret=` kontrolleri | 00.1 / sonraki |
| S4 | ~~Eski token uçları düz metin yazıyor~~ | — | ✅ **Kısmen çözüldü (Faz 00.2, lokal)**: `token` ve `update-token` artık şifreli (`*Enc`) yazar, düz metin alanı siler, anahtar yoksa 503; `update-token` sabit zamanlı sır + denetim kaydı. Kalan: Firestore'daki mevcut düz metin değerler ilk yazıma kadar durur → S1 göçü | 00.2 / 03 |
| S5 | X global anahtarı hesap modeli ve yayın defteri dışında | Mükerrer tweet, sahipsiz kimlik | Faz 10'da hesap modeline al | 10 |
| S6 | Tek şifreleme anahtarı, anahtar kimliği/rotasyon yok; Gmail anahtarına geri düşüyor | Anahtar sızıntısında tüm tokenlar | Anahtar kimliği + rotasyon, ayrı anahtar | 02 |
| S7 | PKCE yok, `appsecret_proof` yok | Kod yakalama/token kötüye kullanımı riskini azaltan katman eksik | Uygulanabilen akışlara ekle (TikTok, X OAuth2, Google) | 05–10 |
| S8 | Meta/Google grant'ları disconnect'te revoke edilmiyor | Kullanıcı bağlantıyı kestiğini sanır | Platform revoke çağrısı ekle | 03 |
| S9 | TikTok refresh token rotasyonu kilitsiz yazılıyor | Eşzamanlı yayında token kaybı | Transaksiyon/lease | 09 |
| S10 | Admin gelen kutusu/kayıtlar merkez yöneticilere global | Çok kiracılıda veri sızıntısı | Workspace filtresi | 02 |
| S12 | ~~GET ile yayın tetikleme (`ai:use` görüntüleme izni)~~ | — | ✅ **Çözüldü (Faz 00.2, lokal)**: görüntüleme izni yalnız açıkça izin veren salt okunur rotalarda (`ai/status`, `ai/logs`, `ai/queue`) GET ile geçer; `test-facebook` GET kaldırıldı. Cron sırrı ve `cron:trigger`/`ai:configure` yolları değişmedi | 00.2 |
| S13 | Denetim kaydı eksik: `update-token`, `facebook-app*`, `auto-share`, `category-rules`, `test-facebook`; yazılan kayıtlarda IP/UA yok (`accounts/audit.ts:99-123`) | Olay sonrası iz sürülemez | Tüm mutasyonlara audit | 02 |
| S14 | Şifrelemede AAD yok — şifreli metin hesap kimliğine bağlı değil (`crypto/secretCrypto.ts`) | Kayıtlar arası şifreli metin takası | AAD = hesap kimliği | 02 |
| S15 | Sosyal rotalardaki `===` CRON_SECRET karşılaştırmaları | — | ✅ **Çözüldü (Faz 00.2)**: `cron/social-automation`, `force-reshare`, `update-token` → `secretsEqual`. Bağlama çerezi iddiası yanlış çıktı: ana OAuth callback çerezi zaten siliyor (`flows.ts:248`). Kalan (sosyal dışı): `football-sync`, `skor-*`, `on-this-day`, `youtube-rss`, `push/send`, `editorial-review`, `admin/migrate/*`, `recategorize` hâlâ `===` (+ bazılarında `?secret=`) | 00.2 / sonraki |
| S11 | `push_football_fix3.command` içinde açık 64 haneli cron sırrı git geçmişinde (GitHub'a gönderilmiş). Çalışma kopyasında maskelendi (Faz 00.1). Geçerliliği doğrulanmadı. | Sır geçerliyse cron uçlarına yetkisiz çağrı | `CRON_SECRET` rotasyonu | ✅ Çözüldü — 14 Ara 2026 17:15–17:23 rotasyon (Faz 00.3); git geçmişindeki eski değer artık geçersiz |

## KVKK / GDPR

- Mesaj ve yorum içerikleri Firestore'da saklanıyor (`socialMessages`, `socialComments`). Saklama süresi ve silme politikası **belgelenmemiş** — Faz 13/14'te tanımlanmalı.
- Meta Data Deletion callback'i bu fazda doğrulanmadı (Faz 04).

## Faz 04A (14 Ara 2026)

- Meta uyum callback'leri: imzalı (`signed_request`, ürün başına sır), sabit zamanlı karşılaştırma, replay penceresi (24 sa / +10 dk), idempotent kayıt, IP başına 60/dk, ham kimlik ve onay kodu saklanmaz (sha256), payload loglanmaz.
- Çapraz platform izolasyonu testli (FB sırrıyla IG callback'i reddedilir; aynı sayısal kimlikli Threads hesabı IG talebinden etkilenmez; legacy hiç eşleşmez).
- Açık: webhook verify token Coolify'da yok (GET doğrulaması 403) — proje sahibi değeri girecek.


## Faz 04A.1 (14 Ara 2026)

- Uyum callback'lerinde belgelenmemiş protokoller veri değiştirmez (yalnız kayıt).
- IG/Threads için Meta app secret yedeği yalnız kayıt modunda; FB için yedek yok (test).
- Release diff'i sır taraması: temiz (EAA/IGQ/THQ/sk-/AIza/özel anahtar/64-hex kalıpları).
- Firestore: `eur3`, PITR kapalı (K41).
- Webhook verify token hâlâ yok (K/D-016) — GET doğrulaması 403; mevcut abonelikler etkilenmez (token yalnız yeniden doğrulamada kullanılır).

## Faz 03 (15 Ara 2026)

- Kurallar gerçek emülatör ve istemci SDK ile doğrulandı: 19/19. Kural değişikliği yayınlanmadı.
- Müşteri API'si ayrı yetki katmanında; `/api/admin` korumaları gevşetilmedi. 168 sosyal rota için yetki envanteri çıkarıldı.
- OAuth: uygulama kimliği eşleşmesi, Google PKCE, dönüşte ve kayıt anında üyelik denetimi ([OAUTH_SECURITY_MATRIX.md](OAUTH_SECURITY_MATRIX.md)).
- Giriş sonrası yönlendirmede dış siteye kaçış (`/\\alan`) kapatıldı.
- Müşteri medyası: içerikten tür denetimi, özel nesne, 5 dk bağlantı.
- Deponun görünürlüğü ve geçmişindeki anahtar dosyaları: K54. Ayrıntı proje sahibine doğrudan iletildi; bu depo herkese açık olduğu için burada yazılmaz.

## Faz 03.1

- Depo ve anahtar güvenliği: [REPOSITORY_SECURITY_REPORT](REPOSITORY_SECURITY_REPORT.md), [envanter](SECRET_EXPOSURE_INVENTORY.md), [değiştirme planı](SECRET_ROTATION_PLAN.md).
- Müşteri yayını: [CUSTOMER_PUBLISHING_SECURITY](CUSTOMER_PUBLISHING_SECURITY.md).
- CI eylemleri commit kimliğiyle, araçlar sürüm ve özetle sabitlendi. Hat gizli değer kullanmaz.

## Faz 04B

- Meta inceleyici erişimi iki anahtarlı, süreli ve izin listeli ([doğrulama](REVIEWER_SECURITY_VALIDATION.md)). Canlıda kapalı.
- Kapatılan açık: eski `/api/social/*` uçları çalışma alanı rolünü taşıyordu; alan hesabıyla yayın bayrağını, onayı ve günlük sınırı atlayarak paylaşım yapılabilirdi. Bayraklar kapalı olduğu için canlıda kullanılamıyordu. Bu uçlar artık alan rolü taşımıyor.
- Herkese açık müşteri kaydı açılana kadar personel olmayan kullanıcı yeni kişisel Facebook, Instagram veya Threads bağlantısı başlatamaz. Yeniden bağlama etkilenmez.
