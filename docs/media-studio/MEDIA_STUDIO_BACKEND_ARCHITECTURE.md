# Medya Stüdyosu — arka uç mimarisi (Görev C, F, H, I)

## Genel görünüm

| Katman | Bugün |
|---|---|
| Site | Next.js 15, Hetzner + Coolify. Canlı sürüm `/api/health`'te |
| Proje verisi | Firestore, tür başına ayrı koleksiyon |
| Video kütüphanesi | Neon (`video_library_*`) + Cloudflare R2 |
| Stüdyo çıktıları | Firebase Storage |
| Video üretimi | ffmpeg; site sürecinde ya da Railway işçisinde. Seçim `reel_jobs_owner` ayarında, canlı değeri NOT VERIFIED |
| GPU | RunPod |
| Yayın | Tek yayın defteri: `socialPublishRecords` |

Kod yorumlarında "Vercel" yazan yerler bugün Hetzner'daki site süreci demektir. Site yeniden yayınlanınca bu süreçte çalışan üretimler yarıda kalır; 16 Aralık'ta bu yaşandı. Uzun üretimler ayrı işçide çalışmalıdır.

## Üretim motorları

| Motor | Kullanan |
|---|---|
| Reels (dinamik, kategori, bülten, skor) | Hızlı Reels, bülten, skor |
| Kurgu (`editRender.ts`) | Kurgu, Reklam, Liste, Teknoloji, Etkinlik |
| Hikâye (`storyRender.ts`) | Haberden ve metinden video |
| Medya klibi (`mediaRender.ts`) | Kes/böl |
| Liste birleştirme | Liste, Teknoloji |
| Görsel (canvas) | Haber kartı, etkinlik kartı, kapaklar |

## Tekrar eden sistemler

| Çift | Gerçek durum | Karar |
|---|---|---|
| Hızlı Reels / Haberlerden video | Ayrı motor, veri ve şablon; biri tek tık, diğeri sahne sahne | Arka uçlar ayrı kalsın, girişte farkı yazsın |
| Haberlerden / Metinden video | Aynı arka uç | REUSE: tek ekran, iki kaynak |
| Metinden video / AI video | Farklı sistem. Projelerde hikâye projesi "AI video" görünüyor | REPAIR: ad düzeltilsin |
| Video Kütüphanesi / Linkten İçe Aktar | Ayrı veri ve depo, köprü yok | Tek kütüphane ekranı; yeni kayıtlar kanonik kütüphaneye |
| AI Avatar / Karakter Stüdyosu | Birbirini tamamlar: onaylı karakter avatar olur | REUSE, birbirine bağlansın |
| Seslendirme / AI Ses | Aynı amaç, iki motor (Google-Gemini / GPU) | Tek ses seçici, iki sağlayıcı |
| Medya Projeleri / stüdyo projeleri | Ayrı veri | Ortak katalog, sonra Kurgu'ya taşıma |
| Şablon seçiciler | Üçü aynı kaydı okur; elle paylaşımda ayrı 57'lik liste var | Tek seçici |
| Editörler | Kurgu, hikâye, kes/böl, liste, reklam | Kurgu kanonik; ayrıntı editör belgesinde |
| Üretim motorları | Liste ve Reklam zaten Kurgu motorunda | Ortak kodlama ayarı ve hata sözleşmesi; tek motora zorlanmasın |
| Görev Merkezi / kuyruklar | 2 kuyruk gösteriliyor | EXTEND: salt okunur birleşik görünüm |

## Kuyruklar

| Kuyruk | Takılma koruması | Tekrar |
|---|---|---|
| `reelJobs` | 14 dk; kalp atışı kesilirse 3 dk. Ölen iş kayıtta "çalışıyor" kalıyor | yok |
| `aiStudioJobs` | GPU kapanınca yeniden sıraya | elle; sayaç yok |
| `video_library_jobs` | 90 sn kiralama | 3 |
| `mediaStudioJobs` | yok | 1 otomatik, sonra elle |
| `videoQueue` (eski) | yok | yok |

`video-library-import` görevi `vercel.json`'da yok. Coolify'da olup olmadığı NOT VERIFIED; yoksa kütüphane kuyruğu ilerlemez.

## Kanıtlanan arka uç hataları

| # | Öncelik | Hata | Kaynak |
|---|---|---|---|
| B1 | Kritik | Kurgu kaydı sürüm denetimsiz: aynı anda kayıt öncekini siler (YEREL denendi) | `editStore.ts`, `updateEditProject` |
| B2 | Kritik | Reklam ve Liste'de başarısız kayıt kuyruktan siliniyor (Reklam YEREL denendi) | `AdStudio.tsx:183-198`, `ListStudio.tsx:387-402` |
| B3 | Yüksek | Doğrudan içe aktarma kendi işini değil kuyruğun en eskisini işler ve **onu** "OWNED" işaretler; hak kanıtı istenmez | `importDirectNow.ts:40-71` |
| B4 | Yüksek | Haber dışı içeriğin belirsiz yayını "yeniden yayımla" ile çözülemez; haber aranır, bulunmaz | `uncertainRecords.ts:129` |
| B5 | Yüksek | `POST /api/admin/media/import` verilen her adresi sunucudan indirir; iç ağ denetimi yok (SSRF riski) | `media/import/route.ts:42` |
| B6 | Orta | Liste ailesi son 120 kaydı okuyup türe göre süzer; eski Teknoloji/Etkinlik projeleri listeden düşebilir | `listStore.ts:56-62` |
| B7 | Orta | Görev Merkezi 150 kaydı kullanıcıdan önce süzer; yoğun günde kişinin işleri görünmeyebilir | `gorev-merkezi/route.ts:55-59` |
| B8 | Orta | Etkinlik videosunda filigran Aralık 2026'da bilerek kapatılmış, ama ekrandaki ayar duruyor ve etkisiz | `listModel.ts:924-926` |

B3–B8 koddan görüldü, canlıda denenmedi.

## Boş ve mükerrer taslakların nedeni

- Kurgu, Reklam, Liste: düğmeye basılınca, medya ya da metin gelmeden kayıt yazılır.
- Hikâye: haberden her açılışta yeni proje; mevcut proje aranmaz.
- Oluşturma uçlarında tekrar koruması (idempotency) yok.
- Haber videosu projeleri aranır, ama işlem bütünlüğü (transaction) olmadığı için yarış mümkün.

**Çözüm:** taslak önce tarayıcıda tutulur; ilk medya, metin veya kaynak seçilince yazılır. İstek anahtarı eklenir. Mevcut boş kayıtlar silinmez, "Boş taslaklar" süzgecinde toplanır.

## Proje kataloğu

Projeler kendi koleksiyonlarında kalır. Yanına yalnız listeleme için küçük bir katalog kaydı (`mediaCatalog`) eklenir. Her depo kendi kaydını yazarken kataloğu da yazar; ilk doldurma okuyup yazan, tekrar çalıştırılabilir bir betikle ve **ayrı onayla** yapılır.

Alanlar: tür, kaynak koleksiyon ve kimlik, başlık, kapak, marka, il, kategori, sahip, oluşturma, güncelleme, durum, `deletedAt`.

| Süzgeç | Bugünkü karşılığı |
|---|---|
| Taslak, Hazır, Hata | Üretim durumu; ölü işler önce hataya çevrilmeli |
| Üretimde | `reelJobs` ile birleştirme |
| Yayınlandı | `socialPublishRecords`'tan türetme |
| Tür, sahip, tarih | Var |
| Marka, il, kategori | Çoğu türde yok; eklenmeli |

Bugün bütün merkez yöneticileri her projeyi açıp silebilir. Çöp kutusu yok, silme kalıcı.

## Ortak Medya Kütüphanesi

- Kanonik: Neon `video_library_*` ve **mevcut tek R2 alanı**. İkinci R2 açılmaz.
- Görsel, ses, logo için aynı modele `kind` alanı eklenir (EXTEND, Neon şema değişikliği, ayrı onay).
- Firebase'deki eski dosyalar taşınmaz; katalog adresleriyle gösterir. Yeni yüklemeler sonraki fazda R2'ye yönlenir.
- Her dosyada kaynak, sahip, hak türü, kanıt notu, son kullanma tarihi. Hakkı "bilinmiyor" olan dosya paylaşılamaz. Bugün Kurgu, Reklam ve Liste'de hak bilgisi hiç yok.
- YouTube indirme yasağı korunur. Linkten İçe Aktar'da platform engel listesi yok; eklenmeli.

## Marka Merkezi

Tek marka modeli yok. En yakın temel `WorkspaceBrand`: logo, iki renk, dil, ses, hesaplar, izinli şablonlar, denetim kaydı var. Üretim ve yayın kodu bunu henüz okumuyor.

| Alan | Bugün | Karar |
|---|---|---|
| Logo | 81 ilin 2'sinde sabit (Çanakkale, Antalya); `WorkspaceBrand.logoUrl` kullanılmıyor | EXTEND |
| Filigran, yazı tipi, jingle, giriş/kapanış videosu | Marka başına yok | NEW alanlar |
| Renk, ses | `CityProfile` (kullanılıyor), `WorkspaceBrand` (kullanılmıyor) | MIGRATE |
| Avatar | Genel tek sunucu | EXTEND |
| İzinli şablonlar | Alan var, uygulanmıyor | REPAIR |
| Hesaplar, yetkiler | Hesap sahipliği ve CMS rolleri | REUSE |

**Yol:** önce `resolveCityBranding` tek çözümleyici yapılır, sonra aynı arayüzün arkasına marka kaydı konur. Engeller: `SOCIAL_WORKSPACES_ENABLED` kapalı; kurum markası bugünkü yazma yolunda reddediliyor. 81 ilde marka boşsa merkez markası geçerli olur.

## Sosyal yayın akışı

| Adım | Bugün |
|---|---|
| Haber seçimi → İçerik → Düzenleme → Önizleme | Stüdyo başına var |
| Editoryal onay | Haber merkezi çıktılarında **yok**; müşteri alanında var |
| Hesap seçimi | Var, her stüdyoda ayrı kod |
| Yayınla | `publishToTarget` + defter. X defter dışında. Reklam ve AI Stüdyo'da yok |
| Zamanla | Yalnız haber paylaşımı ve kart |

**Öneri:** yeni yayın motoru yok. `publishToTarget` üstüne tek ortak paylaşım işlevi ve ortak içerik kimliği konur. Onay, `src/lib/social/studio` içindeki içerik özeti yöntemiyle yapılır; yeniden üretim onayı düşürür. Planlanan iş, onaylanan üretimin anahtarını saklar.

**Meta riski:** App Review inceleyici yayını aynı `publishToTarget` ve defteri kullanıyor. Bu kod, Meta sonucu gelmeden canlıda değiştirilmemelidir.

## Yetkiler

Stüdyoların çoğu `system:settings` ister (süper admin, genel yayın yönetmeni). `editor` sekmeyi görür ama API reddeder; `video_editor` stüdyoları göremez. Öneri: `media:create`, `media:approve`, `media:publish`, `ai:gpu-manage` ayrımı.
