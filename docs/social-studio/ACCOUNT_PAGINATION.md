# Hesap sayfalama — Faz 03

500 kayıtlık sabit sınır kalktı. `src/lib/social/studio/accountPages.ts` hem müşteri hem yönetici alan listesinde kullanılır.

| Konu | Değer |
|---|---|
| Varsayılan / en çok sayfa | 24 / 100 |
| Sayfa başına okuma | `limit + 1` |
| Arama ve marka süzgecinde en çok okuma | 300, sonra imleçle devam |
| Varsayılan sıra | Belge kimliği. **Bileşik dizin gerekmez** |
| `sort=recent` | Bileşik dizin ister; dizin yoksa `409 index_required`, sessiz tam tarama yok |

- İmleç yetki taşımaz; yalnız konumdur. Bozuk imleç 400.
- 650 sentetik hesap iki sıralamada eksiksiz ve tekrarsız gezildi (studio.test). Tarayıcıda 62 hesap üç sayfada (24 + 24 + 14) doğrulandı (E2E 4).
- E2E bir kusur yakaladı: sayfa değişirken yeni numarayla bir an eski satırlar görünüyordu. Düzeltildi.

## Dizinler

`firestore.indexes.json` dosyasına `socialAccounts` için 3 bileşik dizin eklendi (alan / alan+platform / alan+durum, `connectedAt` azalan). **Yayınlanmadı.** Yayınlanmadan `sort=recent` çalışmaz; arayüz bu sırayı kullanmıyor.

## Sınır

Yönetici Hesap Merkezi'nin ana listesi (`/api/admin/social/accounts`) bu fazda değişmedi: 65 hesabın tamamını okur.
