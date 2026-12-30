# Master Talimat denetimi: 72 sayfa, madde madde

29 Aralık 2026. İncelenen sürüm: `cdddb9f` (site ve reel-worker'da canlı).

Yöntem: PDF metninin tamamı okundu, 72 sayfanın görüntüsüne bakıldı, maddeler kodda arandı. Canlıda yalnız okunarak açılan ekranlar: stüdyo başlangıcı, Projeler, Kütüphane, Şablonlar, Üretimler, kurgu editörü; MERCEK Başla, Dosyalar, Kontrol.

- **Yapıldı**: kodda var; ekranı ya da testi görüldü.
- **Kısmen**: bir bölümü var, eksik yanı yazılı.
- **Eksik**: kodda bulunamadı.
- **Denenmedi**: kodda var, gerçek kullanımla sınanmadı.

## 1. Stüdyo ekranları (s. 1–24, 43)

| Sayfa | Madde | Durum | Not |
|---|---|---|---|
| 1–5 | Kapsam, öncelik, tek stüdyo, beş menü | Yapıldı | Başlangıç, Projeler, Kütüphane, Şablonlar, Üretimler ve «Yeni proje» canlıda |
| 6 | Başlangıç ekranı | Kısmen | Ekran canlıda; «İnceleme» sayısı «—» görünüyor, çünkü stüdyo projelerinde inceleme durumu tutulmuyor |
| 7 | Tek proje listesi | Yapıldı | 141 proje, arama, süzgeç ve klasör canlıda |
| 8 | Reels masası | Yapıldı | Canlıda bu tur açılmadı |
| 9 | Şablonlar | Kısmen | Kategori ve ses süzgeci var; marka, sürüm ve kullanım sayısı süzgeci yok |
| 10 | AI üretim masası | Yapıldı | Üretim denenmedi (ücretli) |
| 11–12 | Seslendirme, müzik | Kısmen | Müzikte lisans kapsamı, bitiş tarihi ve dosya özeti kaydı bulunmadı |
| 13–16, 43 | Editör, çizelge, miks, geçiş, koyu tema | Yapıldı | Editör canlıda açık temayla açıldı; ayrıntı 34. sayfada |
| 17 | Tek haberden video | Yapıldı | Haber sonradan değişince stüdyo projesinde uyarı yok (bkz. s. 27) |
| 18 | Kütüphane | Yapıldı | Hak durumu ve ayrıntı sütunu canlıda |
| 19 | Üretim merkezi | Kısmen | İş, süre, adım görünür; plan ve gerçek tutar kaydı yok |
| 20 | Çıktı ve yayın kontrolü | Kısmen | Yayın ayrı onaylanıyor; dosya sağlama özeti (checksum) yok |
| 21 | Kayıtlı Reels | Yapıldı | |
| 22 | Görsel ve post | Kısmen | Üretme ve kalite artırma var; **maske, arka plan kaldırma, varyant karşılaştırma yok** |
| 23 | AI video ve film | Kısmen | Plan ve onay var; model kiralık GPU'da, API Merkezi dışında |
| 24 | AI sunucu, çok dilli anlatım | Yapıldı | Ses için rıza kaydı var; üretim bu tur denenmedi |

## 2. Teknik talimat (s. 25–46)

| Sayfa | Madde | Durum | Not |
|---|---|---|---|
| 25–26 | Sınırlar, salt okunur başlangıç | Yapıldı | Yayın, kullanıcının «Canlıya al» sözüyle yapıldı |
| 27 | AI Yönetimi tek merkez | **Kısmen** | Yalnız seslendirme merkezde. Görsel, video ve metin dışarıda (4. bölüm) |
| 27 | Haber değişince «eskidi» uyarısı | Eksik | MERCEK'te var, stüdyo projelerinde yok |
| 28 | Proje sürümü ve çakışma koruması | Kısmen | Çakışma koruması var; projenin eski sürümlerine dönüş yok |
| 28 | Varlık ve iş kayıtları | Kısmen | Özet, üreten model, tahmini ve gerçek ücret tek kayıtta tutulmuyor |
| 29 | AI akışı: plan, inceleme, onay, üretim | Yapıldı | Ücretli onay ekranı gerçek işle denenmedi |
| 30 | Görsel | Kısmen | Maske, arka plan kaldırma yok |
| 30 | Video | Yapıldı | Metinden ve görselden video, film, uzun video, dönüştürme kodda var |
| 30 | Sunucu, ses, çeviri | Yapıldı | Bu tur denenmedi |
| 31 | Reels, bülten, hazır içerik | Yapıldı | |
| 32 | Ses profili ve yedek ses | **Karar gerekli** | PDF «kendiliğinden yedek yok» diyor; sizin kuralınız «limiti biten sesin yerine limiti olan okusun». Sizin kuralınız korunuyor |
| 32–33 | Kategori sesi ve müziği | Yapıldı | Müzikte hak kaydı eksik (s. 12) |
| 34 | Çizelge | Kısmen | Sürükleme, bölme, kırpma, mıknatıs, geri alma var; **gruplama, katman kilitleme/gizleme, yalnız seçili alanı oynatma yok** |
| 34 | Tuval | Kısmen | Güvenli alan kılavuzu var; ızgara ve hizalama düğmeleri yok |
| 34 | Önizleme | Kısmen | Dalga biçimi yalnız seslendirmede; hafif önizleme kopyası (proxy) yok |
| 34 | Altyazı dosyası | Kısmen | SRT var; VTT ve ASS yok |
| 34 | 2,6 saniyelik kapanış | Yapıldı | |
| 35 | Dosya kabulü | Kısmen | AI stüdyo yüklemesinde içerik imzası denetleniyor; bütün yükleme yollarında tek kural olduğu doğrulanmadı |
| 35 | Çıktı doğrulama | Eksik | Bitmiş dosyanın süresi, ses kanalı ve özeti otomatik denetlenmiyor |
| 35 | İş kirası, iptal, yarım kalan iş | Denetlenmedi | Bu turda ayrıntılı bakılmadı |
| 36 | Merkezi kayıt, ön kontrol, bütçe | **Kısmen** | Ses için var; görsel ve video için yok |
| 37 | Yetki | Kısmen | AI stüdyo ve MERCEK uçlarında oturum denetimi var; proje bazında ayrıntılı yetki denemesi yapılmadı |
| 38–42 | Sıra, testler, rapor | Kısmen | 1.244 test geçti; ekran okuyucu, renk körlüğü ve sistem teması denenmedi |
| 44–45 | 50 kategori anlatım profili | Yapıldı | 50 profil ve bir yedek testle korunuyor |
| 44 | Ses yaşam döngüsü durumları | Eksik | PDF'deki adlarla (FACT_VALIDATED, AUDIO_QA_PASS vb.) bir durum zinciri yok |
| 46 | Üretim haritası ve kapılar | Kısmen | Ücret bilinmiyorsa kilit yalnız merkeze bağlı işlerde güvenceli |

## 3. Renk ve MERCEK (s. 47–72)

| Sayfa | Madde | Durum | Not |
|---|---|---|---|
| 47–51 | Renk rolleri, düğmeler, iki tema | Yapıldı | Görünüm 29 Aralık'ta onaylandı; sistem teması seçeneği var, denenmedi |
| 52–53 | Başla ve plan paneli | Yapıldı | Canlıda |
| 54 | Dosya arşivi | Yapıldı | 3 dosya, kaynak ve bulgu sayıları canlıda |
| 55–56 | Videolar, Yazılar | Yapıldı | |
| 57 | Kontrol ekranı | Yapıldı | Canlıda; karar gerekçesiz kaydedilmiyor |
| 58 | Dosya masası | Yapıldı | |
| 59 | Bölümlü senaryo, sürümler, fark | Yapıldı | AI önerisi yeni sürüm açar, ayrı «kabul / reddet» düğmesi yok |
| 60, 63 | Uzun video editörü | Kısmen | Süre sınırı 20 dakika |
| 61 | Kaynak masası, pasajı iddiaya bağlama | Kısmen | Kaynağın hak durumu kaydı yok; ekran bunu açıkça yazıyor |
| 62 | Çekim listesi | Kısmen | Sahne hak durumu tutulmuyor |
| 64 | Yayın öncesi denetim | Yapıldı | Gerçek kayıtla denenmedi |
| 65 | Ortak AI Yönetimi | **Kısmen** | Şifreleme API Merkezi'nin kasasıyla ortak; ama anahtar ve harcama ayrı tabloda (`mercek_keys`, `mercek_usage`) |
| 66 | Araştırma planı | Kısmen | Dönem, çıktı, derinlik ve bütçe var; coğrafya, dil ve hariç tutulan kaynak alanı yok |
| 66 | Taranmış belgede okuma güveni uyarısı | Eksik | |
| 67 | Kaynak, iddia, karar | Yapıldı | Aynı kökten kaynak ayrılıyor, karar geçmişi tutuluyor |
| 67 | Hassas kişi ve gizleme uyarısı | Eksik | Çocuk, sağlık, soruşturma için ayrı işaret yok |
| 68 | Metin alanları, güncelliğini yitirme | Yapıldı | |
| 69 | 98 klip başarımı | Kısmen | 98 klip ölçüldü; 30 dakikalık video üretilemiyor |
| 69 | Bölüm bazında yeniden seslendirme | Denetlenmedi | |
| 70 | Bağlantı ve durum kayıtları | Kısmen | Çıktı özeti (checksum) yok |
| 71–72 | Testler ve rapor | Kısmen | MERCEK veritabanı testleri çalıştırılmadı |

## 4. API envanteri

Fiyatlar 29 Aralık 2026'da sağlayıcıların resmî sayfalarından okundu. Hiçbir ücretli çağrı yapılmadı. Anahtarların canlıda tanımlı olup olmadığına bakılmadı.

### Görsel ve video

| İş | Sağlayıcı ve adres | Model | Resmî fiyat | Ücretsiz hak | Merkezde mi? |
|---|---|---|---|---|---|
| Çizim | Cloudflare, `api.cloudflare.com/client/v4/accounts/…/ai/run` | `@cf/black-forest-labs/flux-1-schnell` | 512×512 parça başına 4,80 + adım başına 9,60 Neuron | Günde 10.000 Neuron, bütün Workers AI modelleriyle ortak | Hayır |
| Çizim (stüdyo) | Kendi aracımız `nahaber-cizim` | Aracın kodu bu turda incelenmedi | Kod, ücretli modele geçmiyor | Aynı Cloudflare hakkı olabilir; doğrulanmadı | Hayır |
| Tarif çevirisi | Cloudflare | `@cf/meta/m2m100-1.2b` | 1 milyon jeton 0,342 $ | Aynı günlük hak | Hayır |
| Görsel (ücretli) | Google, `generativelanguage.googleapis.com` | `gemini-3.1-flash-lite-image` | 1K görsel 0,0336 $ | Yok | Hayır |
| Görsel (ücretli) | Google | `gemini-3.1-flash-image` | 1K görsel 0,067 $ | Yok | Hayır |
| Karakterli görsel | Google | `gemini-2.5-flash-image` | 0,039 $ | Yok | Hayır; **15 Mart 2027'de kapanıyor** |
| Sahne canlandırma | Cloudflare üzerinden Pruna | `pruna/p-video` | 720p saniyesi 0,02 $, taslak 0,005 $ | Belirtilmiyor | Hayır |
| AI video, film, avatar, müzik | RunPod kiralık GPU, `api.runpod.io/v2` | Wan2.2, InfiniteTalk, Real-ESRGAN, ACE-Step | GPU saati: L40S 1,09 $, A100 PCIe 2,09 $, H100 PCIe 2,89 $ | Yok | Hayır |

Uygulamadaki bütçe sınırları (kod varsayılanı): çizim ayda 15 $, canlandırma ayda 5 $. İkisi de Firestore'da ayrı sayaçla tutuluyor.

### Metin

| İş | Model | Resmî fiyat (1 milyon jeton, giriş / çıkış) | Durum |
|---|---|---|---|
| MERCEK araştırma | `claude-opus-5-6` | 4 $ / 20 $ | Koddaki fiyat doğru |
| MERCEK ve seslendirme metni | `claude-sonnet-5-6` | 2 $ / 10 $ | Koddaki fiyat doğru |
| Haber yazımı | `claude-haiku-5-5` | 0,10 $ / 0,50 $ (100 bin jetona kadar) | Koddaki fiyat doğru |
| Yardımcı metin işleri | `gemini-2.5-flash` | — | **Kullanımdan kaldırıldı**; Google istekleri `gemini-3.5-flash-lite` modeline yönlendiriyor |
| Groq, OpenAI, DeepSeek, OpenRouter | — | Bu turda doğrulanmadı | Bilinmiyor |

### Ses (API Merkezi'nde)

Kayıtlı 16 sağlayıcı: Google Cloud, Google Gemini, Azure, Cloudflare, ElevenLabs, Cartesia, Fish Audio, Inworld, Deepgram, Speechify, Murf, Voice RSS, PatientDesk, Onysoft, Ditfa, Sonex; ayrıca AWS Polly kayıtlı, etkin değil. Adres, model, kota ve fiyatlar `src/lib/apiCenter/catalog.ts` içinde. Bu turda sayfaları yeniden okunmadı.

`gemini-2.5-flash-preview-tts` ve `gemini-2.5-pro-preview-tts` **30 Ocak 2027'de kapanıyor**. İlki, Gemini sesinin üçüncü yedek yolu (`src/lib/reels/geminiTts.ts`).

## 5. Önerilen sıra

Hiçbir bağlantı silinmez, sağlayıcı değişmez, ikinci yönetim sistemi kurulmaz.

1. **API Merkezi'ne görsel ve stok video türlerini eklemek (RunPod hariç).** Mevcut bağlantılar kayıt olarak eklenir, çağrılar bugünkü yoldan sürer. Kota, fiyat ve harcama tek ekranda görünür. Geçiş kapalı bir anahtarla gelir. Veritabanı değişikliği gerekip gerekmediği uygulamadan önce belirlenir ve ayrıca sorulur.
2. **Kapanan Gemini modelleri.** 30 Ocak ve 15 Mart tarihlerinden önce yeni model adı seçilmeli.
3. **Çıktı doğrulama ve iş başına tutar kaydı.**
4. **Editör eksikleri:** gruplama, kilitleme, gizleme, ızgara, VTT.
5. **Görsel düzenleme:** maske, arka plan kaldırma, varyant karşılaştırma.
6. **MERCEK eksikleri:** hak durumu, hassas kişi uyarısı, coğrafya ve hariç kaynak alanı.

Karar bekleyenler: yedek ses kuralı (s. 32), 30 dakikalık video sınırı (s. 69), Gemini'nin yeni modelleri.

## 6. Ücretsiz API kayıt listesi (29 Aralık 2026)

Kullanıcı kararı: RunPod kullanılmaz, para eklenmeyecek. PDF hiçbir sağlayıcı adı vermiyor; yalnız işleri tarif ediyor. Aşağıdaki eşleştirme bize ait.

| PDF'deki iş | Sayfa | Ücretsiz çözüm | Kayıt | Kanıt |
|---|---|---|---|---|
| Stok fotoğraf ve video | 18, 62 | Pexels | **Şu an olmuyor**: yeni anahtar verilmesi durdurulmuş | pexels.com/api, 29 Aralık |
| Stok fotoğraf ve video (ikinci kaynak) | 18, 62 | Pixabay: 60 saniyede 100 istek; dosya kendi sunucumuza indirilir, kaynak gösterilir | **Gerekli** | pixabay.com/api/docs |
| Çizim, görsel | 22, 30 | Cloudflare FLUX schnell, günde 10.000 Neuron | Var | Workers AI pricing |
| Görsel düzenleme, varyant | 22, 30 | Cloudflare `flux-2-klein-4b`, 1 MP çıktı 104,2 Neuron; aynı günlük hak | Var | Workers AI pricing; denenmedi |
| Arka plan kaldırma | 22, 30 | Cloudflare Images `segment=foreground`, ayda 5.000 dönüşüm; Free planda aşım ücreti yok | Var | Images pricing; planımız doğrulanmadı |
| Ses, kategori sesi | 11, 32 | API Merkezi'ndeki sağlayıcılar | Var | `catalog.ts` |

Kullanıcı kararı (29 Aralık): kullanım ticari değil, yalnız kendi projesinde ve tek kullanıcı; kullanım koşulları kullanıcının sorumluluğunda, eleme nedeni sayılmaz.

Yapay zekâ videosu: Zhipu `cogvideox-flash` (`open.bigmodel.cn`), metinden ve görselden video, ücretsiz; kayıt **gerekli**, denenmedi. Konuşan sunucu için sürekli ücretsiz API bulunamadı.

Elenenler:

- Magic Hour: ücretsiz planda başlangıç kredisi var, video filigranlı; yedek aday.
- Photoroom: ücretsiz deneme çıktısı filigranlı.
- remove.bg: kapandı, Canva'ya yönlendiriyor.
- Hugging Face: ücretsiz hesapta aylık kredi yok.
- Pollinations: kullandıkça öde.
- Google Gemini görsel: ücretsiz katman yok.

### ChatGPT listesindeki 11 servis (kullanıcı ekran görüntüsü, resmî sayfalarla karşılaştırıldı)

| Servis | Ücretsiz hak | Sonuç |
|---|---|---|
| Cloudflare Workers AI | Günde 10.000 Neuron | Var, kayıt gerekmez |
| Alibaba Model Studio (Singapur) | Yeni hesapta model başına kota, 90 gün; «Free Quota Only» açılırsa bitince durur (varsayılan kapalı) | Kayıt olunacak; video kotası konsolda görülecek |
| Runware | İş e-postasıyla 2 $; başvuruyla en çok 1.000 $ | Başvurulabilir |
| AWS Activate | Kendi kaynağıyla kurulan girişime 1.000 $ ile başlar, onaya bağlı | Başvurulabilir; görsel/videoda kullanımı denetlenmedi |
| fal.ai Startup | Gerçek kullanıcı ve gelir ya da yatırımcı şartı, tanışma görüşmesi | Sonraya |
| Shotstack | 10 kredi, 30 gün | Gerek yok; kurgu motorumuz var |
| Kie.ai | Fiyat sayfası yalnız kredi satın almayı anlatıyor | Alınmaz |
| Novita AI | Fiyat sayfasında ücretsiz hak bulunmadı | Alınmaz |
| OpenRouter | Görsel ve video listesinde ücretsiz model yok | Alınmaz |
| Pollinations | Ücretsiz listede görsel ya da video modeli yok | Alınmaz |
| PixVerse Startup | AWS Activate üyelerine 3.000 API kredisi; 720p saniyesi 16 kredi, yaklaşık 187 saniye video | AWS Activate başvurusundan sonra |

Mimari (kullanıcı ekran görüntüsü): ücretsiz hak varsa üret, yoksa kota yenilenene kadar beklet; ücretliye geçme. «Ortak API yöneticisi» mevcut API Merkezi'dir; sağlayıcılar oraya bağdaştırıcı (adapter) olarak eklenir.

AI Kampanya Radarı (kullanıcı ekran görüntüsü): kota, fiyat ve kampanya bitişini izleyip panelde bildirim gösterecek; kayıt, sözleşme ve kart işlemleri yönetici onayı ister. API Merkezi'nin uyarı düzenine eklenecek; henüz yapılmadı.
