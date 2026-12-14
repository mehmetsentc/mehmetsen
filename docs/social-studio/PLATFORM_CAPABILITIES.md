# Platform Yetenek Matrisi

> 14 Ara 2026, Faz 00 genişletilmiş denetimi.
> - **Kod sütunu:** NaHaber deposundaki gerçek durum (`src/lib/social/**`). Ayrıntı ve satır numaraları: [CODE_AUDIT.md](CODE_AUDIT.md).
> - **Platform sütunu:** Resmî API belgelerine göre, **uygulamada rolü olmayan üçüncü taraf kullanıcıya** hizmet senaryosu. Kaynaklar: [research/PLATFORM_API_SUPPORT.md](research/PLATFORM_API_SUPPORT.md).
> - NaHaber'in **kendi** hesaplarında Meta tarafında bugün Standard Access yetiyor, çünkü hesap sahipleri uygulamada tester (62 tester).

## Durum etiketleri

| Etiket | Kod sütununda | Platform sütununda |
|---|---|---|
| IMPLEMENTED | Kodda var ve kullanılıyor | — |
| PARTIAL | Kısıtlı, kapalı ya da yalnız eski yolda | — |
| MISSING | Platform destekliyor, kodda yok | — |
| APPROVAL_REQUIRED | — | API var; App Review / Advanced Access / audit / ücretli kullanım gerekir |
| UNSUPPORTED | Platformda olmadığı için yok | Resmî API yok |
| UNKNOWN | Doğrulanamadı | Resmî belgelerden doğrulanamadı |
| AVAILABLE | — | Ek onay gerekmez (token yenileme, revoke gibi temel işlemler) |

## Facebook Sayfası

| Özellik | Kod | Platform | Not |
|---|---|---|---|
| OAuth / bağlama | IMPLEMENTED (Facebook Login for Business + eski BYO akışı) | APPROVAL_REQUIRED | `…/oauth/facebook/callback` Meta'da kayıtlı ✔ |
| Hesap keşfi | PARTIAL (oturum başına tek sayfa) | APPROVAL_REQUIRED | `pages_show_list` |
| Metin gönderi | MISSING | APPROVAL_REQUIRED | |
| Tek görsel | IMPLEMENTED | APPROVAL_REQUIRED | `pages_manage_posts` (86 çağrı / 30 gün) |
| Carousel / çoklu görsel | MISSING | APPROVAL_REQUIRED | |
| Video | MISSING | APPROVAL_REQUIRED | |
| Reels | IMPLEMENTED | APPROVAL_REQUIRED | 30 reel / 24 sa / sayfa |
| Story | IMPLEMENTED (foto + video) | APPROVAL_REQUIRED | |
| Bağlantı gönderisi | PARTIAL (eski yol) | APPROVAL_REQUIRED | |
| Yerel zamanlama | MISSING (NaHaber kendi kuyruğuyla planlıyor) | APPROVAL_REQUIRED | |
| İlk yorum | MISSING | APPROVAL_REQUIRED | |
| Yorum okuma / yanıt / gizleme | IMPLEMENTED (polling, 7 gün) | APPROVAL_REQUIRED | `pages_manage_engagement` 0 çağrı |
| DM (Messenger) | IMPLEMENTED (webhook) | APPROVAL_REQUIRED | `pages_messaging` 0 çağrı |
| Analitik | PARTIAL (tepki / yorum / paylaşım sayıları) | APPROVAL_REQUIRED | `read_insights` uygulamaya eklenmemiş |
| Webhook | PARTIAL (yalnız `messaging`; `changes` yok sayılıyor) | APPROVAL_REQUIRED | |
| Token yenileme | IMPLEMENTED (uzun ömürlü sayfa tokenı) | AVAILABLE | |
| Platformda revoke | MISSING | AVAILABLE | |

## Instagram

| Özellik | Kod | Platform | Not |
|---|---|---|---|
| OAuth / bağlama | IMPLEMENTED (Instagram Login; FB Login ile IG yalnız eski kayıtlarda) | APPROVAL_REQUIRED | |
| Hesap keşfi | IMPLEMENTED | APPROVAL_REQUIRED | |
| Metin / bağlantı gönderisi | UNSUPPORTED | UNSUPPORTED | |
| Tek görsel | IMPLEMENTED | APPROVAL_REQUIRED | `instagram_business_content_publish` ~77 bin çağrı / 30 gün |
| Carousel | PARTIAL (kodda var, otomasyonda kapalı) | APPROVAL_REQUIRED | |
| Reels / video | PARTIAL (kodda var, otomasyonda kapalı) | APPROVAL_REQUIRED | |
| Story | IMPLEMENTED | APPROVAL_REQUIRED | |
| Yerel zamanlama | UNSUPPORTED | UNSUPPORTED | |
| İlk yorum | MISSING | APPROVAL_REQUIRED | |
| Yorum okuma / yanıt / gizleme | IMPLEMENTED (polling) | APPROVAL_REQUIRED | Canlıda 62 hesapta izin eksik |
| Bahsetmeler | MISSING | APPROVAL_REQUIRED | |
| DM | IMPLEMENTED (webhook) | APPROVAL_REQUIRED | 63 hesapta mesaj izni eksik, 61 hesapta abonelik kapalı |
| Analitik | IMPLEMENTED (`views`, `shares`, `saved`; kaldırılan metrik yok) | APPROVAL_REQUIRED | |
| Webhook | PARTIAL (yalnız DM işleniyor) | APPROVAL_REQUIRED | IG webhook alanları Meta'da abone, callback kayıtlı |
| Yayın limiti takibi | MISSING (`content_publishing_limit` okunmuyor) | UNKNOWN | Belge hem 100 hem 50 / 24 sa diyor |
| Token yenileme | IMPLEMENTED | AVAILABLE | |

## Threads

| Özellik | Kod | Platform | Not |
|---|---|---|---|
| OAuth / bağlama | IMPLEMENTED | APPROVAL_REQUIRED | Redirect kayıtlı; **Uninstall ve Delete callback boş** |
| Metin / görsel / video | IMPLEMENTED | APPROVAL_REQUIRED | `threads_content_publish` 24 çağrı / 30 gün |
| Carousel | MISSING | APPROVAL_REQUIRED | |
| Yanıt okuma / yanıtlama | IMPLEMENTED | APPROVAL_REQUIRED | |
| Bahsetmeler | MISSING | APPROVAL_REQUIRED | `threads_manage_mentions` eklenmemiş |
| Analitik | IMPLEMENTED | APPROVAL_REQUIRED | |
| Webhook | MISSING | APPROVAL_REQUIRED | Advanced Access gerekir |
| DM, yerel zamanlama | UNSUPPORTED | UNSUPPORTED | |

## WhatsApp Business

| Özellik | Kod | Platform | Not |
|---|---|---|---|
| Bağlama (Embedded Signup) | MISSING | APPROVAL_REQUIRED | Meta uygulamasında WhatsApp kullanım durumu yok; Tech Provider gerekir |
| Mesaj alma / gönderme | MISSING | APPROVAL_REQUIRED | Mesaj başı ücret; 24 sa penceresi, şablon kuralları |
| Kamuya açık gönderi | UNSUPPORTED | UNSUPPORTED | |
| Analitik, token ömrü | MISSING | UNKNOWN | |

## TikTok

| Özellik | Kod | Platform | Not |
|---|---|---|---|
| OAuth / bağlama | IMPLEMENTED | APPROVAL_REQUIRED | Canlıda **Sandbox** ("NaHaber Test", 2 hedef kullanıcı). Production uygulaması taslak, hiç incelemeye gönderilmemiş |
| Video (Direct Post) | IMPLEMENTED (editör onayı + gönderi başına gizlilik) | APPROVAL_REQUIRED | Audit olmadan yalnız SELF_ONLY |
| Fotoğraf gönderisi | MISSING | APPROVAL_REQUIRED | |
| Yorum, DM | UNSUPPORTED | UNSUPPORTED | Business API ayrı portal, kapsam dışı |
| Analitik | MISSING | APPROVAL_REQUIRED | |
| Story, yerel zamanlama | UNKNOWN | UNKNOWN | |
| Token yenileme | IMPLEMENTED (rotasyon kilitsiz) | AVAILABLE | |
| Platformda revoke | IMPLEMENTED | AVAILABLE | |

## X

| Özellik | Kod | Platform | Not |
|---|---|---|---|
| Bağlama | PARTIAL (tek global OAuth 1.0a anahtarı, hesap modeli dışında) | APPROVAL_REQUIRED (ücretli) | Konsol: OnyediTivi uygulaması, kullandıkça öde, @OnyediTivi için okuma+yazma tokenı. OAuth 1.0a 31 Mar 2027'de kapanıyor |
| Metin gönderi | PARTIAL (yayın defteri dışında, varsayılan açık) | APPROVAL_REQUIRED (ücretli) | Son 30 günde 0 ücretli gönderi, 1 istek |
| Görsel / video | MISSING | APPROVAL_REQUIRED (ücretli) | |
| Yanıt, bahsetme, DM | MISSING | APPROVAL_REQUIRED (ücretli) | |
| Analitik | MISSING | APPROVAL_REQUIRED (ücretli) | |
| Webhook | MISSING | APPROVAL_REQUIRED (olay başı ücret) | |

## YouTube (hedef listede değil ama bağlı)

Kodda Shorts/video yükleme, istatistik ve yorum IMPLEMENTED. 1 hesap bağlı. Google API kotası izlenmiyor.

## Kod içi yetenek modeli

Biçimler: `post | story | reel | video_story`. `publishPermissionState`: `verified | missing | unverified | legacy`; yalnız platformun bildirdiği izinlerden türetiliyor (`src/lib/social/accounts/capabilities.ts`). Master plandaki `CAN_*` modeli bunun genişletilmiş hali olacak (Faz 03).

Graph API: canlıda `v21.0` (21 Oca 2027'de kapanıyor); yerel dalda `v25.0` (Faz 00.1). Meta referans sayfaları v26/v27 gösteriyor; v25 desteklenmeye devam ediyor. Threads `v1.0`.
