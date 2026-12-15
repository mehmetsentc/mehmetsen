# Müşteri yayın güvenliği — Faz 03.1

Her denetim üç yerde yapılır: istek anında, iş başlarken ve yayın çağrısından hemen önce. İstemcinin gönderdiği alan, hesap, medya, durum ve onay bilgisine güvenilmez.

## 20 zorunlu test (`src/lib/social/studio/publish.test.ts`)

| # | Test | Sonuç |
|---|---|---|
| S01 | A alanı B'nin hesabıyla yayınlayamaz | PASS |
| S02 | A alanı B'nin medyasını kullanamaz | PASS |
| S03 | İzleyici yayınlayamaz | PASS |
| S04 | Editör onayı atlayamaz | PASS |
| S05 | Değişen içerikte eski onay geçmez | PASS |
| S06 | Üyeliği kaldırılan kişinin işi yayınlanmaz (kapsayıcı hazırlanırken bile) | PASS |
| S07 | Kapalı hesap yayınlayamaz | PASS |
| S08 | İzni eksik hesap yayınlayamaz | PASS |
| S09 | Sandbox özelliği canlı gibi sunulmaz | PASS |
| S10 | Aynı istek ikinci gönderi üretmez | PASS |
| S11 | Zaman aşımından sonra kontrolsüz deneme yok | PASS |
| S12 | Belirsiz sonuç "yayınlandı" görünmez | PASS |
| S13 | Sonuç anahtarsız saklanır | PASS |
| S14 | Yönetici rolü müşteri yayını hakkı vermez | PASS |
| S15 | Çalışan sahipliği çalışma anında doğrular | PASS |
| S16 | Onayı geri alınan zamanlanmış yayın yapılmaz | PASS |
| S17 | İnceleyici kurumsal hesaplara erişemez | PASS |
| S18 | Bayrak kapalıyken uç çalışmaz | PASS |
| S19 | Kurumsal motor etkilenmez | PASS |
| S20 | Adaptör gerçek yeteneğini bildirir | PASS |

## Medya

- Yalnız çalışma alanının kendi medyası. Eski Kreatif Stüdyo medyası müşteriye kapalı.
- Dosya özeldir. Platforma 60 dakikalık imzalı adres verilir; adres kayıtlara, günlüğe ve yanıta yazılmaz.

## Veri sızıntısı denetimi

Her testin sonunda bütün kayıtlar ve günlükler anahtar, imzalı adres ve ham platform metni için taranır. Tarayıcı testi aynı taramayı gerçek derlemede yapar.
