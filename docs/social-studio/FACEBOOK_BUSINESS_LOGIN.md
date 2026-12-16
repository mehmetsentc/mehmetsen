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

---

## Faz 04A.1 — configuration değerlendirmesi (14 Ara 2026)

| # | Soru | Sonuç |
|---|---|---|
| 1 | User Access Token uygun mu? | **Evet.** Kod kullanıcı token'ı → `/me/accounts` → sayfa token'ı akışını kullanıyor; system-user token farklı akış (`response_type=code`, `override_default_response_type`) ve müşteri BM'sinde sistem kullanıcısı ister → Faz 05. |
| 2 | General varyasyon doğru mu? | **Evet.** WhatsApp/Marketing varyasyonu kullanılmıyor. |
| 3 | `business_management` gerekli mi? | **Koşullu gerekli.** Business portfolio üzerinden yönetilen sayfalar onsuz `/me/accounts`'ta görünmez (API 200 + boş liste döner; `facebookLogin.ts`). Doğrudan sayfa rolü olanlar için gerekmez. App Review'da ayrı gerekçe ister → ilk 7'lik pakette yok; çıkarılırsa portföy sayfaları bağlanamaz. Karar: configuration'da kalır, App Review'a 2. pakette eklenir. |
| 4 | FB sayfaları + IG varlıkları aynı configuration ile yönetilebilir mi? | Teknik olarak **evet** (configuration'a `instagram_basic`, `instagram_content_publish` eklenebilir). Ama FB Login ile IG bağlama akışı **kodda yok** (K29) → bu fazda eklenmedi; eklenseydi kullanıcıya gereksiz izin sorulurdu. |
| 5 | IG izinleri eklenebilir mi? | Evet; `instagram_content_publish` artık kullanım durumunda. Akış yazılınca (Faz 06) **ayrı configuration** önerilir: FB-yalnız bağlayan müşteriye IG izni sorulmaz (en az izin). |
| 6 | Ayrı configuration gerekir mi? | Şimdi hayır; Faz 06'da "FB + IG" için ikinci configuration. Mevcut silinmez. |
| 7 | config_id ↔ OAuth callback uyumu | Callback aynı: `/api/admin/social/oauth/facebook/callback` (panelde "Valid OAuth Redirect URIs" listesinde tek kayıt, Strict Mode). `config_id` yalnız diyalog parametresini değiştirir; state/PKCE/callback değişmez. Testler: `connectFlows.test.ts` (bayrak kapalı → scope, açık → config_id). |

**Bayrak:** `SOCIAL_FB_LOGIN_USE_CONFIG` production'da **açılmadı**. Açmadan önce: rol sahibi hesapla tek bağlantı denemesi (yeni bağlantı = gerçek hesap değişikliği değil, ama mevcut FB sayfası legacy olduğundan etkilenmez). Public OAuth erişimi kapalı kalır (tenant izolasyonu yok).

---

## Faz 04B.3 — en az izinli giriş (16 Ara 2026)

- **Müşteri alanları** artık yalnız `pages_show_list, pages_read_engagement, pages_manage_posts` ister. NaHaber'in kendi hesaplarının girişi değişmedi. Yeni configuration gerekmedi; mevcut configuration'a dokunulmadı.
- **Bedeli:** Meta, `business_management` verilmeden işletme portföyüne bağlı Sayfaları `/me/accounts` listesinde döndürmüyor ([v17 değişiklik notu](https://developers.facebook.com/docs/graph-api/changelog/version17.0/)). Bu Sayfaların sahipleri bağlanamaz; ekranda nedeni yazıyor. Genel açılıştan önce bu izin ikinci pakette istenmeli.
- **Kanıt sınırı:** mevcut test kullanıcısı `business_management` iznini daha önce verdiği için, bu kullanıcıyla yapılan deneme izinsiz listelemeyi kanıtlamaz. İzni geri almak Çanakkale bağlantısını da etkiler; yapılmadı. Kanıt için izni hiç vermemiş ikinci bir kullanıcı gerekir.
