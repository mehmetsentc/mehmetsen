# Veri Silme ve Gizlilik Uyumu

**Durum:** 14 Ara 2026, Faz 00.4. **Uygulama:** Faz 04.

## Mevcut durum

### Panel (salt okunur)

| Alan | Değer |
|---|---|
| Privacy Policy URL | `https://www.nahaber.com/gizlilik` (200) |
| Terms of Service URL | `https://www.nahaber.com/ayarlar/kosullar` (200) |
| Veri silme talimat sayfası | `https://www.nahaber.com/sosyal-hesap-veri-silme` (200). Bilgi sayfasıdır, callback değildir. |
| FB Login for Business: Deauthorize callback | **Boş** |
| FB Login for Business: Data Deletion Request URL | **Boş** |
| Instagram business login: Deauthorize callback | **Boş** |
| Instagram business login: Data deletion request URL | **Boş** |
| Threads: Uninstall Callback | **Boş** |
| Threads: Delete Callback | **Boş** |

### Kod

- `signed_request` doğrulayan bir endpoint yok.
- `src/app/api` altında deauthorize, delete veya uninstall rotası yok.

## Yapılacaklar (Faz 04)

| Endpoint | Tetikleyen | İçerik | Doğrulama | Etki |
|---|---|---|---|---|
| `POST /api/social/meta/deauthorize` | FB ve IG business login | `signed_request` (form) | HMAC-SHA256, app secret ile; IG için IG app secret | İlgili `user_id`'ye bağlı hesapların token'ı silinir, hesap `revoked` durumuna geçer, audit kaydı |
| `POST /api/social/meta/data-deletion` | FB ve IG | `signed_request` | Aynı | Silme işi kuyruğa alınır. Yanıt: `{ url, confirmation_code }`. `url` → `/sosyal-hesap-veri-silme?code=…` durum sayfası |
| `POST /api/social/threads/uninstall` | Threads | `signed_request` | Threads app secret | Deauthorize ile aynı |
| `POST /api/social/threads/delete` | Threads | `signed_request` | Threads app secret | Data deletion ile aynı |

### Kurallar

- **İmza:** `signed_request = base64url(sig).base64url(payload)`. Algoritma `HMAC-SHA256` olmalı; imza sabit zamanlı karşılaştırılır. Geçersiz imzaya 400 dönülür, hiçbir şey silinmez.
- **Eşleme:**
  - Yalnız payload'daki platform `user_id` ile eşleşen bağlantılar etkilenir. Bir istek başka bir kullanıcının veya workspace'in verisine dokunamaz.
  - ID'ler string olarak saklanır.
- **Silinecek veri:**
  - Token'lar (`secretStore`) ve hesap profil verisi.
  - Gelen kutusu ve yorum önbelleği.
- **Korunacak veri:**
  - Yayın defteri (`socialPublishRecords`), NaHaber'in kendi içeriği olduğu için korunur. Hesap kimliği anonimleştirilir. Saklama süresi `DATA_RETENTION` politikasında tanımlanacak.
  - Audit log korunur, kişisel alanlar maskelenir.
- **İdempotency:** Aynı `user_id` için gelen tekrar istek yeni bir iş açmaz; mevcut `confirmation_code` döner.
- **Panel ayarı:** URL'lerin panele yazılması bir ayar değişikliğidir. Endpoint canlıya alındıktan sonra yapılır.

## Ek gereksinimler

- Workspace veri silme ve "Bağlantıyı kes" düğmesi: token iptali onaylı adımdır, direktif §5.
- Saklama politikası belgesi.
- KVKK aydınlatma metninde sosyal hesap verisi bölümü.
- Gizlilik politikasında Meta, Threads, TikTok ve X verisinin hangi amaçla işlendiği açıkça yazılmalı. Mevcut `/gizlilik` metni bu açıdan Faz 04'te gözden geçirilecek.

**Not:** Teknik uygulama, yasal uyumu tek başına kanıtlamaz. KVKK ve GDPR değerlendirmesi için hukuki görüş önerilir.


---

## Faz 04A — uygulandı (kod), panel kaydı bekliyor

Ayrıntı: `META_COMPLIANCE_IMPLEMENTATION.md`, `META_CALLBACK_INVENTORY.md`, `DATA_RETENTION_POLICY_DRAFT.md`.
Fark: önceki taslaktaki rota adları `/api/social/compliance/{provider}/{deauthorize|data-deletion}` olarak birleştirildi. Gerçek kalan-veri silme otomatik değil (Faz 02 bağımlılığı); talep kaydı ile silme ayrıldı.
