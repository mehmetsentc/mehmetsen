# Haberde çoklu video → tek reel (tasarım notu, 27 Ara 2026)

## Amaç
Editör bir habere birkaç kısa video ekleyebilsin; «Oluştur» deyince videolar sırayla,
geçiş ve efektlerle tek reel hâlinde birleşsin. İsteğe bağlı olarak fotoğraflar da
videoların arasına girsin.

## Bugün
- Haber kaydında tek `videoUrl`; Düzenle penceresi tek alanı tutuyor, yeni video
  öncekinin üstüne yazılıyor (`EditMediaSection`, `onVideoUrlChange`). Çoklu seçimde
  video varsa yükleme reddediliyor.
- Kayıtta `buildEditorMediaItems` medya listesini tek videodan kuruyor.
- Reel motoru zaten çoklu video destekliyor: `videoFilesFromDoc` medya listesindeki
  en çok 4 video dosyasını toplar; sahne üretimi video sahnelerini geçişle birleştirir.
- Kural: haberde video varsa fotoğraf sahnelere girmez (`reelService`, sahne listesi).
- Kırpma (`videoTrim`) tek videoya göre.

## Hedefler / hedef dışı
- Hedef: Düzenle'de video listesi (en çok 4), sıra/ana yap/sil; yükleme ve URL ekleme
  listeye ekler; karışık video+görsel yükleme; kayıtta bütün videolar `mediaItems`'ta,
  ilk video `videoUrl`'de (geri uyumluluk); paylaşımda «Fotoğrafları da kullan» anahtarı.
- Hedef dışı: video başına kırpma (sonraki adım; kırpma yalnız ana videoda kalır),
  yeni veri modeli, DB şeması, yayın motoru değişikliği, üretim deploy.

## Yaklaşımlar
1. **Medya listesini genişlet (seçilen):** `mediaItems` zaten çoklu videoyu taşıyor,
   motor okuyor; yalnız editör + kayıt + bir üretim anahtarı değişir. En küçük, uyumlu.
2. Yeni `videoUrls[]` alanı: fazladan alan, iki yerde doğruluk; motor zaten
   `mediaItems`'ı okuduğu için gereksiz.
3. Ayrı «montaj» aracı Medya Stüdyosu'nda: editörün haberden kopması, ikinci akış.

## Kararlar
- Sıra = reeldeki sıra. İlk video «ana video» (`videoUrl`), kırpma yalnız ona uygulanır.
- `videoUrls` kayıt alanı: API gövdesinde `videoUrls?: string[]`; eski `videoUrl`
  gönderen istemciler çalışmaya devam eder.
- **Her şey haberin Düzenle penceresinde** (kullanıcı kararı, 27 Ara): editör Medya
  Stüdyosu'na gönderilmez. «Videolarla birlikte fotoğrafları da kullan» anahtarı Düzenle'nin
  Video bölümünde durur ve haberle kaydedilir (`reelMixPhotos: boolean`, varsayılan kapalı).
  Açıkken fotoğraflar videoların arasına kısa sahneler olarak serpiştirilir; paylaşım,
  otomatik üretim ve kaydırmalı gönderi aynı ayarı okur. Üretim «Paylaş ve araçlar»
  satırından (haberler sayfası) başlar, bugünkü gibi.
- Yeni video eklenince / sıra değişince / anahtar değişince mevcut reel yeniden üretilir
  (video kaynak anahtarına girer).
- Üst sınır 4 video (motorun sınırı), toplam süre sınırı motorun mevcut kuralı.

## Yapımcıya kalan
Bileşen yerleşimi (Ek Görseller kartlarıyla aynı dil), ilerleme çubuğu davranışı,
testlerin yeri (mevcut `adminNewsMedia`, `reelService` testleri yanına).

## İnceleme sonrası kararlar (27 Ara 2026, gece)

- **Ana video = Düzenle'deki sıra.** `mediaItems` içindeki video listesi varsa ilk dosya ana videodur; NaHaber depolu / dış kaynak tercihi uygulanmaz. Liste varken eski `playbackUrl` / `videoEmbedUrl` / gövde videoları üretime girmez.
- **Kırpma yalnız ana videoda;** diğer videolar listedeki sırayla yine sahnelere girer (reel ve kaydırmalı gönderi).
- **Yeniden üretim:** video listesi, kırpma veya «fotoğrafları da kullan» değiştiğinde video ile üretilmiş reel yeniden üretilir; tek video başka videoyla değişince ya da bütün videolar kaldırılınca da. İmzalı ve yabancı dil sürümleri de aynı denetimden geçer.
- **Sahne sırası:** video ile başlayan karışık liste (V F F V F) olduğu gibi kullanılır; cümle sayısı malzemeden azsa önce sondaki fotoğraflar düşer, her video görünür.
- **Kaydırmalı gönderi** «fotoğrafları da kullan» açıkken fotoğrafları çok videolu gönderiye de ekler.
- **Kapsam dışı (bilinçli):** Orijinal Video / kart / sahadan tarzları tek video kullanır (UI'da «sahne tarzlarında» notu var); medya editörü yedeği (`videoOriginal`) eski listeyi tutar, başka ajanın alanı.
