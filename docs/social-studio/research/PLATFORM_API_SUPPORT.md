# Platform API Desteği — resmi belgelere göre durum (14 Aralık 2026)

> Kapsam: Facebook Sayfaları, Instagram, Threads, WhatsApp Business Platform (Cloud API), TikTok, X (API v2).
> Yöntem: Yalnız resmi geliştirici belgeleri (developers.facebook.com, developers.tiktok.com, docs.x.com) okundu. Hiçbir hesaba girilmedi, form doldurulmadı, kayıt olunmadı.
> Belge metinleri veri olarak ele alındı. Alıntı yerine özet verildi. Her hücrenin kaynağı köşeli parantezdeki numaradır; numaralar en alttaki "Kaynaklar" listesindedir.

## Durum etiketleri

| Etiket | Anlamı |
|---|---|
| **SUPPORTED** | Platform API'si destekliyor; ek inceleme/ücret gerekmiyor (ya da yalnız kendi hesabınız için geçerli). |
| **APPROVAL_REQUIRED** | Destekleniyor ama App Review / audit / Advanced Access / İşletme Doğrulaması / ücretli kullanım ya da iş ortaklığı gerekiyor. |
| **UNSUPPORTED** | Herkese açık API yok (ya da belgelerde açıkça kapsam dışı). |
| **UNKNOWN** | Bu çalışmada resmi belgelerden doğrulanamadı. |

**Önemli varsayım:** Tablolardaki durum, **başka kişilerin/işletmelerin hesaplarına (uygulamada rolü olmayan, "tester" olmayan kullanıcılara) hizmet vermek** için geçerlidir. Meta'da kendi sahip olduğunuz/yönettiğiniz hesaplar için Standard Access yeterlidir; aynı özellik üçüncü taraf için Advanced Access ister [12][15].

---

## 1. Facebook Sayfaları (Pages API, Graph API)

Genel kural: Sayfa ile ilgili tüm izinler ve "Feature"lar canlı uygulamada kullanılmadan önce App Review ister; rolü olmayan kullanıcılardan izin almak için Advanced Access gerekir [1]. Advanced Access için İşletme Doğrulaması (Business Verification) zorunludur, ayrıca yıllık Data Use Checkup gerekir [12]. Ekim 2026'da Tech Provider uygulamaları için ayrı "Access Verification" adımı kaldırıldı; ancak başka işletmelerin verisine erişmek için İşletme Doğrulaması ve gelişmiş izinler için App Review sürüyor [13].

| Özellik | Platform durumu | Gerekli izin/onay | Not | Kaynak |
|---|---|---|---|---|
| OAuth / hesap bağlama | APPROVAL_REQUIRED | Facebook Login (for Business); Advanced Access + App Review + İşletme Doğrulaması | Sayfada CREATE_CONTENT/MANAGE/MODERATE görevleri olan kişi giriş yapmalı | [1][2][12][13] |
| Hesap keşfi (yönetilen Sayfalar) | APPROVAL_REQUIRED | `pages_show_list` (Reels/Stories belgelerinde listeleniyor); `GET /me/accounts` | Her Sayfa için ayrı Page token döner; birden çok Sayfa varsa kullanıcıya seçim sunulmalı | [1][4][5] |
| Metin gönderisi | APPROVAL_REQUIRED | `pages_manage_posts`, `pages_read_engagement`, `pages_manage_engagement`, `pages_read_user_engagement` | `POST /{page-id}/feed` (`message`) | [2] |
| Bağlantı gönderisi | APPROVAL_REQUIRED | Aynı | `link` parametresi | [2] |
| Tek görsel | APPROVAL_REQUIRED | Aynı | `POST /{page-id}/photos` (`url`) | [2] |
| Çoklu görsel | APPROVAL_REQUIRED | Aynı | Görseller `published=false` yüklenir, `attached_media` ile tek gönderide birleştirilir; yayınlanmayan yükleme ~24 saat sonra silinir | [3] |
| Video | APPROVAL_REQUIRED | + `publish_video` | Ayrıntı Video API rehberinde | [2] |
| Reels | APPROVAL_REQUIRED | `pages_show_list`, `pages_read_engagement`, `pages_manage_posts` | Yalnız Sayfalara; 3 aşamalı yükleme (start → rupload → finish) | [4] |
| Story (Sayfa) | APPROVAL_REQUIRED | `pages_manage_posts`, `pages_read_engagement`, `pages_show_list` | Fotoğraf ve video story; video ≤ 60 sn | [5] |
| Zamanlanmış yayın (yerel) | APPROVAL_REQUIRED | Gönderi izinleri | Feed: `published=false` + `scheduled_publish_time`, 10 dk–30 gün; Reels: `video_state=SCHEDULED`, 10 dk–29 gün | [2][4] |
| İlk yorum | APPROVAL_REQUIRED | `pages_manage_engagement` vb. | Sayfa adına `POST /{post-id}/comments` ile yorum yapılabilir; "ilk yorum" ayrı bir özellik değil, yayın sonrası yorumdur | [6] |
| Yorum okuma | APPROVAL_REQUIRED | `pages_read_engagement`, `pages_read_user_engagement` | `GET /{post-id}/comments` | [6] |
| Yoruma yanıt | APPROVAL_REQUIRED | `pages_manage_engagement` + MODERATE görevi | | [6] |
| Yorum gizleme / silme | APPROVAL_REQUIRED | İzin adı Comment referansında açık yazılmıyor; MODERATE görevi silmeyi kapsıyor | `is_hidden` yalnız Sayfa yorumlarında; `DELETE /{comment-id}` | [1][7] |
| Bahsetmeler (@mention) | APPROVAL_REQUIRED | "Page Mentioning" Feature | Yalnız gönderiyi yazan veya yorum yapan kişi anılabilir | [6] |
| DM okuma/gönderme | APPROVAL_REQUIRED | Messenger Platform; MESSAGING görevi | 24 saat standart pencere; Click-to-Messenger reklamından sonra 7 güne kadar; HUMAN_AGENT etiketi ayrı 7 günlük pencere; diğer etiketler yalnız onaylı kullanım durumları | [1][10] |
| Sayfa analitiği | APPROVAL_REQUIRED | `read_insights`, `pages_read_engagement`, ANALYZE görevi | Herkese açık Sayfa verisi 2 yıl saklanır | [8] |
| Gönderi analitiği | APPROVAL_REQUIRED | Aynı | `/{post-id}/insights` | [8] |
| Kaldırılan metrikler | — | — | Haziran 2026'da (tüm sürümler) erişim (reach) metrikleri (`page_impressions_unique`, `post_impressions_unique`), video ve story gösterimleri, 3 sn izleyici metrikleri kaldırıldı; yerine `page_total_media_view_unique`, `post_total_media_view_unique`, `page_media_view`, `post_media_view` | [8][9] |
| Webhook | APPROVAL_REQUIRED | Sayfa webhook'ları | Yorum ve tepki bildirimleri | [1] |
| Token ömrü | SUPPORTED | — | Kısa ömürlü kullanıcı tokeni → uzun ömürlü (~60 gün); uzun ömürlü kullanıcı tokeninden alınan Page token'ın sabit bitişi yok (belirli koşullarda geçersizleşir); süresi dolmuş token yenilenemez | [11] |
| Yayın limiti | — | — | Reels: Sayfa başına 24 saatte 30 API yayını | [4] |

**Medya kısıtları (Reels/Story video):** MP4, 9:16, önerilen 1080x1920 (en az 540x960), 24–60 fps, Reels 3–90 sn (story olarak 60 sn), H.264/H.265, AAC 48 kHz [4][5]. Story fotoğraf: JPEG/BMP/PNG/GIF/TIFF, en çok 10 MB [5].

---

## 2. Instagram (Instagram API — Instagram Login ve Facebook Login)

İki kurulum var: **Instagram Login** (`graph.instagram.com`, Facebook Sayfası gerekmez) ve **Facebook Login** (`graph.facebook.com`, IG profesyonel hesap bir Sayfaya bağlı olmalı). Meta yeni entegrasyonlar için "Unified Login"i öneriyor [15]. Her ikisinde de profesyonel (Business/Creator) hesap şart [15][16]. Kendi hesaplarınız dışında hesaplara hizmet için **Advanced Access + App Review + İşletme Doğrulaması** gerekir [15].

| Özellik | Platform durumu | Gerekli izin/onay | Not | Kaynak |
|---|---|---|---|---|
| OAuth / hesap bağlama | APPROVAL_REQUIRED | IG Login: `instagram_business_basic` (+ ilgili `instagram_business_*`). FB Login: `instagram_basic`, `pages_show_list`, `pages_read_engagement` | Advanced Access + App Review + İşletme Doğrulaması | [15] |
| Hesap keşfi | APPROVAL_REQUIRED | FB Login: Sayfalar üzerinden bağlı IG hesabı; IG Login: doğrudan oturum açan hesap | | [15] |
| Metin gönderisi (yalnız metin) | UNSUPPORTED | — | Yayın görsel/video/reels/story/carousel üzerinden; yalnız metin türü belgelerde yok | [16] |
| Tek görsel | APPROVAL_REQUIRED | IG Login: `instagram_business_content_publish`; FB Login: `instagram_content_publish` | Yalnız JPEG; medya yayın anında herkese açık URL'de olmalı; `alt_text` (Mart 2025'ten beri, reels/story hariç) | [16] |
| Carousel | APPROVAL_REQUIRED | Aynı | En çok 20 görsel/video; tek gönderi sayılır; görseller ilk görselin oranına kırpılır | [16] |
| Video / Reels | APPROVAL_REQUIRED | Aynı | `media_type=REELS`; "trial reels" desteği; büyük videolar için devam ettirilebilir yükleme yalnız FB Login | [16] |
| Story | APPROVAL_REQUIRED | Aynı | `media_type=STORIES`; story'de bahsetme (mention) yok | [16][19] |
| Bağlantı gönderisi | UNSUPPORTED | — | Belgelerde bağlantı eki türü yok | [16] |
| Zamanlanmış yayın (yerel) | UNSUPPORTED | — | Belgelerde yerel zamanlama yok; uygulamanın kendisi zamanlıyorsa yayın limitini kendisinin uygulaması öneriliyor | [16] |
| İlk yorum | APPROVAL_REQUIRED | `instagram_business_manage_comments` / `instagram_manage_comments` | Yayından sonra `POST /{media-id}/comments`; canlı yayın medyasında yok | [18] |
| Yorum okuma | APPROVAL_REQUIRED | Aynı | Webhook önerilir (rate limit) | [17] |
| Yoruma yanıt | APPROVAL_REQUIRED | Aynı | `POST /{comment-id}/replies` | [17] |
| Gizleme / silme / yorumları kapatma | APPROVAL_REQUIRED | Aynı | Ortak (collab) medyada ortaklar yalnız okuyabilir | [17][18] |
| Bahsetmeler | APPROVAL_REQUIRED | IG Login: `instagram_business_manage_comments`; FB Login: `instagram_basic`, `instagram_manage_comments`, `pages_read_engagement` | `GET /{ig-id}/tags`, `POST /{ig-id}/mentions`; story bahsetmeleri ve gizli hesaplar desteklenmiyor | [19][20] |
| DM okuma/gönderme | APPROVAL_REQUIRED | IG Login: `instagram_business_manage_messages`; FB Login: `instagram_manage_messages` (Messenger Platform) | Kullanıcı önce yazmalı; 24 saat pencere (reklam sonrası 7 güne kadar); Human Agent etiketi ile 7 gün; grup mesajı yok | [15][21] |
| Hesap analitiği | APPROVAL_REQUIRED | IG Login: `instagram_business_manage_insights`; FB Login: `instagram_manage_insights` | `reach`, `views`, `accounts_engaged`, `follower_demographics` vb.; 100 takipçi altında bazı metrikler gelmiyor; demografi yalnız `this_week`/`this_month` | [22][23] |
| Gönderi analitiği | APPROVAL_REQUIRED | Aynı | `/{media-id}/insights` | [22] |
| Kaldırılan metrikler | — | — | `impressions` v22+ ve 21 Nisan 2025'ten itibaren tüm sürümlerde kaldırıldı (2 Temmuz 2024 sonrası medya); `plays`, `clips_replays_count`, `ig_reels_aggregated_all_plays_count` de kaldırıldı; yerine `views` | [23][24] |
| Webhook | APPROVAL_REQUIRED | Alan başına izin | IG Login: `comments`, `live_comments`, `messages`, `message_reactions` vb. (bahsetme `comments` içinde). FB Login: `comments`, `live_comments`, `mentions`, `story_insights` (mesaj alanları Messenger Platform üzerinden) | [25] |
| Token ömrü | SUPPORTED | — | Kod 1 saat; kısa ömürlü token 1 saat; uzun ömürlü 60 gün, süresi dolmadan yenilenebilir | [15] |
| Yayın limiti | — | — | 24 saatte 100 API yayını (carousel = 1). Aynı sayfanın carousel bölümünde 50 yazıyor; belge çelişkili. Kullanım: `/{ig-id}/content_publishing_limit` | [16] |

**Not:** Yayın konteynerleri 24 saat içinde yayınlanmazsa süresi doluyor; durum sorgusu dakikada bir, en çok 5 dakika önerilir [16]. Sayfa Yayın Yetkilendirmesi (PPA) bekleyen hesaplar yayın yapamaz [16].

---

## 3. Threads (Threads API)

| Özellik | Platform durumu | Gerekli izin/onay | Not | Kaynak |
|---|---|---|---|---|
| OAuth / hesap bağlama | APPROVAL_REQUIRED | `threads_basic` (tüm uçlar) + gereken diğer izinler; rolü olmayan kullanıcılar için her izin App Review'dan geçmeli ve uygulama yayımlanmış olmalı | Tester'lar her zaman izin verebilir; ayrı Threads app ID/secret | [27] |
| Hesap keşfi | SUPPORTED | `threads_basic` | Oturum açan tek profil; profil bilgisi uç noktası var | [27][34] |
| Metin | APPROVAL_REQUIRED | `threads_content_publish` | 500 karakter; konteyner → yayın; ~30 sn bekleme önerisi | [26][28] |
| Tek görsel / video | APPROVAL_REQUIRED | Aynı | Görsel JPEG/PNG ≤ 8 MB; video MOV/MP4 ≤ 1 GB, ≤ 5 dk | [26][28] |
| Carousel | APPROVAL_REQUIRED | Aynı | 2–20 öğe; tek gönderi sayılır | [26][28] |
| Reels / kısa video | APPROVAL_REQUIRED | Aynı | Ayrı Reels türü yok; video gönderisi | [28] |
| Story | UNSUPPORTED | — | Belgelerde yok; 24 saatte kaybolan "ghost post" (yalnız metin) var | [34] |
| Bağlantı gönderisi | APPROVAL_REQUIRED | Aynı | `link_attachment`; en çok 5 benzersiz bağlantı (22 Ara 2025'ten beri aşan konteyner reddediliyor) | [28] |
| Anket / alıntı / konu etiketi / GIF | APPROVAL_REQUIRED | Aynı | Anket ve alıntı ayrı sayfalarda; `topic_tag`; GIF yalnız GIPHY | [28][34] |
| Zamanlanmış yayın (yerel) | UNSUPPORTED | — | Yerel zamanlama belgelenmemiş; zamanlayan uygulama limiti kendisi uygulamalı | [26][28] |
| İlk yorum (kendi gönderisine yanıt) | APPROVAL_REQUIRED | `threads_manage_replies` | Yanıtlar için 24 saatte 1.000 limit | [27][30] |
| Yanıtları okuma | APPROVAL_REQUIRED | `threads_read_replies` | | [27][30] |
| Yanıtlama | APPROVAL_REQUIRED | `threads_manage_replies` | | [30] |
| Gizleme / onay / silme | APPROVAL_REQUIRED | `threads_manage_replies`; silme için `threads_delete` | Yalnız üst düzey yanıt gizlenir (altındakiler de gizlenir); `reply_control`; yanıt onayı; silme 24 saatte 100 | [26][29] |
| Bahsetmeler | APPROVAL_REQUIRED | `threads_manage_mentions` (Advanced Access) | Onay yoksa yalnız tester bahsetmeleri döner; gizli profiller dönmez | [31] |
| DM | UNSUPPORTED | — | Threads API belgelerinde DM yok | [34] |
| Analitik (kullanıcı/gönderi) | APPROVAL_REQUIRED | `threads_manage_insights` | Gönderi: views, likes, replies, reposts, quotes, shares; kullanıcı: views, clicks, followers_count, follower_demographics (≥100 takipçi); veri 13 Nis 2024'ten önce yok | [32] |
| Webhook | APPROVAL_REQUIRED | replies, delete, mentions, publish alanları | Tech provider'lar için Advanced Access şart, yoksa bildirim gelmez; işletme doğrulanmış olmalı | [33] |
| Token ömrü | SUPPORTED | — | Kısa ömürlü 1 saat; uzun ömürlü 60 gün, `GET /refresh_access_token` ile yenilenir; herkese açık profillerde izinler 90 gün sürer, yenilemeyle uzar | [27] |
| Yayın limiti | — | — | Profil başına 24 saatte 250 gönderi, 1.000 yanıt, 100 silme; `threads_publishing_limit` ile izlenir | [26] |

---

## 4. WhatsApp Business Platform (Cloud API)

WhatsApp bir **mesajlaşma** platformudur; sosyal ağ gibi "gönderi" yayınlama kavramı yoktur [35].

| Özellik | Platform durumu | Gerekli izin/onay | Not | Kaynak |
|---|---|---|---|---|
| Müşteri hesabı bağlama (üçüncü taraf) | APPROVAL_REQUIRED | Tech Provider: İşletme Doğrulaması, App Review (2 video), `whatsapp_business_messaging` ve `whatsapp_business_management` Advanced Access; Embedded Signup | Müşteriler WhatsApp Business Platform hesabına kredi kartı eklemeli | [38][13] |
| Hesap keşfi | UNKNOWN | `whatsapp_business_management` | Müşterinin hesaplarına erişim bu izinle; listeleme uç noktası bu çalışmada okunmadı | [38] |
| Kamuya açık yayın (feed/Status/Kanal) | UNSUPPORTED | — | Cloud API özet sayfası yalnız özel mesajlaşma, grup, arama ve ajanlardan söz ediyor | [35] |
| Mesaj gönderme (metin/medya/etkileşimli) | APPROVAL_REQUIRED | `whatsapp_business_messaging` | Müşteri hizmeti penceresi (24 saat, her kullanıcı mesajında yenilenir) içinde serbest mesaj; dışında yalnız onaylı şablon | [35][36] |
| Mesaj alma | APPROVAL_REQUIRED | Webhook | Gelen mesaj ve teslim durumu webhook ile gelir | [35] |
| Hız/limit | — | — | Varsayılan 80 mesaj/sn; pencere dışı benzersiz alıcı limiti işletme portföyü düzeyinde: 250 → 2.000 → 10.000 → 100.000 → sınırsız | [35][37] |
| Yorum / bahsetme | UNSUPPORTED | — | Kavram yok | [35] |
| Analitik | UNKNOWN | — | Bu çalışmada okunmadı | — |
| Token ömrü | UNKNOWN | — | Cloud API OAuth erişim tokeni kullanıyor; tür ve ömürler ayrı rehberde, okunmadı | [35] |
| Maliyet | APPROVAL_REQUIRED (ücretli) | Billing Hub'da ödeme yöntemi | Aşağıya bakın | [36] |

**Fiyat modeli (rakam uydurmadan):**
- 1 Temmuz 2025'ten beri **mesaj başı** ücret; konuşma başı model kaldırıldı. Ücret, mesaj **teslim edildiğinde** alınır; kullanıcıdan gelen mesajlar ücretsiz [36].
- Ücret, kategoriye (Pazarlama, Yardımcı/Utility, Kimlik doğrulama, Servis) ve alıcının ülke koduna göre değişir; güncel tarifeler CSV/PDF olarak yayımlanıyor [36].
- **1 Ekim 2026'dan beri:** Servis mesajları ve pencere içi Utility mesajları yeniden ücretli; her işletme telefon numarasına ayda 1.000 ücretsiz servis mesajı (devretmez). Ödeme yöntemi yoksa ücretsiz kota bitince servis mesajları durur [36].
- Click-to-WhatsApp reklamından gelen kullanıcıya pencere içinde yanıt verilirse 7 güne kadar ücretsiz "free entry point" penceresi açılır [36].
- Meta Business Agent (Meta'nın yapay zekâsı) yanıtları token başı ücretlidir (belgede milyon token başına 2 USD) [36].
- 1 Ocak 2027'de yeni tarife değişiklikleri duyurulmuş; fiyatlar yalnız çeyrek başlarında değişir [36].

---

## 5. TikTok (Login Kit, Content Posting API, Display API)

| Özellik | Platform durumu | Gerekli izin/onay | Not | Kaynak |
|---|---|---|---|---|
| OAuth / hesap bağlama | APPROVAL_REQUIRED | Login Kit + App Review (web sitesi, gizlilik politikası/ToS, uçtan uca demo video, her kapsamın gösterimi) | "Kişisel/özel kullanım" uygulamaları onaylanmaz; ilk başvuruda sandbox ile gösterim | [47] |
| Kapsamlar | — | `user.info.basic`, `user.info.profile`, `user.info.stats`, `video.list`, `video.publish`, `video.upload`, `video.manage` vb. | Kapsam sayfası hangi kapsamın incelemeye tabi olduğunu söylemiyor | [43] |
| Hesap keşfi | SUPPORTED (App Review sonrası) | `user.info.basic` | Tek kullanıcı (oturum açan) | [43][48] |
| Video – Direct Post | APPROVAL_REQUIRED | `video.publish` + Content Posting **audit** | Audit yoksa tüm içerik SELF_ONLY (özel), 24 saatte en çok 5 kullanıcı, hesap gönderim anında özel olmalı | [39][40][41] |
| Video – Taslak (Upload) | APPROVAL_REQUIRED | `video.upload` | Taslak olarak gönderilir, kullanıcı TikTok içinde tamamlar | [43] |
| Fotoğraf (çoklu görsel) | APPROVAL_REQUIRED | `video.publish` / `video.upload` | `/v2/post/publish/content/init/`, URL'den çekme; görsel WebP/JPEG ≤ 20 MB, ≤ 1080p; gönderi başına azami görsel sayısı belgede yok | [39][42] |
| Metin gönderisi | UNSUPPORTED | — | Belgelerde yok | [39] |
| Bağlantı gönderisi | UNSUPPORTED | — | Paylaşılan içeriğe bağlantı/marka/filigran eklemek yasak | [41] |
| Story | UNKNOWN | — | Belgelerde bulunamadı | — |
| Zamanlanmış yayın (yerel) | UNKNOWN | — | Belgelerde bulunamadı | — |
| İlk yorum | UNSUPPORTED | — | developers.tiktok.com'da yorum yazma kapsamı yok | [43] |
| Yorum okuma/yanıt/gizleme | UNSUPPORTED | — | Kapsam listesinde yorum kapsamı yok (TikTok API for Business ayrı portal, incelenmedi) | [43][48] |
| DM | UNSUPPORTED | — | Yalnız veri taşınabilirliği (portability) kapsamı var, DM gönderme yok | [43] |
| Analitik | APPROVAL_REQUIRED | `user.info.stats` (takipçi, beğeni, video sayısı); `video.list` (video başına view/like/comment/share sayısı) | Display API | [43][48][49] |
| Webhook | APPROVAL_REQUIRED | Uygulama webhook'u | `authorization.removed`, `video.upload.failed`, `video.publish.completed`, `portability.download.ready`; Direct Post durumu için Get Post Status yoklaması | [46][40] |
| Token ömrü | SUPPORTED | — | Erişim tokeni 2 saat; yenileme tokeni 180 gün; her yenilemede yeni refresh token saklanmalı | [44] |

**Zorunlu UX kuralları (audit için):** Gizlilik seviyesi kullanıcı tarafından elle seçilmeli (varsayılan yok); Yorum/Duet/Stitch varsayılan kapalı; yaratıcı takma adı gösterilmeli; Müzik Kullanım Onayı beyanı; ticari içerik açıklama anahtarı (varsayılan kapalı, "Branded content" özel olamaz); önizleme ve açık kullanıcı onayı; başka platformlardan içerik kopyalamak yasak [41].

**Limitler:** Yaratıcı hesabı başına 24 saatte tipik ~15 gönderi (tüm istemciler ortak), aşılınca `spam_risk_too_many_posts`; kullanıcı tokeni başına dakikada 6 init isteği; istemci başına audit başvurusundaki tahmine göre 24 saatlik aktif yaratıcı kotası [40][41]. Display API uçları dakikada 600 istek [45].

**Medya:** Video MP4/WebM/MOV, H.264/H.265/VP8/VP9, 23–60 fps, 360–4096 px, ≤ 4 GB, ≤ 10 dk (yaratıcıya göre 3/5/10 dk; `max_video_post_duration_sec` creator_info'dan okunmalı); parça 5–64 MB (son parça ≤ 128 MB); URL'den çekmede alan adı doğrulanmalı [39][41][42].

---

## 6. X (API v2)

| Özellik | Platform durumu | Gerekli izin/onay | Not | Kaynak |
|---|---|---|---|---|
| OAuth / hesap bağlama | APPROVAL_REQUIRED (ücretli) | Onaylı geliştirici hesabı + Project/App; OAuth 2.0 PKCE; ön ödemeli kredi | Yeni uygulamalar yalnız OAuth 2.0; OAuth 1.0a 31 Mart 2027'de emekliye ayrılıyor | [50][51][53] |
| Kapsamlar | — | `tweet.read`, `tweet.write`, `tweet.moderate.write`, `users.read`, `dm.read`, `dm.write`, `media` (`media.write` yerine), `offline.access` vb. | | [53] |
| Hesap keşfi | APPROVAL_REQUIRED (ücretli) | `users.read` | Tek kullanıcı (oturum açan) | [53] |
| Metin | APPROVAL_REQUIRED (ücretli) | `tweet.write` | `POST /2/tweets`; tek cashtag sınırı | [50][51] |
| Görsel / çoklu görsel | APPROVAL_REQUIRED (ücretli) | + `media` | Gönderi başına 20 fotoğraf **veya** 1 GIF **veya** 1 video; görsel ≤ 5 MB (JPG/PNG/GIF/WEBP) | [51][52] |
| Video | APPROVAL_REQUIRED (ücretli) | + `media` | Varsayılan ≤ 512 MB, ≤ 20 dk; Premium/onaylı hesap ≤ 16 GB, ≤ 6 saat; sınır gönderen hesaba göre | [51][52] |
| Reels / Story | UNSUPPORTED | — | Ayrı tür yok | [51] |
| Bağlantı gönderisi | APPROVAL_REQUIRED (ücretli) | `tweet.write` | URL'li gönderi normal gönderiden çok daha pahalı fiyatlandırılıyor | [50] |
| Anket / alıntı | APPROVAL_REQUIRED (ücretli) | `tweet.write` | | [51] |
| Zamanlanmış yayın (yerel) | UNKNOWN | — | Belgelerde bulunamadı | — |
| İlk yorum (kendi gönderisine yanıt) | UNKNOWN | `tweet.write` | Self-serve kısıtı: yanıt ancak asıl yazar yanıtlayan hesabı anmış/alıntılamışsa serbest; kendi gönderisine yanıtın (thread) bu kurala nasıl girdiği belirsiz | [51] |
| Yanıt/bahsetme okuma | APPROVAL_REQUIRED (ücretli) | `tweet.read` | `GET /2/users/:id/mentions` (son 800) | [54][58] |
| Yanıtlama | APPROVAL_REQUIRED (ücretli) | `tweet.write` | Yukarıdaki "summoned" kısıtı geçerli | [51] |
| Yanıt gizleme | APPROVAL_REQUIRED (ücretli) | `tweet.moderate.write` | `PUT /2/tweets/:id/hidden`; yalnız kendi gönderilerine gelen yanıtlar | [53][57] |
| Silme | APPROVAL_REQUIRED (ücretli) | `tweet.write` | Yalnız kendi gönderileri; başkalarının yanıtı silinemez | [51] |
| DM okuma | APPROVAL_REQUIRED (ücretli) | `dm.read` | Son 30 gün | [53][56] |
| DM gönderme | APPROVAL_REQUIRED (ücretli) | `dm.write` | Kullanıcı başına 15/15 dk, 1.440/24 saat; şifreli sohbet (chat) olayları ayrı | [54][55][60] |
| Analitik | APPROVAL_REQUIRED (ücretli) | Gönderi sahibinin kullanıcı bağlamı | `public_metrics` herkese açık; `non_public_metrics`/`organic_metrics` yalnız son 30 gün içindeki gönderiler | [59] |
| Webhook | APPROVAL_REQUIRED (ücretli) | Özel olaylar için OAuth kullanıcı yetkisi | Activity API: `post.mention.create`, `post.reply.create`, `dm.received` vb.; webhook veya akış; teslim edilen olay başına ücret; self-serve abonelik sınırı 1.500 | [50][60] |
| Token ömrü | SUPPORTED | `offline.access` | Erişim tokeni 2 saat; `offline.access` ile refresh token | [53] |
| Hız limitleri | — | — | `POST /2/tweets`: kullanıcı 100/15 dk, uygulama 10.000/24 saat; ücretlendirme rate limit'ten bağımsız | [54] |

**Fiyat modeli:** Abonelik yok; **kullanım başı ödeme (ön ödemeli kredi)**. Okumalar döndürülen kaynak başına, yazmalar istek başına ücretlenir; aynı kaynak 24 saatlik UTC penceresinde bir kez ücretlenir (esnek garanti). Ayda 3 milyon gönderi okuma sınırı; üstü Enterprise. Harcama limiti ve otomatik yükleme ayarlanabilir; negatif bakiye istekleri durdurur. Belgede örnek fiyatlar var (ör. gönderi oluşturma 0,015 USD, URL'li gönderi 0,200 USD, DM oluşturma 0,015 USD) ama sayfa fiyatların değişebileceğini ve güncel fiyatın Developer Console'da olduğunu söylüyor [50]. Belgede Free/Basic/Pro katmanları artık anılmıyor [50].

---

## 7. Birleşik matris (üçüncü taraf kullanıcıya hizmet senaryosu)

Kısaltmalar: **S** = SUPPORTED, **AR** = APPROVAL_REQUIRED, **U** = UNSUPPORTED, **?** = UNKNOWN. Kaynaklar yukarıdaki platform tablolarında.

| Özellik | Facebook Sayfası | Instagram | Threads | WhatsApp | TikTok | X |
|---|---|---|---|---|---|---|
| OAuth / hesap bağlama | AR | AR | AR | AR | AR | AR (ücretli) |
| Hesap keşfi | AR | AR | S | ? | S* | AR (ücretli) |
| Metin | AR | U | AR | AR (mesaj) | U | AR |
| Tek görsel | AR | AR | AR | AR (mesaj) | AR | AR |
| Çoklu görsel / carousel | AR | AR | AR | U | AR | AR |
| Video | AR | AR | AR | AR (mesaj) | AR | AR |
| Reels / kısa video | AR | AR | AR (video) | U | AR | U |
| Story | AR | AR | U | U | ? | U |
| Bağlantı gönderisi | AR | U | AR | U | U | AR |
| Yerel zamanlama | AR | U | U | U | ? | ? |
| İlk yorum | AR | AR | AR | U | U | ? |
| Yorum okuma | AR | AR | AR | U | U | AR |
| Yoruma yanıt | AR | AR | AR | U | U | AR |
| Gizleme / silme | AR | AR | AR | U | U | AR (gizleme) |
| Bahsetmeler | AR | AR | AR | U | U | AR |
| DM okuma | AR | AR | U | AR | U | AR |
| DM gönderme (pencere kuralı) | AR (24 s) | AR (24 s) | U | AR (24 s / şablon) | U | AR |
| Hesap analitiği | AR | AR | AR | ? | AR | AR |
| Gönderi analitiği | AR | AR | AR | U | AR | AR |
| Webhook | AR | AR | AR | AR | AR | AR |
| Token yenileme | S | S | S | ? | S | S |

\* TikTok hesap keşfi kapsamı (`user.info.basic`) App Review'dan geçmiş uygulamada kullanılabilir.

---

## 8. Platform başına başlıca onay/maliyet engelleri

- **Facebook Sayfası & Instagram:** Başka işletmelere hizmet için her izin için App Review + Advanced Access + İşletme Doğrulaması; Tech Provider sınıflandırması ve yıllık Data Use Checkup. Access Verification Ekim 2026'da kaldırıldı. Instagram'da yerel zamanlama ve bağlantı/metin-only gönderi yok; IG 100 gönderi/24 saat (belge 50 de diyor), FB Reels 30/24 saat. Sayfa erişim/gösterim metrikleri Haziran 2026'da kaldırıldı.
- **Threads:** Her izin App Review; webhook için Advanced Access + doğrulanmış işletme; bahsetmeler için `threads_manage_mentions` Advanced Access. 250 gönderi / 1.000 yanıt / 24 saat. Yerel zamanlama ve DM yok.
- **WhatsApp:** Tech Provider olmak için İşletme Doğrulaması + App Review (2 video) + iki iznin Advanced Access'i. Mesaj başı ücret; 1 Ekim 2026'dan beri servis mesajları da (aylık 1.000 ücretsiz sonrası) ücretli. Kamuya açık paylaşım yok.
- **TikTok:** Login Kit/kapsamlar için App Review (gerçek web sitesi, demo video; kişisel kullanım reddedilir). Content Posting audit olmadan yalnız SELF_ONLY ve 24 saatte 5 kullanıcı. Katı UX kuralları (elle gizlilik seçimi vb.). Yaratıcı başına ~15 gönderi/gün. Yorum ve DM API'si yok.
- **X:** Her çağrı ücretli (kullanım başı kredi); URL'li gönderi belirgin biçimde pahalı; webhook olayları da ücretli. Self-serve'de başkalarına yanıt yalnız "çağrıldıysa" serbest. OAuth 1.0a 31 Mart 2027'de kapanıyor.

---

## 9. Doğrulanamayanlar

1. **Instagram yayın limiti:** Aynı belge hem 100 hem 50 gönderi/24 saat diyor [16]. Gerçek limit `content_publishing_limit` ile canlıda okunmalı.
2. **Instagram video/reels teknik özellikleri** (codec, süre, boyut): İçerik yayınlama sayfasında yok; ayrı referans sayfası okunmadı.
3. **Facebook Sayfası yorum gizleme/silme izin adları:** Comment referansı izin adı vermiyor [7].
4. **Facebook Sayfası webhook alan listesi** (`feed` vb.) ve Messenger `pages_messaging` izni: okunan sayfalarda adı geçmiyor.
5. **Graph API güncel sürümü:** Referans sayfaları v26.0 başlığı taşıyor, IG örnekleri v27.0 kullanıyor; projedeki v25.0 ayarı ayrıca kontrol edilmeli (v19 ve v20 2026'da kaldırıldı [9]).
6. **Tech Provider sayfası** [14] yalnız arama sonucunda görüldü, açılıp okunmadı; Ekim 2026 blog yazısı [13] esas alındı.
7. **WhatsApp:** Token türleri/ömrü, WABA listeleme uç noktası, analitik, medya boyutları, Channels/Status API'si — okunan sayfalarda yok.
8. **TikTok:** Story ve yerel zamanlama; fotoğraf gönderisinde azami görsel sayısı; hangi kapsamların ayrıca incelemeye tabi olduğu; Direct Post durumu için webhook (yönergeler "durum webhook'u" diyor, olay listesinde yalnız Video Kit olayları var [41][46]). TikTok API for Business (yorum yönetimi) ayrı portalda, bu çalışmanın kapsamı dışında.
9. **X:** Yerel zamanlama; kendi gönderisine yanıt (thread/ilk yorum) "summoned" kuralına takılıyor mu [51]; DM'lerde şifreli sohbet sınırları.
10. **Threads:** Belge dizini [34] yerel zamanlama sayfası içermiyor; bu "yok" olarak yorumlandı ama açık bir "desteklenmiyor" ifadesi okunmadı.

---

## Kaynaklar

1. https://developers.facebook.com/docs/pages-api/overview
2. https://developers.facebook.com/docs/pages-api/posts
3. https://developers.facebook.com/docs/graph-api/reference/page/photos/
4. https://developers.facebook.com/docs/video-api/guides/reels-publishing
5. https://developers.facebook.com/docs/page-stories-api
6. https://developers.facebook.com/docs/pages-api/comments-mentions
7. https://developers.facebook.com/docs/graph-api/reference/comment
8. https://developers.facebook.com/docs/platforminsights/page
9. https://developers.facebook.com/blog/post/2026/02/18/introducing-graph-api-v25-and-marketing-api-v25/
10. https://developers.facebook.com/docs/messenger-platform/policy/policy-overview
11. https://developers.facebook.com/docs/facebook-login/guides/access-tokens/get-long-lived
12. https://developers.facebook.com/docs/graph-api/overview/access-levels
13. https://developers.facebook.com/blog/post/2026/10/09/retiring-access-verification-for-tech-provider-apps/
14. https://developers.facebook.com/docs/development/release/tech-providers/ (yalnız arama sonucu)
15. https://developers.facebook.com/docs/instagram-platform/overview
16. https://developers.facebook.com/docs/instagram-platform/content-publishing
17. https://developers.facebook.com/docs/instagram-platform/comment-moderation
18. https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-media/comments
19. https://developers.facebook.com/documentation/instagram-platform/instagram-api-with-instagram-login/mentions.md
20. https://developers.facebook.com/docs/instagram-platform/instagram-graph-api/reference/ig-user/mentioned_media
21. https://developers.facebook.com/docs/instagram-platform/instagram-api-with-instagram-login/messaging-api
22. https://developers.facebook.com/docs/instagram-platform/insights
23. https://developers.facebook.com/documentation/instagram-platform/api-reference/instagram-user/insights.md
24. https://developers.facebook.com/documentation/instagram-platform/changelog/ (arama özeti üzerinden)
25. https://developers.facebook.com/documentation/instagram-platform/webhooks/fields.md
26. https://developers.facebook.com/docs/threads/overview
27. https://developers.facebook.com/docs/threads/get-started
28. https://developers.facebook.com/docs/threads/posts
29. https://developers.facebook.com/docs/threads/reply-management
30. https://developers.facebook.com/docs/threads/retrieve-and-manage-replies
31. https://developers.facebook.com/documentation/threads/threads-mentions.md
32. https://developers.facebook.com/docs/threads/insights
33. https://developers.facebook.com/docs/threads/webhooks
34. https://developers.facebook.com/documentation/threads/llms.txt
35. https://developers.facebook.com/docs/whatsapp/cloud-api/overview
36. https://developers.facebook.com/docs/whatsapp/pricing
37. https://developers.facebook.com/docs/whatsapp/messaging-limits
38. https://developers.facebook.com/docs/whatsapp/solution-providers/get-started-for-tech-providers
39. https://developers.tiktok.com/doc/content-posting-api-get-started
40. https://developers.tiktok.com/doc/content-posting-api-reference-direct-post
41. https://developers.tiktok.com/doc/content-sharing-guidelines
42. https://developers.tiktok.com/doc/content-posting-api-media-transfer-guide
43. https://developers.tiktok.com/doc/tiktok-api-scopes
44. https://developers.tiktok.com/doc/oauth-user-access-token-management
45. https://developers.tiktok.com/doc/tiktok-api-v2-rate-limit
46. https://developers.tiktok.com/doc/webhooks-events
47. https://developers.tiktok.com/doc/app-review-guidelines
48. https://developers.tiktok.com/doc/display-api-overview
49. https://developers.tiktok.com/doc/tiktok-api-v2-video-object
50. https://docs.x.com/x-api/getting-started/pricing
51. https://docs.x.com/x-api/posts/manage-tweets/introduction
52. https://docs.x.com/x-api/media/introduction
53. https://docs.x.com/resources/fundamentals/authentication/oauth-2-0/authorization-code
54. https://docs.x.com/x-api/fundamentals/rate-limits
55. https://docs.x.com/x-api/direct-messages/manage/introduction
56. https://docs.x.com/x-api/direct-messages/lookup/introduction
57. https://docs.x.com/x-api/posts/hide-replies/introduction
58. https://docs.x.com/x-api/posts/timelines/introduction
59. https://docs.x.com/x-api/fundamentals/metrics
60. https://docs.x.com/x-api/activity/introduction
