# Meta Callback Envanteri

Kontrol tarihi: 14 Ara 2026. Kod: `src/app/api/social/compliance/[provider]/[event]/route.ts`, `src/lib/social/compliance/*`.

| Panel alanı | Panel yeri | Endpoint (kod) | İmza sırrı | Yanıt | Panel durumu |
|---|---|---|---|---|---|
| Deauthorize callback URL | FB Login for Business → Ayarlar | `https://www.nahaber.com/api/social/compliance/facebook/deauthorize` | `SOCIAL_FB_APP_SECRET` | `{"ok":true}` | Boş — canlıya alımdan sonra yazılacak |
| Data Deletion Request URL | FB Login for Business → Ayarlar | `…/compliance/facebook/data-deletion` | `SOCIAL_FB_APP_SECRET` | `{url, confirmation_code}` | Boş |
| Deauthorize callback URL | Instagram → API setup with Instagram login → Business login settings | `…/compliance/instagram/deauthorize` | `SOCIAL_IG_APP_SECRET` | `{"ok":true}` | Boş |
| Data deletion request URL | Aynı yer | `…/compliance/instagram/data-deletion` | `SOCIAL_IG_APP_SECRET` | `{url, confirmation_code}` | Boş |
| Uninstall / Deauthorize callback URL | Threads → Settings | `…/compliance/threads/deauthorize` | `SOCIAL_THREADS_APP_SECRET` | `{"ok":true}` | Boş |
| Delete / Data Deletion Requests URL | Threads → Settings | `…/compliance/threads/data-deletion` | `SOCIAL_THREADS_APP_SECRET` | `{url, confirmation_code}` | Boş |
| Webhook callback | Instagram / Messenger webhooks | `https://www.nahaber.com/api/social/webhooks/meta` | FB veya IG app secret (`X-Hub-Signature-256`) | `ok` | Tanımlı (değiştirilmedi) |
| Veri silme bilgi sayfası (callback DEĞİL) | App settings → Basic → User data deletion | `https://www.nahaber.com/sosyal-hesap-veri-silme` | — | HTML; `?code=` ile durum | Tanımlı |

## Rollback

Panel alanları bugün boş. Geri dönüş = alanı yeniden boşaltmak; endpoint'ler kodda kalsa da çağrılmaz.

## Resmî kaynaklar (Kontrol tarihi: 14 Ara 2026)

- Data Deletion Request Callback: https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback — POST `signed_request`; HMAC-SHA256, kodlanmış payload üzerinden, app secret ile; yanıt `{url, confirmation_code}`; durum sayfası insan tarafından okunabilir olmalı. Süre sınırı belirtilmemiş.
- FB deauthorize callback sayfası (`/docs/facebook-login/guides/advanced/deauth-callback`) **404**. Biçim, veri silme callback'iyle aynı `signed_request` kabul edildi (doğrulanmadı).
- Instagram Login callback'leri: alanlar https://developers.facebook.com/documentation/instagram-platform/create-an-instagram-app.md adım 9'da. **Payload biçimi ve imza sırrı belgelenmemiş.** IG app secret varsayıldı; ilk gerçek çağrı `compliance_callback_rejected reason=bad_signature` loguyla doğrulanacak.
- Threads: belgelerde alan adları "Deauthorize callback URL" ve "Data Deletion Requests URL" (panelde "Uninstall / Delete"). **Protokol belgelenmemiş.** Threads app secret varsayıldı.

---

## Faz 04A.1 — protokol doğrulaması ve davranış (14 Ara 2026)

Resmî belge yeniden incelendi (kaynaklar aşağıda). **Yalnız Facebook Data Deletion Request Callback belgelenmiş.**

| Callback | Belge durumu | Kod davranışı (varsayılan) |
|---|---|---|
| FB Data Deletion | POST, `signed_request` (base64url sig.payload), HMAC-SHA256, "app secret", `user_id` = app-scoped kullanıcı kimliği, yanıt `{url, confirmation_code}`, HTTPS. İçerik türü (form), retry, timeout belgesiz. | **Etkin** (eşleşirse bağlantı kapatılır) |
| FB Deauthorize | Güncel resmî sayfa **yok** (eski sayfa 404). Yalnız genel signed_request referansı. | Kayıt + eşleme, değişiklik yok |
| IG Deauthorize / Data deletion | Panel alanları belgede var; yöntem, payload, sır, `user_id` anlamı **belgesiz** | Kayıt + eşleme, değişiklik yok; IG sırrı olmazsa Meta app secret denenir, `signedWith` kaydedilir |
| Threads Deauthorize / Data deletion | Alan adları "Deauthorize callback URL" / "Data Deletion Requests URL"; protokol **belgesiz** | Aynı (Threads sırrı, yedek Meta app secret) |

Etkinleştirme: `SOCIAL_COMPLIANCE_ENFORCE` (örn. `facebook:data-deletion,instagram`). İlk gerçek çağrıların logu (`compliance_callback` → `signedWith`, `matched`) kanıt olmadan açılmaz.

Kaynaklar (14 Ara 2026):
- https://developers.facebook.com/docs/development/create-an-app/app-dashboard/data-deletion-callback
- https://developers.facebook.com/docs/reference/login/signed-request
- https://developers.facebook.com/documentation/instagram-platform/create-an-instagram-app
- https://developers.facebook.com/documentation/threads/get-started/create-an-app.md
- https://developers.facebook.com/docs/graph-api/webhooks/getting-started

---

## Faz 04B — panel ve belge yeniden kontrolü (15 Ara 2026)

| Callback | Panel | Protokol | Davranış |
|---|---|---|---|
| Facebook data deletion | Kayıtlı | Belgeli | Eşleşen bağlantıyı kapatır; kalan veri "tamamlanmadı" |
| Facebook deauthorize | Kayıtlı | Veri silme belgesinde anlatılmıyor | Yalnız kayıt ve eşleme |
| Instagram deauthorize / deletion | Bu turda açılmadı (14 Ara: boş) | Belgesiz | Yalnız kayıt ve eşleme |
| Threads uninstall / delete | **Boş** | Alan adları var, gövde biçimi belgesiz | Yalnız kayıt ve eşleme |

Veri silme belgesi Threads ve Instagram'ın aynı biçimi kullandığını söylemiyor; varsayım yapılmadı. Gerçek biçim ancak test hesabıyla bir kaldırma denemesinde görülebilir (onay sonrası, yalnız test hesabı).

---

## Faz 04B.3 (16 Ara 2026)

Altı uç da panelde kayıtlı; kaydetme sonrası sayfa yenilenerek (Threads) ve panelin onay iletisiyle (Instagram) görüldü. Canlıda altısı da GET'e 405, bozuk imzaya 400 dönüyor.

| Uç | Panel | Davranış |
|---|---|---|
| Facebook silme / izin kaldırma | Kayıtlı (önceden) | Silme talebi bağlantıyı kapatır; izin kaldırma yalnız kaydedilir |
| Instagram izin kaldırma / silme | **Bugün yazıldı** | Yalnız kayıt ve eşleme; hiçbir hesabı değiştirmez |
| Threads kaldırma / silme | **Bugün yazıldı** | Aynı |

Gerçek Instagram ve Threads çağrısı gelmedi: NOT TESTED. Gövde biçimi belgede yok. Geri alma: dört alanı boşaltmak.
