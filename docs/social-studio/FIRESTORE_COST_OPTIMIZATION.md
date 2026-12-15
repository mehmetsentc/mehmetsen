# Firestore okuma maliyeti — Faz 03

Ölçüm türleri ayrı tutulur: **sayım** kod ve testten gelir, **canlı fatura** bu fazda ölçülmedi.

| İşlem | Önce | Sonra | Kaynak |
|---|---|---|---|
| Genel Bakış yayın özeti | 24 saat + 7 gün ayrı sorgu: son günün kayıtları iki kez okunur | Tek 7 günlük sorgu + 60 sn önbellek | `publishOverview.test.ts` (5 sentetik kayıtta 6 → 4 okuma) |
| Alan hesap listesi | En çok 500 belge | `limit + 1` (varsayılan 25) | studio.test |
| Alan sayaçları | Tam liste | `count()` (1.000 dizin kaydına 1 okuma) + 60 sn önbellek | `accountPages.ts` |

Tasarruf, son 24 saatteki kayıt sayısı kadardır; önbellek sık yenilemede daha fazlasını keser. Alan maskesi okuma ücretini düşürmez, yalnız aktarımı azaltır.

## Her istekte sabit maliyet

Her müşteri API isteği alan (1) + üyelik (1) belgesi okur. Güvenlik gereği önbelleğe alınmaz: kaldırılan üyelik bir sonraki istekte etkisizdir.

## Bilinçli yapılmayanlar

- Olay tabanlı sayaçlar: bugünkü hacimde `count()` daha ucuz ve sapmaz.
- Yeni dizin yayını: yazma maliyeti ekler; ihtiyaç doğunca.
- Sentetik yük testi sonuçları gerçek Firestore gecikmesi ya da faturası değildir.
