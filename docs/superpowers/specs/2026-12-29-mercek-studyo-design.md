# MERCEK video stüdyosu

**Neden:** Bugünkü akış uzun bir form sayfası; kullanıcı «karışık, isteğimle alakası yok» dedi. İstenen: CapCut bilgisayar düzeni. Metin yazılır, ses oluşur, uygulama baştan sona «buraya bu görseli ekle / bul / bu video gelsin» der, video çıkar. «Oluştur» denince stüdyo kendiliğinden açılır. MERCEK sayfasının geri kalanı da sade ve anlaşılır olur.

**Onaylanan görünüm:** 29 Ara taslakları (Rehber ve düzenleme ekranı).

## Yaklaşımlar
1. Form sayfasını toparlamak: ucuz, ama istenen bu değil.
2. Ayrı bir düzenleyici yazmak: kesme, efekt, kayıt ve render ikinci kez yazılır; ikinci motor yasak.
3. **Seçilen:** Kurgu düzenleyicisini CapCut düzenine getirip MERCEK'i içine taşımak.

## Kurallar
- Medya Stüdyosu her zaman koyudur (nötr yüzeyler); öteki yönetim sayfaları kullanıcının temasını izler.
- Boş yer gerçek bir kliptir: `clip.slot` ne gerektiğini, `asset.source === 'slot'` boş olduğunu söyler. Yer dolunca süre değişmez; ses ve altyazı kaymaz. Kısa video yerini tekrar ederek doldurur.
- Boş yer varken video üretilmez (sunucu da reddeder). «Atla» önceki görüntüyü uzatır.
- Stüdyo onaysız açılır. Üretim, bu metin sürümünün editör onayını ister (sunucu denetler). Kontroller «Dışa aktar» penceresindedir.
- Metin ya da ses değişince yeni proje kurulur, yerleştirilen görüntüler taşınır, eski proje silinmez.
- MERCEK yalnız senaryoyu yazar; ses stüdyonun «Ses» sekmesinde seçilir ve yalnız kullanıcı basınca üretilir; ücretsiz kotayı aşan metin gönderilmez.
- Ağır konuda müzik, efekt sesi ve flaş yok.

## MERCEK sayfası
- Üç adım: Malzeme (ya da Araştırma), Senaryo, Stüdyo. Her ekranda bir iş ve bir büyük düğme.
- Giriş: «Araştırmam hazır» ya da «MERCEK araştırsın»; altında yarım kalan dosyalar ve her birinin sıradaki işi (`nextStep`).
- Video senaryosu bitince stüdyo kendiliğinden açılır.

## Aşamalar
1. Koyu düzen, Rehber, Senaryo, boş kutular, otomatik açılış, dışa aktarma kontrolleri, MERCEK sayfasının sadeleşmesi.
2. Harita ve grafiklerin otomatik hazırlanması, stok araması (anahtar ister).
3. Görüntü üstüne görüntü katmanı.
