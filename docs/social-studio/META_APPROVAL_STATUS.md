# Meta Onay Durumu

> **Faz 04A.1 (14 Ara 2026):** Advanced Access 0, App Review başvurusu yok, Tech Provider beyanı yok. FB Login configuration `2143064796394645` (User token, bayrak kapalı); `instagram_content_publish` "Ready for testing" (onay değil). Uyum callback durumu: [META_CALLBACK_INVENTORY.md](META_CALLBACK_INVENTORY.md).

> **Güncel (Faz 00.4, 14 Ara 2026):** izin başına ayrıntı [META_PERMISSION_MATRIX.md](META_PERMISSION_MATRIX.md), plan [META_PUBLIC_ACCESS_PLAN.md](META_PUBLIC_ACCESS_PLAN.md), Tech Provider [TECH_PROVIDER_STATUS.md](TECH_PROVIDER_STATUS.md). Advanced Access 0; Tech Provider beyanı yok (geri alınamaz, proje sahibi kararı).

> 14 Ara 2026. Meta Developer Dashboard ve Business Settings salt okunur incelendi (iki tur). Hiçbir ayar değiştirilmedi, başvuru gönderilmedi, yeni uygulama oluşturulmadı. Uygulama sırları ve kişisel e-posta adresleri bu belgeye yazılmadı.

## Uygulamalar

| Uygulama | App ID | Mode | Business | Not |
|---|---|---|---|---|
| **NaHaber** (ana) | 1854667422370044 | **Live** | Nahaber.com | Business tipi, Facebook Login for Business. Instagram alt uygulaması "NaHaber-IG" (IG app ID 1077133415317190) |
| AIpostBee | 1709626250252440 | In development | Nahaber.com | Ayrı ürün denemesi; NaHaber kodunda kullanılmıyor (doğrulanmadı) |
| Onyeditivi | 1592166035803644 | In development | Onyedi Tivi | Eski BYO Facebook akışıyla ilişkili olabilir (doğrulanmadı) |

Kullanım durumları (NaHaber): Threads API, Instagram (mesaj + içerik), Pages (her şey), Messenger. **WhatsApp kullanım durumu yok.**

## Süreçler (birbirine karıştırılmamalı)

| Süreç | Durum | Kanıt |
|---|---|---|
| Business Verification | ✅ Doğrulandı — KSD Organizasyon San. ve Tic. Ltd. Şti., 12 Kas 2026 | Business Settings › Güvenlik Merkezi |
| App Mode | ✅ Live | My Apps |
| App Review gönderimi | ❌ **Hiç gönderilmemiş** ("Not submitted", liste boş) | App Review › Submissions |
| Advanced Access | ❌ Yok — tüm izinler "Ready for testing" (Standard) | Use case › Permissions |
| Tech Provider | ❌ Değil — panoda "Become a Tech Provider" çağrısı | Dashboard |
| Access Verification | Meta, Tech Provider'lar için 9 Eki 2026'da kaldırdı (resmî blog, research [13]) — **uygulanmaz** | research/PLATFORM_API_SUPPORT.md |
| Data Use Checkup | **UNKNOWN** — panoda ve uyarı kutusunda bulunamadı (gerekli işlem 0) | Dashboard |
| Privacy Policy URL | ✅ `https://www.nahaber.com/gizlilik` (HTTP 200) | Settings › Basic |
| Terms of Service URL | ✅ `https://www.nahaber.com/ayarlar/kosullar` (HTTP 200) | Settings › Basic |
| User Data Deletion | ⚠️ Talimat sayfası URL'si `…/sosyal-hesap-veri-silme` (HTTP 200). **Signed-request callback kodda yok** | Settings › Basic + kod |
| Facebook Login redirect | ✅ Strict mode; tek URI `…/api/admin/social/oauth/facebook/callback` — kodla aynı | FB Login for Business › Settings |
| Instagram webhook | ✅ Callback `…/api/social/webhooks/meta`; comments, live_comments, messages, message_edit, message_reactions vb. alanlar abone (v26/v27). Meta notu: webhook almak için uygulama yayında olmalı → Live ✔ | Instagram › API setup |
| Webhook verify token (sunucu) | ❌ CMS uyarısı: `SOCIAL_META_WEBHOOK_VERIFY_TOKEN` eksik/kısa; canlı GET doğrulaması 403 | Hesap Merkezi (cms-19) |
| Threads redirect | ✅ `…/api/admin/social/oauth/threads/callback` | Threads › Settings |
| Threads Uninstall / Delete callback | ❌ **Boş** | Threads › Settings |
| Uygulama rolleri | Admin 2, Developer 1, **Tester 62** | App roles |
| Hız sınırı kullanımı | %0 | Dashboard |

## Tester zorunluluğunun gerçek nedeni

Standard Access izinleri yalnız uygulamada **rolü olan** (admin/developer/tester) kullanıcıların varlıkları için veri döndürür. NaHaber Business Verification'ı tamamladı ve uygulama Live, ama **hiçbir izin için App Review yapılmadı**, dolayısıyla Advanced Access yok. 62 tester bu yüzden eklendi: her il hesabının sahibi tester olarak tanımlanınca Standard Access onun hesabında çalışıyor. Rolü olmayan bir müşteri bugün hesap bağlayamaz (bağlasa da API veri döndürmez).

"Meta Business onayı var" ≠ izin onayı. Gereken sıra: (1) App Review başvurusu, izin başına ekran kaydı + kullanım açıklaması → (2) Advanced Access → (3) başka işletmelere hizmet ve WhatsApp için Tech Provider. Data Deletion callback ve Threads uninstall/delete callback'leri incelemeden önce tamamlanmalı.

## İzin başına değerlendirme

Sütunlar: mevcut erişim (panelden), son 30 gün çağrı sayısı, Social Studio için gerekli mi, App Review'a hazır mı (kodda kullanım + ekran kaydı yapılabilir mi).

| İzin | Erişim | Çağrı | Gerekli mi | İnceleme hazırlığı |
|---|---|---|---|---|
| instagram_business_basic | Standard | ~121,6 bin | Evet | Hazır (bağlama + profil) |
| instagram_business_content_publish | Standard | ~77 bin | Evet | Hazır (Composer akışı kaydedilebilir) |
| instagram_business_manage_comments | Standard | 0 | Evet (Inbox) | Kod var, 62 hesapta izin verilmemiş; önce gerçek kullanım |
| instagram_business_manage_messages | Standard | 0 | Evet (Inbox) | Kod var; webhook verify token eksik → önce düzelt |
| instagram_business_manage_insights | Standard | 0 | Evet (Analitik) | Kod var; çağrı yok |
| Human Agent | Standard | — | Opsiyonel (7 gün yanıt penceresi) | Inbox fazında |
| Instagram Public Content Access | Standard | — | Hayır (şimdilik) | Gereksiz izin istemek reddi zorlaştırır |
| pages_show_list | Standard | 86 | Evet | Hazır |
| pages_manage_posts | Standard | 86 | Evet | Hazır |
| pages_read_engagement | Standard | 86 | Evet | Hazır |
| pages_read_user_content | Standard | 0 | Evet (yorumlar) | Kod var |
| pages_manage_engagement | Standard | 0 | Evet (yorum yanıt/gizle) | Kod var |
| pages_manage_metadata | Standard | 0 | Evet (webhook aboneliği) | "DM aboneliği aç" butonu kullanacak |
| pages_messaging | Standard | 0 | Evet (Messenger Inbox) | Kod var |
| business_management | Standard | 5 | Evet (varlık keşfi) | Hazır |
| read_insights | **Eklenmemiş** | — | Evet (sayfa analitiği) | Kod yok |
| threads_basic | Standard | 130 | Evet | Hazır |
| threads_content_publish | Standard | 24 | Evet | Hazır |
| threads_keyword_search | Standard | 105 | Hayır (gündem izleme dışında) | İstenmeyebilir |
| threads_manage_insights | Standard | 0 | Evet | Kod var |
| threads_read_replies / threads_manage_replies | Standard | 0 | Evet | Kod var |
| threads_manage_mentions | **Eklenmemiş** | — | Evet (Inbox) | Kod yok |
| threads_delete | **Eklenmemiş** | — | Opsiyonel | Kod yok |
| whatsapp_business_management / messaging | Kullanım durumu yok | — | Faz 08 | Tech Provider gerekir |

## Faz 04'te yapılacaklar (güncel)

1. Meta Data Deletion signed-request callback (+ Deauthorize) uçlarını yazmak; Threads Uninstall/Delete callback URL'lerini doldurmak (**ayar değişikliği — kullanıcı onayı**).
2. `SOCIAL_META_WEBHOOK_VERIFY_TOKEN` değerinin Coolify'da tanımlanması (**ortam değişkeni — kullanıcı onayı**), ardından webhook doğrulaması.
3. İzin başına İngilizce kullanım açıklaması + test senaryosu + ekran kaydı taslağı (yukarıdaki "Gerekli mi = Evet" satırları).
4. `read_insights`, `threads_manage_mentions` izinlerinin uygulamaya eklenmesi (onay ile).
5. Rolü olmayan bağımsız test hesabıyla kabul testi planı. Son gönderim kullanıcı onayıyla.
