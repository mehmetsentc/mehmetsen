# Medya Stüdyosu — tasarım önerisi

Aşağıdaki iki görsel yalnız taslaktır, çalışan ekran değildir. İçerikleri örnektir.

![Genel Bakış taslağı](evidence/oneri-genel-bakis.jpg)

![Profesyonel editör taslağı](evidence/oneri-editor.jpg)

## Temel kararlar

1. **Tek kabuk.** Bütün medya ekranları aynı üst çubuğu ve aynı 216 px sol menüyü kullanır. Yalnız profesyonel editör tam ekrandır ve tek bir geri dönüşü vardır.
2. **Tek giriş.** "+ Yeni İçerik" her ekranda aynı yerde durur. Tür → kaynak: en çok iki adım.
3. **Tek gezinme katmanı.** Bugünkü yedi sekme ve dört iç sekme kalkar; yerini sol menü alır. Sayfa içi sekme ancak o sayfanın kendi içeriği içindir.
4. **İş önce, araç sonra.** Genel Bakış; devam eden projeleri, süren üretimi ve bugünkü takvimi gösterir. Araç vitrini "Tümü" penceresine iner.
5. **CMS'ten kopmaz.** Sol menünün altında "← NaHaber CMS" durur. CMS menüsü değişmez.

## Görsel dil

| Öge | Açık | Koyu |
|---|---|---|
| Zemin | `#F5F7FA` | `#0B1220` |
| Yüzey | `#FFFFFF` | `#131D30` |
| Menü | Lacivert `#0B1F3F` | Lacivert `#0B1F3F` |
| Metin | `#10192B` | `#EEF2F8` |
| Ana eylem | Kırmızı `#E30613` | Kırmızı `#E30613` |

- Kırmızı yalnız ana eylem, etkin menü, ilerleme ve hata/bekleyen durumda kullanılır. Durumlar her zaman yazıyla da belirtilir.
- Camgöbeği, mor ve mavi vurgular kabuktan kalkar. Renk, zaman çizelgesinde parça türünü ayırmak için kalır.
- Özgün NaHaber logosu değişmeden kullanılır.
- Açık, Koyu, Sistem. Yeni kullanıcıda varsayılan Sistem önerilir; kayıtlı seçime dokunulmaz.
- Metin karşıtlığı en az 4,5:1; dokunma alanı mobilde en az 44 px; klavye odağı görünür.

## Ekranlar

| Ekran | İçerik |
|---|---|
| Genel Bakış | 4 hızlı başlangıç, devam eden projeler, üretim, bugünkü takvim |
| Projelerim | Bütün türler tek listede; tür, durum, marka, il, kategori, tarih, sahip süzgeçleri; "Boş taslaklar"; çöp kutusu |
| Medya Kütüphanesi | Video, görsel, ses, logo; yükle veya linkten ekle; hak bilgisi |
| Şablonlar | Önce "Bu haber için öneriler" ve son kullanılanlar; sonra tür, oran, konu |
| AI Araçları | Video, sunucu, ses, müzik, görsel, karakter; her birinde süre ve dolar tahmini |
| Marka Merkezi | Marka listesi, tek marka sayfası, kuralların canlı örneği |
| Üretim Merkezi | Bütün kuyruklar; sade hata nedeni; izin verilen yerde tekrar dene ve iptal |
| Yayın Takvimi | Mevcut Planlananlar ekranı |

## Profesyonel editör

- Sol araç çubuğu, medya paneli, önizleme, özellikler, yeniden boyutlanabilir çizelge.
- Parçalar: Metin, Altyazı, Video 2, Video 1, Anlatım, Müzik. Her birinde kilit, gizle, sessiz.
- Panelden çizelgeye sürükleme ve çift tıkla ekleme birlikte çalışır.
- Üstte her zaman kayıt saati ve sürüm. Başka pencerede değişiklik varsa açık uyarı: "Bu proje başka yerde değişti. Karşılaştır / Yenile".
- Önizlemede olmayan etki "yalnız dışa aktarımda" diye işaretlenir.
- "Onaya gönder" ayrı eylemdir; yayın hesap seçimi olmadan açılmaz.

## Quick Studio

Tek sütun akış: Haber → Şablon → Ses → Önizleme. Sağda sabit telefon önizlemesi. Altta iki eylem: "Videoyu üret" ve "Profesyonel kurguda aç".

## Üretimin izlenmesi

Adımlar gerçek iş kaydından gelir: sırada, ses, görüntü, birleştirme, yükleme, hazır. Süre bilinmiyorsa uydurma yüzde gösterilmez.

## Yazı dili

| Bugün | Öneri |
|---|---|
| AI isteği başarısız: DeepSeek HTTP 402 … | Metin hazırlanamadı. AI hizmetinin bakiyesi bitmiş; yöneticiye bildirildi. |
| Vercel'e CLOUDFLARE_… ekleyin | Ücretsiz çizim kapalı. Bu çizim ücretlidir: yaklaşık $0,04. |
| Üretim yok | (iş yokken düğme gizlenir) |
| Proje 16.12.2026 | Haber başlığı ya da "Adsız kurgu" |

## Mobil

Altta mevcut CMS çubuğu kalır. Medya bölümleri üstte tek açılır listeye iner. Mobilde tam Quick Studio, onay ve izleme; Pro Editor'da yalnız kesme, yazı ve sıra değiştirme hedeflenir. Başlıklar adres parçasından değil, sayfa adından gelir.
