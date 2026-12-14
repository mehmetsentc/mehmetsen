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
