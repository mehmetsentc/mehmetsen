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

---

## Faz 04A.1 — yaşam döngüsü ve legacy eşleme (14 Ara 2026)

### Deauthorize ile veri silme ayrımı

| | Deauthorize | Data deletion |
|---|---|---|
| Bağlantı kapatma (token silme, `disabled`, kural kapatma, kuyruk iptali) | Evet (protokol doğrulanmışsa) | Evet (protokol doğrulanmışsa) |
| `erasureState` | `null` | `pending` → yalnız insan/araç tamamlayınca `completed` |
| Meta yanıtı | `{ok:true}` | `{url, confirmation_code}` |
| Durum sayfası | — | "kalan kayıtların silinmesi henüz tamamlanmadı" |

Otomatik veri değiştirme yalnız `facebook:data-deletion` için açık (tek resmî belgelenmiş protokol). Diğer 5 callback kaydeder + eşler, `pending_review` döner (`SOCIAL_COMPLIANCE_ENFORCE` ile açılır).

### İstek idempotency'si
Anahtar `sha256(provider|event|userId|issued_at)`: aynı istek tekrar gelirse yeni etki yok; aynı kullanıcının sonraki ayrı isteği yeni kayıt (test: "a later, separate request…").

### Hata ve yeniden deneme
`processed/attempts/lastError`. Başarısız revoke → `pending_review`, `processed=false`; aynı isteğin tekrar teslimi veya `retryPendingComplianceRequests()` kaldığı yerden sürdürür (saklanan `matchedAccountIds` ile; ham kimlik saklanmaz). Zamanlanmış çağrı henüz bağlanmadı (Faz 01 yönetici ekranıyla birlikte).

### Veri deposu envanteri ve karar taslağı

| Depo | İçerik | Silme talebinde | Gerekçe |
|---|---|---|---|
| Firestore `socialAccountSecrets` | Şifreli token | **Sil** (uygulandı) | — |
| `socialAccounts` | Profil, izinler | Kişisel alanlar temizlenir (uygulandı); kayıt `disabled` kalır | Defter bütünlüğü |
| `smmQueue` | Bekleyen işler | **İptal** (uygulandı) | — |
| `socialAutomationRules` | Kurallar | Kapat (uygulandı); sil — taslak | — |
| `socialPublishRecords` (defter) | Yayın sonuçları, harici gönderi kimliği | Anonimleştir — taslak | Çift yayın koruması, denetim |
| Inbox: `socialConversations`, `socialMessages`, `socialComments`, `socialReplies` | DM / yorum içeriği | **Sil** — taslak (otomatik değil) | — |
| `socialEngagement`, `socialEngagementQueue` | Etkileşim kayıtları | Sil — taslak | — |
| `socialWebhookEvents` | Gövde hash'i, olay kimliği | Süreli sil (TTL) — taslak | — |
| Analitik / insights önbelleği | Metrik | Sil — taslak | — |
| Medya meta verisi (R2/Firebase Storage) | Üretilen görsel/video yolları | Haber içeriğine ait: saklanır; hesaba özel: sil — taslak | — |
| `socialAuditLog` | Eylem kaydı (token yok) | Saklanır (süreli) | Güvenlik/hesap verebilirlik |
| `socialComplianceRequests` | Hash'li kimlik + kod | Saklanır | Talebin kanıtı |
| PostgreSQL (`src/db/schema/socialGraph.ts`) | NaHaber **okur** profili/takip grafiği — Meta hesap verisi değil | Kapsam dışı | — |
| Yedekler | Firestore PITR/yedek politikası **doğrulanmadı** | Süre dolunca düşer | — |

**Gerçek silme aktivasyonu: BLOCKED** — tenant izolasyonu (Faz 02) yok; DM/yorum/defter kayıtları hesaba bağlı ama müşteri sınırı tanımlı değil; saklama politikası hukuki onay bekliyor.

### K36 — legacy ve eski OAuth bağlantılarının kimlik eşlemesi

Mevcut 65 hesap:
- 60 IG `instagram_login`: `externalId` = IG profesyonel kullanıcı kimliği (`/me` id). IG callback'inin hangi kimliği gönderdiği **belgesiz**; `authorizedPlatformUserId` yok. → Eşleme ancak IG callback'i kanıtla doğrulanınca `externalId` üzerinden yapılabilir; o zamana kadar kayıt + elle inceleme.
- 1 FB (legacy, sayfa): yalnız Page ID var; kişi (app-scoped user) kimliği yok → **hiçbir zaman** Page ID ile eşlenmez.
- 1 Threads `threads_oauth`: `externalId` = Threads kullanıcı kimliği; callback kimliği belgesiz.
- TikTok 2, YouTube 1: Meta callback'i kapsamı dışında.

Kanıtlanabilir strateji:
1. **Doğal yenileme:** Her yeni / yeniden bağlantı `authorizedPlatformUserId` yazar (04A). Toplu yeniden yetkilendirme yapılmaz.
2. **Salt okunur doldurma (backfill) — onaylanırsa:** Token zaten saklı; `GET /me?fields=id` (IG/Threads) ile dönen kimlik `authorizedPlatformUserId`'ye yazılır. Bu bir production veri değişikliği (toplu güncelleme) olduğundan **ayrı onay** gerekir; bu fazda yapılmadı.
3. **Kanıt toplama:** IG/Threads callback'leri kayıt modunda; ilk gerçek çağrıda `signedWith` ve eşleşen hesap sayısı kanıt olur. Kanıtla `SOCIAL_COMPLIANCE_ENFORCE` açılır.
4. **Eşleşmeyen talep:** `no_matching_account` / `pending_review` kaydı; durum sayfası "tamamlandı" demez; yönetici elle inceler (Faz 01'de araç).
5. Kullanıcı adı veya yalnız `externalId` eşleşmesi tek başına aynı kişi kabul edilmez (FB Page ID ≠ kişi kimliği).

---

## Faz 04B (15 Ara 2026)

**Testler (izole):** inceleme alanındaki Facebook silme talebi yalnız o kişinin bağlantısını kapatır; kurumsal ve başka müşteri kayıtları bayt düzeyinde aynı kalır. Facebook deauthorize varsayılan ayarda hiçbir kaydı değiştirmez ve "silindi" demez. Gerçek kullanıcıda deneme yapılmadı.

**Silme ve anonimleştirme kapsamı:** Faz 04A.1'deki tablo geçerli; hukuki onay bekliyor.

**App Review açısından kalan engeller:**
1. Instagram ve Threads callback biçimi belgesiz; panelde Threads alanları boş.
2. Mevcut 65 hesapta kişi kimliği eşlemesi yok (K36). Yeni bağlantılarda var; test hesapları bu engelden etkilenmez.
3. Yayındaki veri silme sayfası gerçek davranıştan fazlasını söylüyor (K69). Düzeltme taslağı: [PRIVACY_TEXT_DRAFT](PRIVACY_TEXT_DRAFT.md).
