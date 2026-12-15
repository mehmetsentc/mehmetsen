# Gerçek Yayın Testleri — Faz 04B

**Durum: NOT TESTED. Hiçbir gönderi yapılmadı.** Her gönderi, hesap adı kesinleştikten sonra proje sahibinin onayıyla yapılır.

## Onaya sunulan gönderiler (toplam 5)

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
| 1–5 | NOT TESTED |

## Belirsiz Facebook sonucu (K64)

1. Gönderi kimliği varsa doğrudan okunur.
2. Yoksa Sayfanın son 25 gönderisinde, denemeden sonra ve birebir aynı metinle **tek** kayıt aranır.
3. Bulunmazsa ya da birden fazlaysa UNCERTAIN kalır. Otomatik tekrar yok.

Eski belirsiz production kayıtları değiştirilmedi. Test metinleri bu yüzden numaralı: eşleşme tek olur.
