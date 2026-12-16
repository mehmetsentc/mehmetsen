# Medya Stüdyosu — tarayıcı ve kullanılabilirlik denetimi (Görev B)

## Yöntem ve sınırlar

- **Canlı:** Chrome'da açık süper admin oturumuyla 22 ekran görünümü, 1710×895 görüntü alanında, salt okunur. Proje, üretim veya paylaşım başlatılmadı.
- **Yerel:** Aynı sürüm (`3899b68`), Firebase emülatörü ve yapay kullanıcıyla. Dış ağ kapalıydı. 26 ekran 1440×900'de; 10 ekran 1920×1080, 1280×800 ve 390×844'te açıldı.
- **NOT VERIFIED:** AI ve GPU üretimi, gerçek paylaşım, video klipli kurgu üretimi, gerçek telefon.
- **PWA:** Kullanıcının gönderdiği uygulama penceresi görüntüsü ile canlı tarayıcı görünümü aynıydı. PWA'ya özgü davranış ayrıca denenmedi.
- Yerelde uzak görseller boş görünür; bu bulgu sayılmadı. Canlıda iki ekranda hesap ve müşteri adları göründüğü için o görüntüler depoya konmadı.

## Kanıtlanan sorunlar

| # | Öncelik | Bulgu | Kanıt |
|---|---|---|---|
| U1 | Kritik | Sekme, son düzenlemeden hemen sonra kapanırsa değişiklik kayboluyor. Uyarı yok | Yerel deneme: ad değişti, 0,2 sn sonra çıkıldı, sunucuda eski ad kaldı |
| U2 | Kritik | Aynı proje iki pencerede açıkken son kaydeden diğerini siliyor. Uyarı yok | Yerel: A, sonra B kaydedildi; A kayboldu, A ekranında uyarı çıkmadı |
| U3 | Kritik | Reklam'da kayıt hatası olunca "Kaydedildi" yazıyor, metin sunucuya hiç gitmiyor | Yerel; [görüntü](evidence/yerel-reklam-kayit-hatasi.jpg). Liste ailesinde aynı kod var (`ListStudio.tsx:387-402`) |
| U4 | Yüksek | "Yeni proje" tıklanınca boş kayıt yazılıyor, medya eklemeden çıkınca kalıyor | Yerel: 0 → 1 kayıt. Canlıda son 4 projenin 3'ü boş ([görüntü](evidence/canli-projeler.jpg)) |
| U5 | Yüksek | Reklam türüne her tıklama yeni ve aynı adlı proje açıyor | Yerel: iki tıklama, iki "Firma tanıtımı — yeni". Canlıda 7 projenin 7'si "— yeni" adlı |
| U6 | Yüksek | Aynı alanda 3–4 gezinme katmanı; Hızlı Reels'e üç giriş | [Ana sayfa](evidence/canli-ana-sayfa.jpg) |
| U7 | Yüksek | "Projeler" yalnız Kurgu ve AI video gösteriyor; Liste, Etkinlik, Reklam ve Kes/böl projeleri yok | Canlı: sayaç 4; diğer stüdyolarda ayrıca 16 proje var |
| U8 | Yüksek | Uygulama kabuğu kayıyor: medya sayfalarında menü 72 px, Görev Merkezi ve Planlananlar'da yaklaşık 248 px. Başlık x=96'dan 272'ye atlıyor | Yerel ölçüm; canlıda da görüldü |
| U9 | Yüksek | "Yeni video", Skor, Bülten ve Kes/böl ekranlarında üst başlık ve sekmeler tamamen kayboluyor | [Metinden video](evidence/canli-metinden-video.jpg), [Skor](evidence/canli-skor.jpg) |
| U10 | Orta | Beş sayfa "Medya Merkezi", diğerleri kendi adını taşıyor; Seslendirme'de iki ana başlık var | Yerel ölçüm |
| U11 | Orta | Renk dili dağınık: ana kart camgöbeği-mor, Kurgu camgöbeği, Liste mor, Karakter mavi. Marka kırmızı-lacivert-beyaz | [Liste](evidence/canli-liste.jpg), [Karakter](evidence/canli-karakter.jpg) |
| U12 | Orta | Açık temada "Proje oluştur" başlığı mavi zeminde siyah; okunurluk düşük | [Ana sayfa](evidence/canli-ana-sayfa.jpg) |
| U13 | Orta | Üreticiye teknik bilgi gösteriliyor: `CLOUDFLARE_ACCOUNT_ID`, "Vercel'e ekleyin", GPU günlüğü, model adları | [Karakter](evidence/canli-karakter.jpg), [AI Stüdyo](evidence/canli-ai-studyo.jpg) |
| U14 | Orta | Sabit "Üretim yok" düğmesi içeriğin üstüne biniyor; iş yokken de duruyor | [AI Stüdyo](evidence/canli-ai-studyo.jpg), [editör](evidence/yerel-editor-1440x900.jpg) |
| U15 | Orta | Şablonlar açılınca sayfada 483 tıklanabilir öge ve 40'a yakın süzgeç var | Yerel sayım; [görüntü](evidence/canli-sablonlar.jpg) |
| U16 | Orta | Video Kütüphanesi, kütüphane yerine "Link ile Ekle" sekmesinde açılıyor; Linkten İçe Aktar ile aynı görünüyor | [Kütüphane](evidence/canli-video-kutuphanesi.jpg), [Link](evidence/canli-linkten-ice-aktar.jpg) |
| U17 | Orta | Kütüphane örnek olarak YouTube adresi gösteriyor, oysa YouTube içe aktarma engelli | Canlı; `resolveSource.ts:6-32` |
| U18 | Orta | AI sağlayıcı hatası ham biçimde gösteriliyor (DeepSeek 402, bakiye yetersiz) | Kullanıcının ekran görüntüsü; `ai-assist/route.ts:833-836` |
| U19 | Düşük | Mobilde başlıklar adres parçasından geliyor: "Ai Studyo", "Video" | [Mobil](evidence/yerel-mobil-6-ekran.jpg) |
| U20 | Düşük | Karakter sayfası ücretli Gemini çizimini "Çizim ücretsizdir" cümlesinin hemen üstünde bildiriyor | [Karakter](evidence/canli-karakter.jpg) |

"16 proje": canlıda görülen 5 etkinlik, 7 reklam, 2 liste, 2 kes/böl projesi.

## İyi çalışanlar

- Denenen 4 genişlikte sayfa düzeyinde yatay taşma yok. İç panellerdeki kesilmeler ölçülmedi.
- Açık, Koyu ve Sistem seçenekleri var; denenen 6 ekran koyu temada okunuyor. Masaüstünde ilk açılış Açık, mobilde Koyu; cihaz temasını izlemek için Sistem seçilmeli.
- Kurgu'da ağ kesilince "Kaydedilemedi" doğru görünüyor.
- Mobilde Kurgu tek sütuna iniyor, araçlar alta geçiyor ([görüntü](evidence/yerel-editor-mobil.jpg)).
- Boş ekranlarda yönlendirme metni var.
- Yerelde sayfalar 2,5 sn'lik sabit bekleme dahil 2,5–2,8 sn'de ölçüldü. Canlı yüklenme süresi NOT VERIFIED.

## İstenen başlıkların sonucu

| Başlık | Sonuç |
|---|---|
| Menü kalabalığı, tekrar eden gezinme | Sorunlu (U6, U15, U16) |
| Farklı kabuklar, başlık kayması | Sorunlu (U8–U10) |
| Taşma | Sayfa düzeyinde sorun yok |
| Boş alan | Planlananlar, Link ve Skor ekranlarının büyük bölümü boş |
| Yüklenme ve boş ekranlar | Var; Reels listesi canlıda 4 sn sonra hâlâ yükleniyordu, 8 sn'de gelmişti |
| Çalışmayan düğme | Etkinlik videosunda filigran bilerek kapatılmış, ekrandaki ayar etkisiz (KOD). Her düğme tek tek denenmedi |
| Proje seçimi, kayıt | Sorunlu (U1–U5, U7) |
| Zaman çizelgesi, önizleme | Bkz. MEDIA_STUDIO_EDITOR_CAPABILITIES.md |

## Diğer ekran görüntüleri

`canli-` canlı panelden, `yerel-` yapay verili yalıtılmış ortamdandır.

- [canli-eski-studyo](evidence/canli-eski-studyo.jpg)
- [canli-gunun-bulteni](evidence/canli-gunun-bulteni.jpg)
- [canli-hizli-reels](evidence/canli-hizli-reels.jpg)
- [canli-kart-post](evidence/canli-kart-post.jpg)
- [canli-seslendirme](evidence/canli-seslendirme.jpg)
- [canli-teknoloji](evidence/canli-teknoloji.jpg)
- [yerel-ana-1280x800](evidence/yerel-ana-1280x800.jpg)
- [yerel-ana-1440x900](evidence/yerel-ana-1440x900.jpg)
- [yerel-ana-1920x1080](evidence/yerel-ana-1920x1080.jpg)
- [yerel-ana-koyu](evidence/yerel-ana-koyu.jpg)
- [yerel-editor-1280x800](evidence/yerel-editor-1280x800.jpg)
- [yerel-editor-1920x1080](evidence/yerel-editor-1920x1080.jpg)
- [yerel-editor-disa-aktar](evidence/yerel-editor-disa-aktar.jpg)
- [yerel-editor-koyu](evidence/yerel-editor-koyu.jpg)
- [yerel-editor-metin](evidence/yerel-editor-metin.jpg)
- [yerel-gorev-merkezi](evidence/yerel-gorev-merkezi.jpg)
