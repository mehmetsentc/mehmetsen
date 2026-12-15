# Meta İzin Matrisi

**Kaynak:** Meta Developer paneli, uygulama NaHaber (App ID 1854667422370044). Okuma tarihi 14 Ara 2026, Faz 00.4, salt okunur.

**Kod eşlemesi:** `src/lib/social` taraması.

**API çağrıları:** Panelin "API Çağrıları" sütunundan alındı. "Test" sütunu, Test sayfasındaki App Review ön koşulunu gösterir: son 30 gün içinde en az 1 başarılı test çağrısı.

## Durum sözlüğü

- **Ready for testing:** İzin kullanım durumuna eklenmiş. Yalnız uygulamada rolü olan kullanıcılarla (yönetici, geliştirici, tester) çalışır. **Advanced Access değildir** ve rolsüz kullanıcıya açık değildir.
- **NOT ADDED:** Kullanım durumuna eklenmemiş. Kod isterse OAuth ekranında görünmez veya reddedilir.
- **Advanced / Approved:** Hiçbir izinde yok. App Review başvurusu yapılmamış.
- **App Review'a eklenebilir:** "Ready for testing" izinlerin Eylemler menüsünde "Uygulama İncelemesine Ekle" seçeneği görüldü (örnek: `instagram_business_content_publish`). Gönderim Tech Provider beyanına bağlı (bkz. `TECH_PROVIDER_STATUS.md`).

## Instagram — "Manage messaging & content on Instagram"

| İzin / özellik | Mevcut | Gereken (public) | Çağrı | Test (App Review ön koşulu) | Uygulamadaki karşılığı | Kod | Eksik |
|---|---|---|---|---|---|---|---|
| instagram_business_basic | Ready for testing | Advanced | 121,6 k | Çağrı var | Hesap bağlama, profil, token yenileme | `accounts/connect/instagramLogin.ts`, `accounts/tokenRefresh.ts`, `engagement/fetchers.ts` | App Review |
| instagram_business_content_publish | Ready for testing | Advanced | 77 k | Completed | Foto, carousel, Reels, Story yayını | `instagram.ts`, `accounts/types.ts` | App Review |
| instagram_business_manage_comments | Ready for testing | Advanced | 0 | 0/1 | Yorum okuma ve yanıt | `engagement/fetchers.ts`, `inbox/model.ts` | Test çağrısı, App Review |
| instagram_business_manage_messages | Ready for testing | Advanced | 0 | 0 | DM gelen kutusu | `inbox/model.ts` | Test çağrısı, gerçek DM akışı (Faz 13) |
| instagram_business_manage_insights | Ready for testing | Advanced | 0 | 0/1 | Gönderi ve hesap istatistiği | `engagement/fetchers.ts` | Test çağrısı |
| instagram_basic (FB Login yolu) | Ready for testing | Advanced | 0 | 0/1 | FB Login ile IG bağlama | `instagram.ts`, `diagnose` | Test çağrısı |
| **instagram_content_publish** (FB Login yolu) | **NOT ADDED** | Advanced | — | — | FB Login ile bağlanan IG hesabına yayın | `accounts/types.ts:221` bu izni zorunlu sayıyor | **Kullanım durumuna eklenmeli** (ayar değişikliği). Eklenmezse bu yolla bağlanan hesap yayın yapamaz. |
| instagram_manage_comments | Ready for testing | Advanced | 0 | 0/1 | FB Login yolunda yorum | `engagement/model.ts` | Test çağrısı |
| instagram_manage_messages | Ready for testing | Advanced | 0 | 0 | FB Login yolunda DM | `inbox/model.ts` | Test çağrısı |
| instagram_manage_insights | NOT ADDED | Advanced | — | — | FB Login yolunda istatistik | `engagement/model.ts` | Eklenmeli (Faz 15) |
| Human Agent | Ready for testing | Advanced | 0 | 0 | 7 günlük insan temsilci yanıtı | — | Faz 13 |
| Instagram Public Content Access | Ready for testing | — | 0 | 0 | Hashtag arama | Kullanılmıyor | Gerek yok; başvuruya alınmamalı |
| pages_show_list, pages_read_engagement, business_management, public_profile | Ready for testing | Advanced | 86 / 86 / 5 / 0 | Completed (public_profile 0) | FB Login ortak | aşağıda | — |

**Not:** Panel, "API setup with Instagram login" yolunun legacy olduğunu, yeni özelliklerin yalnız "Unified login"e geldiğini söylüyor. Mevcut 60 IG hesabı bu legacy yolla bağlı. Geçiş, Faz 06'da değerlendirilecek.

## Facebook Pages — "Manage everything on your Page"

| İzin | Mevcut | Gereken | Çağrı | Test | Karşılığı | Kod | Eksik |
|---|---|---|---|---|---|---|---|
| pages_show_list | Ready for testing | Advanced | 86 | 86 çağrı | Sayfa keşfi | `facebookOAuth.ts`, `accounts/connect/facebookLogin.ts` | App Review |
| pages_manage_posts | Ready for testing | Advanced | 86 | Completed | Sayfaya yayın | `facebook.ts`, `facebookOAuth.ts` | App Review |
| pages_read_engagement | Ready for testing | Advanced | 86 | Completed | Etkileşim okuma | `engagement/fetchers.ts` | App Review |
| pages_read_user_content | Ready for testing | Advanced | 0 | 0/1 | Ziyaretçi yorumları | `engagement/fetchers.ts` | Test çağrısı |
| pages_manage_engagement | Ready for testing | Advanced | 0 | 0/1 | Yorum yanıtlama ve gizleme | `inbox/model.ts` | Test çağrısı, Faz 14 |
| pages_manage_metadata | Ready for testing | Advanced | 0 | 0/1 | Webhook aboneliği | `facebookOAuth.ts` | Test çağrısı |
| business_management | Ready for testing | Advanced | 5 | Completed | Business portföyü üzerinden sayfa | `accounts/connect/facebookLogin.ts` (opsiyonel) | Gerçekten gerekip gerekmediği netleşmeli; App Review'da ek gerekçe ister |
| public_profile | Ready for testing | Varsayılan | 0 | 0 | Login | — | — |
| read_insights | NOT ADDED | Advanced | — | — | Sayfa istatistiği | Kodda yok | Faz 15'te eklenir |
| publish_video | Listede yok | — | — | — | — | — | Panelde ayrı izin olarak sunulmuyor; video yayını `pages_manage_posts` ile yapılıyor (Faz 05'te resmî belgeyle teyit edilecek) |

## Messenger — "Engage with customers on Messenger from Meta"

| İzin | Mevcut | Gereken | Çağrı | Test | Karşılığı | Kod | Eksik |
|---|---|---|---|---|---|---|---|
| pages_messaging | Ready for testing | Advanced | 0 | 0/1 | Sayfa mesajları | `inbox/model.ts` (yalnız model) | Gönderim akışı yok (Faz 13); test çağrısı |
| pages_manage_metadata | Ready for testing | Advanced | 0 | 0/1 | Webhook | — | Test çağrısı |
| Human Agent | Ready for testing | Advanced | 0 | 0 | 24 saat sonrası insan yanıtı | — | Faz 13 |
| instagram_manage_messages, instagram_basic | Ready for testing | Advanced | 0 | 0 | IG DM (FB Login yolu) | `inbox/model.ts` | Test çağrısı |
| pages_utility_messaging, marketing_messages_messenger, paid_marketing_messages | NOT ADDED | — | — | — | Pazarlama ve faydacı mesaj | — | Kapsam dışı (toplu mesaj yok) |

## Threads — "Access the Threads API"

Threads ayrı bir uygulama kimliğiyle çalışıyor (Threads app ID 1075099822037283).

| İzin | Mevcut | Gereken | Çağrı | Test | Karşılığı | Kod | Eksik |
|---|---|---|---|---|---|---|---|
| threads_basic | Ready for testing | Advanced | 130 | Completed | Bağlama, profil | `threads.ts`, `accounts/tokenRefresh.ts` | App Review |
| threads_content_publish | Ready for testing | Advanced | 24 | Completed | Yayın | `threads.ts` | App Review |
| threads_manage_insights | Ready for testing | Advanced | 0 | 0/1 | İstatistik | `engagement/fetchers.ts` | Test çağrısı |
| threads_read_replies | Ready for testing | Advanced | 0 | 0/1 | Yanıt okuma | `engagement/fetchers.ts` | Test çağrısı |
| threads_manage_replies | Ready for testing | Advanced | 0 | 0/1 | Yanıt yazma ve gizleme | `inbox/model.ts` | Test çağrısı |
| threads_keyword_search | Ready for testing | — | 105 | Completed | Kodda karşılığı yok | — | Kullanılmıyorsa başvuruya alınmamalı |
| Threads Trending Topics | Ready for testing | — | 0 | 0/1 | Yok | — | Gerek yok |
| threads_manage_mentions | NOT ADDED | Advanced | — | — | Bahsetmeler (direktif §11) | Yok | Faz 07'de eklenir |
| threads_delete | NOT ADDED | Advanced | — | — | Gönderi silme | Yok | Faz 07 |
| threads_location_tagging, threads_profile_discovery, threads_share_to_instagram | NOT ADDED | — | — | — | — | — | Kapsam dışı |

## WhatsApp

- Kullanım durumu yok. "Add use cases" listesinde **eklenebilir** görünüyor ("Connect with customers through WhatsApp", Business portfolio gerekli).
- Henüz eklenmedi. Ayrıntı: `WHATSAPP_ONBOARDING.md`.

## Özet

- **Onaylı (Advanced) izin sayısı: 0.** Rolsüz bir kullanıcı bugün hiçbir platformu bağlayamaz.
- **İlk başvuru paketine hazır izinler** (çağrı var, akış çalışıyor): instagram_business_basic, instagram_business_content_publish, pages_show_list, pages_manage_posts, pages_read_engagement, threads_basic, threads_content_publish.
- **Bloklayıcılar:**
  1. Tech Provider beyanı (geri alınamaz, proje sahibi kararı).
  2. Veri silme ve deauthorize callback'lerinin eksikliği.
  3. Facebook Login for Business configuration'ının olmaması.
  4. `instagram_content_publish` izninin eklenmemiş olması.


---

## Faz 04A değişikliği (14 Ara 2026)

- `instagram_content_publish` Instagram kullanım durumuna **eklendi** → "Ready for testing" (Advanced değil, başvuru yok). 0 çağrı.
- FB Login for Business configuration `2143064796394645`: pages_show_list, pages_read_engagement, pages_manage_posts, business_management.

## Faz 04A.1 (14 Ara 2026)
Değişiklik yok. Graph API Explorer'daki mevcut token izinleri: pages_show_list, business_management, pages_read_engagement, pages_manage_posts. Yeni izin onayı (OAuth) açılmadı.

## Faz 04B — panelden yeniden okuma (15 Ara 2026, salt okunur)

Uygulama **Published**. İşletme doğrulaması **Doğrulanmış** (12 Kas 2026). Dört kullanım durumu duruyor. Zorunlu işlem 0. **Advanced Access: 0.**

| İzin | Durum | Çağrı |
|---|---|---|
| instagram_business_basic | Ready for testing | 120,4 k |
| instagram_business_content_publish | Ready for testing | 75,9 k |
| pages_show_list | Ready for testing | 97 |
| pages_manage_posts | Ready for testing | 97 |
| pages_read_engagement | Ready for testing | 97 |
| threads_basic | Ready for testing | 128 |
| threads_content_publish | Ready for testing | 24 |

Test sayfasında dört kullanım durumu "Testing in progress". Test sayfası bir testin 30 gün geçerli olduğunu, verinin 24 saat içinde göründüğünü yazıyor. Facebook test kullanıcısı: 0. Threads test hesabı: 1 (mevcut kurumsal hesap). Hiçbir ayar değiştirilmedi, tester silinmedi.
