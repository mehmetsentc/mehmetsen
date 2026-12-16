# Gerçek Yayın Testleri — Faz 04B

**Durum (15 Ara 2026, 23:13): üç gerçek gönderi yapıldı, üçü de platformda görüldü. Facebook metni bozuk çıktı, aynı gece gönderi silinmeden düzeltildi.** Test hesabı açılamadığı için proje sahibi üç mevcut hesabı ve gerçek bir haberi seçti, yayını onayladı.

## Yapılan gönderiler

Haber: "Kirazlı altın madeninde 230 bin ağaç kesildi, çalışmalar sürüyor". Yol: kurumsal panel, Hesaplara Paylaş, görselli gönderi. Hesap başına tek gönderim, tekrar yok.

| Platform | Hesap | Gönderi kimliği | Platformda | Metin |
|---|---|---|---|---|
| Facebook | Çanakkale NaHaber | `167304713122153_122261918312091929` | PASS (herkese açık) | Yayın anında **FAIL** (sayı cümlesi bozuldu); proje sahibinin onayıyla Meta Business Suite'ten düzeltildi, yayında doğru |
| Instagram | canakkale.nahaber | `18093610439274548` | PASS | PASS |
| Threads | onyeditivi | `18588179695078653` | PASS | Eksik: özet paragrafı yok; başlık, bağlantı ve görsel var |

Meta panel sayacı ve App Review kaydı: NOT TESTED.

### Müşteri paneli, Facebook (16 Ara 2026, Marmara Nahaber …50732)

| Gönderi | Yayın | Düzenleme | Silme |
|---|---|---|---|
| Metin …21540989 | PASS 13:31 | PASS 13:32 | Facebook'ta silindi; NaHaber kaydı "Yayınlandı" kaldı (K75) |
| Logolu görsel …24041540989 | PASS 13:35 | — | Sayfada kalacak |

Her sonuç gönderinin Facebook adresinden doğrulandı. Her gönderi bir kez gönderildi.

### Bulunan hatalar (1 ve 2 düzeltildi, 15 Ara 23:47'de canlıda `32151fe`; canlıda yeni paylaşımla denenmedi; 3 ve 4 açık)

1. `restoreNumberedPhrases` (`src/lib/social/socialFactualFidelity.ts`): "230 bin 314 ağacın kesildiği" ifadesini eksik sayıp araya "ağaç kesildi" ve "ağacın kesildiğini belirten Girgin" ekliyor. Yerelde birebir üretildi. Binli sayı içeren başka haberleri de bozabilir. Instagram metninin neden bozulmadığı belirlenmedi. Düzeltme: sayı bütün okunur; kelime yalnız metin kaynak öbekle yeniden buluşuyorsa eklenir.
2. Threads: özet paragrafı gönderiye girmedi. Yerelde üretildi: gerçek uzunlukta hesap kimliği taşıyan izleme bağlantısı metni 500 karakterin üstüne çıkarıyor, `buildThreadsCaption` özeti kısaltmak yerine tümüyle atıyordu. Düzeltme: özet kalan bütçeye göre tam cümlede kısalır.
3. Haberler ekranındaki Post penceresi seçili Threads hesabını uyarmadan atlıyor.
4. Önizleme ucu ile yayınlanan görselin şablonu farklı (17 logosu / NaHaber logosu).

## İlk öneri: test gönderileri (toplam 5, yapılmadı)

| # | Hesap | Tür | İçerik |
|---|---|---|---|
| 1 | Test Facebook Sayfası | Metin | `NaHaber Social Studio test post 1. Please ignore.` |
| 2 | Test Facebook Sayfası | Tek görsel | Düz renk üzerinde "TEST" yazılı JPEG + `NaHaber Social Studio test post 2. Please ignore.` |
| 3 | Test Instagram | Tek JPEG | Aynı görsel + `NaHaber Social Studio test post 3. Please ignore.` |
| 4 | Test Threads | Metin | `NaHaber Social Studio test post 4. Please ignore.` |
| 5 | Test Threads | Tek görsel | Aynı görsel + `NaHaber Social Studio test post 5. Please ignore.` |

Görünürlük: herkese açık. Reels bu pakette yok; ilk üç görsel başarılı olursa ayrıca sorulur. Kaydırmalı gönderi denenmez. Gönderiler App Review bitene kadar silinmez.

## Durma kuralları

- Zaman aşımı ya da belirsiz sonuç: **yeniden gönderilmez**, yalnız okunur.
- Bir platformda hata: o platform durur, neden yazılır.
- Sayı aşılmaz; günlük sınır 2.

## Kanıt kaydı (her gönderi için)

Platform · maskeli hesap kimliği · alan kimliği · izin · tür · deneme kimliği · kapsayıcı kimliği · gönderi kimliği · API durumu · geri okuma · zaman · sonuç · güvenli ekran görüntüsü · denetim kaydı · **Meta panel sayacı (ayrı, 24–48 saat sonra)**.

| # | Sonuç |
|---|---|
| 1–5 (ilk öneri) | NOT TESTED, yerine yukarıdaki üç gönderi yapıldı |

## Belirsiz Facebook sonucu (K64)

1. Gönderi kimliği varsa doğrudan okunur.
2. Yoksa Sayfanın son 25 gönderisinde, denemeden sonra ve birebir aynı metinle **tek** kayıt aranır.
3. Bulunmazsa ya da birden fazlaysa UNCERTAIN kalır. Otomatik tekrar yok.

Eski belirsiz production kayıtları değiştirilmedi. Test metinleri bu yüzden numaralı: eşleşme tek olur.
