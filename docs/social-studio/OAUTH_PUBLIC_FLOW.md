# Public OAuth Akışı — Mevcut Durum ve Hedef

14 Ara 2026, Faz 00.4. Panel ve kod karşılaştırması.

## Callback adresleri

| Akış | Kod (`accounts/connect/oauthConfig.ts`) | Panel | Eşleşme |
|---|---|---|---|
| Facebook Login | `/api/admin/social/oauth/facebook/callback` | FB Login for Business, Valid OAuth Redirect URIs (Strict Mode açık) | ✅ |
| Instagram Login | `/api/admin/social/oauth/instagram/callback` | Instagram business login, OAuth redirect URIs | ✅ |
| Threads | `/api/admin/social/oauth/threads/callback` | Threads, Redirect Callback URLs | ✅ |
| Eski BYO Facebook (Onyeditivi) | `/api/admin/social/facebook-app/callback` | Kullanıcının **kendi** Meta uygulamasında tanımlı; NaHaber uygulamasında değil | Beklenen. Korunur. |
| TikTok, YouTube | `/api/admin/social/oauth/{tiktok,youtube}/callback` | Meta dışı | — |

## Facebook Login for Business

- **Panelde configuration yok** ("Configurations" boş).
- Kod `SOCIAL_FB_LOGIN_CONFIG_ID` ortam değişkeni tanımlıysa `config_id` kullanıyor; değilse klasik `scope` gönderiyor (`facebookLogin.ts:38-43`). Değişken tanımlı olmadığı için bugün klasik scope akışı çalışıyor.
- Meta, Business tipi uygulamalarda `config_id` kullanılmasını bekliyor. Public açılımdan önce şunlar yapılmalı:
  - Panelde bir configuration oluşturmak. İçerik:
    - Token tipi: User access token.
    - Varlıklar: Pages, Instagram hesapları.
    - İzinler: `pages_show_list`, `pages_read_engagement`, `pages_manage_posts`, `instagram_basic`, `instagram_content_publish`; Faz 13–15'te genişler.
  - Configuration ID'yi Coolify'a `SOCIAL_FB_LOGIN_CONFIG_ID` olarak eklemek.
  - Bunlar ayar değişikliği. Faz 04'te yapılacak; geri alınabilir.
- Client OAuth login: açık. Web OAuth: açık. Enforce HTTPS: açık. Strict Mode: açık. JS SDK login: kapalı. Uygun.

## Instagram

- Panel uyarısı: "API setup with Instagram login" artık **legacy**. Yeni özellikler yalnız "API setup with Unified login"e geliyor.
- Mevcut 60 IG hesabı Instagram Login ile bağlı ve çalışıyor.
- Unified login'e geçiş Faz 06'da planlanacak. Mevcut bağlantılar bozulmayacak.
- Webhook:
  - Callback `https://www.nahaber.com/api/social/webhooks/meta` tanımlı ve 8 alan abone (comments, messages, message_reactions, messaging_*).
  - Alanlar v26.0/v27.0 sürümünde işaretli. Kodun Graph sürümü v25.0. Güncel sürüm tablosu Faz 05/06'da yeniden kontrol edilecek.
  - `SOCIAL_META_WEBHOOK_VERIFY_TOKEN` Coolify'da tanımlı değil. Yeniden doğrulama yapılırsa başarısız olur (K, Faz 00.3).

## Threads

- Ayrı Threads app ID kullanılıyor.
- Tek tester var (onyeditivi).
- Uninstall ve Delete callback'leri boş (`DATA_DELETION_COMPLIANCE.md`).
- "Threads Webhooks" ürünü eklenmemiş.

## Faz 04A güncellemesi

- FB Login configuration `2143064796394645` oluşturuldu; `SOCIAL_FB_LOGIN_CONFIG_ID` Coolify'da. `config_id` yalnız `SOCIAL_FB_LOGIN_USE_CONFIG=1` ile kullanılır (FACEBOOK_BUSINESS_LOGIN.md).
- Instagram Login resmî belgede kullanımdan kaldırılmış değil (INSTAGRAM_UNIFIED_LOGIN_PLAN.md).
- Bağlantılarda `authorizedPlatformUserId` kaydediliyor (uyum callback eşlemesi).

## Hedef public akış (direktif §3)

```
Kullanıcı → Hesap Merkezi → Platform seç
  → /api/admin/social/oauth/{platform}/start   (state + PKCE/çerez bağlama; mevcut)
  → Resmî OAuth ekranı (FB: config_id · IG: Unified login · Threads: threads_* scope)
  → callback → token şifreli (secretStore) → hesap keşfi → kullanıcı hesap seçer
  → capability hesaplama (verilen izinler × hesap tipi)
  → workspace'e bağlama (Faz 02) → yayın, zamanlama, analiz
```

**Engeller:**

- Advanced Access yok: rolsüz kullanıcılar reddedilir.
- Workspace izolasyonu yok (Faz 02).
- Deauthorize ve silme callback'leri yok.

## Faz 03 — müşteri akışı (15 Ara 2026)

Aynı callback adresleri kullanılır; Meta panelinde değişiklik gerekmez.

```
/social-studio/accounts → POST /api/social-studio/workspaces/{ws}/accounts/connect
  → platformun resmî izin sayfası
  → /api/admin/social/oauth/{platform}/callback   (CMS oturumu yalnız kurumsal/il bağlantısında aranır)
  → /social-studio/accounts (sonuç gösterilir, adres temizlenir)
```

- Dönüş adresi, `state` kaydındaki sabit listeden seçilir; istemciden adres alınmaz.
- Bağlantı, başlatılan alana yazılır. Dönüşten önce başka sekmede alan değiştirmek sonucu değiştirmez (E2E 10).
- **Public OAuth kapalıdır.** Advanced Access 0. Rolü olmayan kullanıcı Meta tarafından reddedilir; arayüz bunu açıkça yazar.
- Taklit OAuth yalnız `tests/social-studio-e2e` içindedir. Uygulama kodunda taklit yolu yoktur, production derlemesinde açılamaz.
