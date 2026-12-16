# Medya Stüdyosu — özellik envanteri (Görev A)

Denetlenen sürüm: `3899b68` (denetim başında canlı ile aynı), 16 Aralık 2026. Sonradan çıkan `9ee4098` ana denetim belgesinde açıklandı. Uygulama kodu değiştirilmedi.

## Durumlar nasıl verildi

| Kısaltma | Kanıt |
|---|---|
| **CANLI** | Canlı panelde süper admin oturumuyla salt okunur görüldü |
| **KAYIT** | Canlıda tamamlanmış iş ya da "Video hazır" kaydı görüldü; üretimi ben başlatmadım |
| **YEREL** | Aynı sürüm, yapay veriyle yalıtılmış ortamda çalıştırıldı |
| **KOD** | Yalnız kod okundu |

FULLY WORKING yalnız KAYIT veya YEREL kanıtla verildi. Düğmenin ya da API'nin varlığı yeterli sayılmadı.

## Envanter

| Özellik | Route | Frontend | Backend | Veri modeli | Durum | Bağımlılık | Maliyet |
|---|---|---|---|---|---|---|---|
| Medya Merkezi (ana sayfa) | `/admin/video` | `video/KurguHome.tsx` | 3 GET (projects, story-projects, folders) | yok | PARTIALLY WORKING: açılıyor (CANLI); içerik seçilmeden boş taslak yazıyor (YEREL) | Firestore | yok |
| Hızlı Reels | `/admin/media-studio/reels`, `/admin/video?sekme=reels`, `/admin/social/reels` | `social/ReelsStudio.tsx` | `social/reels/*`, `reelService.ts` | `reelVideos/{newsId}` | FULLY WORKING: biten üretim ve paylaşım işleri (KAYIT) | ffmpeg, TTS, Firebase Storage | TTS kotası; sunucu CPU |
| Haberlerden video | `/admin/video?start=news` | `VideoCenter`, `VideoEditor` | `social/story-projects` | `storyProjects` | NOT VERIFIED: ekran açılıyor (CANLI); canlıda kayıtlı proje yok | LLM, TTS, görsel AI | LLM; görsel en çok $0,07/adet |
| Metinden video | `/admin/video?start=text` | aynı | aynı | aynı | NOT VERIFIED: ekran açılıyor (CANLI) | aynı | aynı |
| Günün bülteni | `/admin/video?start=digest` | `ReelsStudio` (digest) | `social/reels/digest` | `reelDigests` | NOT VERIFIED: ekran açılıyor (CANLI) | TTS, ffmpeg | TTS kotası |
| Skor videosu | `/admin/video?start=skor` | `ScoreStudio.tsx` | `social/reels/skor` | `reelDigests` (`kind:skor`) | NOT VERIFIED: ekran açılıyor; o gün maç yoktu (CANLI) | maç verisi | isteğe bağlı TTS |
| Video editörü (Kurgu) | `/admin/video?e=` | `KurguEditor.tsx` | `admin/video/projects/*` | `editProjects` | PARTIALLY WORKING: fotoğrafla yükleme, böl, çoğalt, sil, geri al, dışa aktarma çalıştı (YEREL). Veri kaybı var; video klip üretimi denenmedi | ffmpeg | sunucu CPU |
| Medya projeleri / Kes ve böl | `/admin/video?start=cut` | `VideoCutEditor`, `MediaProjectStudio` | `social/media-projects` | `mediaProjects` | NOT VERIFIED: 2 proje listeleniyor (CANLI). Kurgu ile DUPLICATE iş | ffmpeg | sunucu CPU |
| Kart / Post | `/admin/kart-studyosu` | `NewsCardPanel` | `news/[id]/cards` | proje yok; JPEG | NOT VERIFIED: ekran ve haber listesi açılıyor (CANLI) | canvas | yok |
| Post Kartı | `/admin/social/gorsel` | ayrı sayfa | aynı | aynı | DUPLICATE: aynı API; 10 görsel üretir, paylaşım yalnız ilkini gönderir (KOD) | canvas | yok |
| Video Kütüphanesi | `/admin/videos` | `VideoLibraryAdminClient` | `admin/videos/library` | Neon `video_library_*` + R2 | NOT VERIFIED: yeni sürüm canlıda açık (CANLI); içe aktarma denenmedi | R2, dış zamanlayıcı | R2 depolama |
| Linkten İçe Aktar | `/admin/media-studio` | `MediaStudioShell` | `admin/media-studio` | `mediaStudio*` + Firebase | NOT VERIFIED: açılıyor, 0 B / 5 GB (CANLI) | dış siteler | depolama |
| Seslendirme Stüdyosu | `/admin/media-studio/reels/ayarlar` | ayar sayfası | `reels/settings`, TTS kota | `mediaStudioSettings` | PARTIALLY WORKING: kota ve 142 kategori ayarı görünüyor (CANLI); kaydetme denenmedi | Google, Gemini TTS | ücretsiz kota; Gemini aylık tavan |
| Ses klonlama | aynı sayfada, AI Stüdyo'da da | `VoiceClonePanel` | `ai-studio/voices` | `aiVoices` | NOT VERIFIED | GPU | GPU süresi |
| AI Stüdyo (12 tür) | `/admin/ai-studyo` | `AiStudio.tsx` | `admin/ai-studio`, worker | `aiStudioJobs` | NOT VERIFIED: ekran açılıyor, GPU kapalı (CANLI). Üretim denenmedi | RunPod | $2,19/saat GPU |
| Spikerli haber, Çizgi skeç | AI Stüdyo sekmeleri | `PresentationForms` | worker `compose.py` | aynı | NOT VERIFIED, **bozuk olma riski**: `compose.py` sunucuya gönderilen dosya listesinde yok (KOD) | RunPod | GPU |
| GPU yönetimi | AI Stüdyo üst paneli | `AiStudio.tsx:337-384` | `gpu-start/stop/keep-warm` | `aiStudio` durum belgesi | NOT VERIFIED: kapalı durumu doğru görünüyor (CANLI) | RunPod | GPU |
| Karakter / avatar | `/admin/karakter-studyosu` | `CharacterStudio` | `admin/characters` | `videoCharacters` | PARTIALLY WORKING: 55 hazır, 3 kayıtlı karakter listeleniyor (CANLI); çizim denenmedi | Gemini görsel | $0,039–0,07/çizim, $15/ay tavan |
| Liste videoları | `/admin/liste-studyosu` | `ListStudio` | `admin/list-studio` | `listProjects` | NOT VERIFIED: 2 taslak, hazır video yok (CANLI) | Gemini/Google TTS | TTS |
| Teknoloji Stüdyosu | `/admin/teknoloji-studyosu` | aynı bileşen | aynı | aynı | NOT VERIFIED: proje yok (CANLI) | aynı | TTS |
| Etkinlik Stüdyosu | `/admin/etkinlik-studyosu` | aynı bileşen | aynı + `events` | aynı | PARTIALLY WORKING: 5 projenin 2'sinde video hazır (KAYIT). Videoda filigran kapatılmış, ekrandaki ayar etkisiz (KOD) | Etkinlik Masası | TTS |
| Reklam Stüdyosu | `/admin/reklam-studyosu` | `AdStudio` | `admin/ad-studio` | `adProjects` | PARTIALLY WORKING: 4 video hazır (KAYIT). Kayıt hatasında yazılan kaybolup "Kaydedildi" görünüyor (YEREL) | Gemini TTS | ücretli ses, aylık tavan |
| Şablonlar | `/admin/video?sekme=sablonlar` | `TemplateGallerySection` | yerel kayıt | `reelTemplate*` | PARTIALLY WORKING: 380 video şablonu görünüyor (CANLI); Yazı ve Efekt yalnız bakılabiliyor (KOD) | yok | yok |
| Görev Merkezi | `/admin/gorev-merkezi` | `GorevMerkezi` | `admin/gorev-merkezi` | `reelJobs`, `aiStudioJobs` | PARTIALLY WORKING: 40 biten iş görünüyor (CANLI). En az 5 kuyruktan 2'sini kapsıyor (KOD) | Firestore | yok |
| Eski stüdyo | `/admin/video?eski=1` | `VideoCenter` | aynı | aynı | DEPRECATED, hâlâ erişilebilir (CANLI) | yok | yok |
| AI Video Asistanı | `/admin/ai/video` | ayrı sayfa | metin | yok | PARTIALLY WORKING: açılıyor (YEREL); yalnız metin yazar, video üretmez (KOD) | LLM | LLM |
| Yayın planı | `/admin/planlananlar` | `ScheduledShares` | `scheduled-shares` | `smmQueue` | PARTIALLY WORKING: açılıyor (CANLI); yalnız haber paylaşımı ve kart planlanır (KOD) | sosyal hesaplar | yok |
| Sosyal yayın | stüdyoların paylaş panelleri | her stüdyoda ayrı | `publishToTarget`, yayın defteri | `socialPublishRecords` | PARTIALLY WORKING: haber Reels paylaşımları bitmiş (KAYIT). Reklam ve AI Stüdyo'da paylaşım yok (KOD) | Meta, YouTube, TikTok | yok |
| Sosyal analitik | `/admin/social/analytics` | yer tutucu | yok | yok | UI ONLY (KOD) | yok | yok |
| Marka Merkezi | yok | yok | parçalı modeller | `WorkspaceBrand` vb. | NOT IMPLEMENTED | yok | yok |
| Çöp kutusu, sürüm geçmişi | yok | yok | yok | yok | NOT IMPLEMENTED | yok | yok |

**MOCK:** Linkten İçe Aktar'ın istemci deposu örnek veriyle başlar, sayfa açılmadan temizlenir (`src/media-studio/session.ts:369`). Canlıda örnek veri görünmedi.

**Kullanılmayan bileşenler (KOD):** `social/ReelsStudioPanel.tsx`, `social/StoryVideoStudio.tsx`. Silme önerisi PHASE 09'da.

## Marka ve filigran kuralları

| Çıktı | Bugünkü kural |
|---|---|
| Reels, bülten | NaHaber imzası; imza NaHaber / yok / özel yazı. Gezen filigran kodda kapalı (`renderDynamic.ts:836`) |
| Skor | Her zaman NaHaber |
| Haberden / metinden video | NaHaber kapanışı ve silik filigran |
| Kurgu | 2,6 sn nahaber.com kapanışı; yalnız haberin kendi videosunda kapatılabilir |
| Kart | NaHaber / yok / özel yazı |
| Liste, Teknoloji, Etkinlik | NaHaber logosu ve kapanışı yok; yayıncının kendi kartı |
| Reklam | Yalnız firmanın logosu ve kartı |

Bu farklar bilinçlidir. Marka Merkezi bunları tek kurala indirmemeli, her içerik türünün kuralı olarak saklamalıdır.

## Şablon sayıları

380 video şablonu, 18 kart görünümü, 37 hazır ayar, 16 hikâye tarzı, 9 haber kartı (+17 tema), 22 etkinlik şablonu, 29 liste türü, 6 skor, 6 reklam türü. Kurgu'da 66 yazı, 31 efekt, 62 çıkartma, 10 geçiş, 7 filtre kaydı var (geçiş ve filtrede "yok" seçeneği dahil). 380 şablonun 150'sinde yerel hareketli önizleme dosyası yok.
