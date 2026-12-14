# Facebook Login for Business

Kontrol tarihi: 14 Ara 2026.

## Oluşturulan configuration

| Alan | Değer |
|---|---|
| Ad | NaHaber Social Studio Connect (30 karakter sınırı; önerilen uzun ad sığmadı) |
| Configuration ID | `2143064796394645` (gizli değil) |
| Login variation | General |
| Products | Yok |
| Token tipi | **User access token** |
| Assets | Seçilemez (user token) |
| İzinler | pages_show_list, pages_read_engagement, pages_manage_posts, business_management |

### Neden User access token

Bugünkü kod: kullanıcı token'ı → `/me/permissions` → `/me/accounts` → sayfa token'ı. System-user (business integration) token'ı farklı bir akış ister (kullanıcı business portföyüyle giriş yapar, token portföye ait, varsayılan süresiz; `response_type=code` + `override_default_response_type=true`). Resmî sayfa (https://developers.facebook.com/docs/facebook-login/facebook-login-for-business) system-user token'ı "işletme müşterilerinin varlıklarında otomatik işlemler" için öneriyor — zamanlı yayın bu tanıma uyuyor. **Faz 05'te system-user configuration'ı ayrı oluşturulup kod desteğiyle test edilecek**; şimdiki configuration mevcut kodla birebir uyumlu.

### Neden business_management

Kod (`facebookLogin.ts`): business portföyü üzerinden yönetilen sayfalar bu izin olmadan `/me/accounts`'ta boş dönüyor. Gereklilik kodda kanıtlı.

### IG izinleri neden yok

`instagram_basic` / `instagram_content_publish` FB Login ile IG bağlama akışı (K29) yokken istenmez. Akış eklenince configuration düzenlenecek.

## Kod ve ortam

- `SOCIAL_FB_LOGIN_CONFIG_ID=2143064796394645` Coolify'a eklendi.
- **Bayrak:** `SOCIAL_FB_LOGIN_USE_CONFIG=1` olmadıkça giriş penceresi `scope` ile açılır (mevcut akış). Bayrak açılmadı.
- Açma sırası: rol sahibi test hesabıyla bayrak açık yerel/staging deneme → bayrak production'da 1.
- Meta: "config_id has replaced scope". Rolsüz kullanıcılar için yine Advanced Access gerekli (`public_profile` dahil).

## Rollback

Bayrağı kaldırmak = klasik akış. Configuration silinmez (zararsız).
