# API Merkezi — kullanım kılavuzu

Adres: `/admin/api-merkezi` (yalnız süper yönetici). Her kritik işlem son 15 dakikada yapılmış giriş ister.

## Açılış (proje sahibinin onayıyla, bir kez)

1. **Veritabanı:** `src/db/manual-migrations/0048_api_center.manual.sql` dosyasını önce bir Neon dalında, sonra üretimde çalıştırın. Yalnız `api_*` tabloları ekler; mevcut tablolara dokunmaz.
2. **Kasa anahtarı:** Kendi bilgisayarınızda üretin, çıktıyı yalnız Coolify gizli değişkenine ve parola yöneticinize koyun:

   ```bash
   printf 'k1:%s\n' "$(openssl rand -hex 32)"
   ```

   Bu değer kaybolursa kasadaki bütün sağlayıcı anahtarları açılamaz; yeniden girilir. Railway, GPU veya başka bir işçiye **verilmez**.
3. **Ortam değişkenleri (yalnız web sunucusu):**

| Ad | İlk açılışta | Ne işe yarar |
|---|---|---|
| `API_CENTER_KEK` | gizli değer | Kasa şifreleme anahtarı (`kimlik:64 hex`, eskisi virgülle eklenir) |
| `API_CENTER_ENVIRONMENT` | `production` | Üretim kayıtlarını yalnız üretim sunucusu kullanabilir |
| `API_CENTER_ADMIN_ENABLED` | `true` | Yönetim API'si ve sayfa |
| `NEXT_PUBLIC_API_CENTER_ADMIN_ENABLED` | `true` (derleme anında) | Menü bağlantısı |
| `API_USAGE_METERING_ENABLED` | `true` | Ölçüm ve kota; panel sesi denemesi için de gerekli |
| `API_GATEWAY_ENABLED` | `false` | Servislerin gateway'e erişimi |
| `API_GATEWAY_TTS_ENABLED` | `false` | Seslendirme işlemi |
| `API_GATEWAY_MEDIA_ENABLED` | `false` | Ücretsiz medya motoru (görsel, video, avatar, müzik, çeviri, kalite, stok) ile Kampanya Radarı ([rehber](../media-studio/UCRETSIZ_API_REHBERI.md)) |
| `API_AUTO_ROUTING_ENABLED` | `false` | Sağlayıcı belirtilmeyen istekte otomatik seçim |
| `API_PAID_ROUTING_ENABLED` | `false` | Ücretli kullanım; ayrıca hesap ayarı, bilinen fiyat ve sert para sınırı gerekir |
| `API_CARD_RENTAL_ENABLED` | `false` | Stüdyoda kiralık ekran kartı (Vast.ai) açma; ayrıca hesapta onaylı günlük ve aylık bütçe gerekir. Kapatmak açık kartın denetimini ve silinmesini durdurmaz |

4. **Zamanlayıcı (isteğe bağlı):** `GET /api/cron/api-center-sweep`, `Authorization: Bearer <CRON_SECRET>`, 10 dakikada bir. Süresi dolan ayırmaları, sağlık denetimini, uyarıları ve saklama süresini yürütür. Bağlanmazsa uyarılar yalnız «Şimdi denetle» ile çalışır.

## Yeni sağlayıcı ve anahtar

1. **API Sağlayıcıları → Katalogdan ekle.** Sağlayıcı kapalı gelir.
2. Kartı açın → **Hesaplar** → hesap ekleyin (ortamı doğru seçin).
3. **Kotalar** → sağlayıcının panelinde gördüğünüz limitle karşılaştırıp doğrulayın. Doğrulanmamış limitle üretim çağrısı yapılmaz.
4. **Güvenli Anahtar Kasası → Anahtar ekle → Test et → Etkinleştir.** Değer bir daha görüntülenmez.
5. **Hesaplar** → planın ticari kullanım iznini ve dayanağını yazın, hesabı açın; **Genel** → sağlayıcıyı açın.
6. **Testler → Seslendirme testi** (en çok 200 karakter, gerçek kota harcar).

## Anahtar değiştirme

Yeni sürüm → Test et → Etkinleştir → sağlayıcının panelinde eskisini iptal et → Eskiyi sil. Sızıntı varsa doğrudan **İptal et**; önce sağlayıcının panelinde iptal edin.

Kasa ana anahtarı: `API_CENTER_KEK=yeni:...,eski:...` yapın. Yeni kayıtlar ilk anahtarla şifrelenir, eskiler okunmaya devam eder. Eski kayıtların yeniden şifrelenmesi için her anahtara yeni sürüm ekleyin; hepsi bitmeden eskisini çıkarmayın.

## Servis bağlama

**Bağlı Servisler → Servis ekle.** Yalnız gereken sağlayıcı ve modelleri seçin. İmza anahtarı bir kez gösterilir; serviste `API_GATEWAY_SERVICE_ID` ve `API_GATEWAY_SERVICE_SECRET` olarak saklayın. Örnek istemci: `src/lib/apiCenter/client.ts`.

## Kategori sesleri

Seslendirme Stüdyosu → Kategori sesleri, bağlı sağlayıcıların seslerini ve kalan kotalarını gösterir. Panelde «Dinle» hesap kapalıyken de çalışır ve sağlayıcının kotasından düşer. Haber videosunda okuması için gerekenler: `API_GATEWAY_ENABLED` ve `API_GATEWAY_TTS_ENABLED` açık, hesap açık, ticari kullanım «izinli», kota doğrulanmış. Eksik olan ekranda yazar; o sürede yedek Google sesi okur. Video işçisinde (`reel-worker`) kasa anahtarı bulunmaz: bir servis kaydı açıp `API_GATEWAY_URL`, `API_GATEWAY_SERVICE_ID`, `API_GATEWAY_SERVICE_SECRET` verin.

## AI servisleri ve ücretli kullanım

1. AI servisleri → servis → «Anahtar gir» → «Kaydet ve sına».
2. Ücretsiz servis hemen «Ücretsiz hazır» olur. Ücretli servis «Ücretli onay gerekiyor»da kalır.
3. Ücretli kullanım için «Ücretli kullanımı onayla» ile günlük ve aylık en çok tutarı yazın. Yayında `API_PAID_ROUTING_ENABLED=true` de gerekir.
4. Stüdyoda «Üretim servisi» alanından ücretli modeli seçin; toplam tutar üretimden önce görünür.
5. «Onayı geri al» ücretli yolu hemen kapatır; ücretsiz kullanım sürer.

## Durumların anlamı

- **Adaptör hazır:** kod yazıldı, gerçek çağrıyla doğrulanmadı. **Doğrulandı:** bu kurulumda gerçek seslendirme başarılı oldu.
- **Belirsiz istek:** istek gitti, yanıt gelmedi. Kota tutulur. Sağlayıcı panelinden bakıp Kullanım defterinde «Çalışmış / Çalışmamış» seçin.
- **Bilinmiyor / Ölçülmedi / Eski veri:** değer uydurulmaz.

## Acil kapatma

En hızlısı: sağlayıcıyı veya servisi panelden kapatmak (bir sonraki istekte geçerli). Tümü için `API_GATEWAY_ENABLED=false` ve yeniden başlatma. Haber videoları durmaz: API Merkezi sesi atanmış kategorileri yedek Google sesi okur.

## Geri alma

1. Bayrakları `false` yapın. Sayfa ve uçlar 404 döner.
2. Kod: commit geri alınır. Kategori sesleri (`src/lib/reels/apiVoices.ts`) API Merkezi'ni kullanır; eski kod tanımadığı `api:…` sesleri yok sayar ve otomatik sesi kullanır.
3. Veri: `0048_api_center.rollback.sql` bütün `api_*` tablolarını, kasadaki anahtarları ve kullanım geçmişini **kalıcı siler**. Yalnız gerçekten istenirse çalıştırın.
