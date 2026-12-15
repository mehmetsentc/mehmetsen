# Tenant test raporu — Faz 02 (15 Ara 2026)

## Otomatik testler (çalıştırıldı)

| Dosya | Test | Sonuç | Kapsam |
|---|---|---|---|
| `src/lib/social/workspace/crossTenant.test.ts` | 27 | **27 PASS** | Direktif §26'daki 24 senaryo (T01–T24) + son sahip, alan adı, denetim |
| `src/lib/social/workspace/legacyAndRbac.test.ts` | 14 | **14 PASS** | Eski hesap sınıflandırması, rol matrisi, yetki yükseltme |
| `src/lib/social/workspace/migration.test.ts` | 5 | **5 PASS** | Dry run yazmaz; Apply onayı, karantina, idempotency, devam, sahip teyidi, rollback |
| `src/lib/social/workspace/routes.test.ts` | 5 | **5 PASS** | Gerçek route handler'lar: bayrak kapalı (401/404), başka kiracı 404, geçersiz token 401, CSRF 403, davet tokenı listede yok |
| Mevcut sosyal paket (`src/lib/social`) | 662 | 661 PASS, 1 kararsız (ogStoryRender, yük altında zaman aşımı; tek başına PASS) | Gerileme yok. Uyum testleri yeni kapsamla geçiyor |
| Sosyal + AI + admin + reels alt kümesi (tam bağımlılıklı kopya) | 1480 | 1468 PASS, 6 FAIL, 6 skip | 6 hatanın 5'i Faz 01'de bilinenler; `videoEditor.ssr` beklediği metin kaynak kodda hiç yok (önceden bozuk, sosyal kodla ilgisiz) |

Ortam: Testler bellek içi FakeFirestore ile koşuldu. Admin SDK sahteyle değiştirildi; gerçek kullanıcı, gerçek hesap ya da gerçek token kullanılmadı.

## 24 senaryo eşlemesi

| # | Senaryo | Test | Sonuç |
|---|---|---|---|
| 1 | A, B hesabını okuyamaz | T01 | PASS |
| 2 | A, B hesabını güncelleyemez | T02 | PASS |
| 3 | A, B hesabıyla yayın yapamaz | T03 | PASS |
| 4 | A, B tokenını kullanamaz | T04 | PASS |
| 5 | A, B mesajlarını göremez | T05 | PASS |
| 6 | A, B yorumlarını göremez | T06 | PASS |
| 7 | A, B analizlerini göremez | T07 | PASS |
| 8 | A, B medyasını alamaz | T08 | PASS |
| 9 | A, B yayın görevini iptal edemez | T09 | PASS |
| 10 | A, B otomasyonunu değiştiremez | T10 | PASS |
| 11 | A, B üyelerini yönetemez | T11 | PASS |
| 12 | Viewer yayın yapamaz | T12 | PASS |
| 13 | Editör kendine yönetici rolü veremez | T13 | PASS |
| 14 | Pasif üyelik erişim sağlamaz | T14 | PASS |
| 15 | Süresi dolmuş davet kabul edilemez | T15 | PASS |
| 16 | Kullanılmış davet tekrar kullanılamaz | T16 | PASS |
| 17 | Sahte workspaceId ile erişim yok | T17 | PASS |
| 18 | Başka alanın recordId'siyle okuma yok | T18 | PASS |
| 19 | Alan değişiminde önbellek sızmaz | T19 | PASS (istemci önbellek mantığı birim testi; tarayıcıda denenmedi) |
| 20 | Reviewer kurumsal hesapları göremez | T20 | PASS |
| 21 | İşçi başka kiracı tokenıyla çalışamaz | T21 | PASS |
| 22 | Webhook yanlış alana yazılmaz | T22 | PASS |
| 23 | Veri silme ilgisiz hesapları etkilemez | T23 | PASS |
| 24 | AI aktarımı kiracı sınırını aşmaz | T24 | PASS |

## Sentetik yük testi

Komut: `npx tsx scripts/bench/social-workspace-bench.mts`. Bellek içi ölçüm; gerçek Firestore gecikmesi içermez.

| Workspace / Hesap | Yetki kontrolü (doc okuması) | Rol çözümü | Alan hesap listesi | Sınıflandırma | Çapraz erişim |
|---|---|---|---|---|---|
| 1 / 65 | 2 doc get | 1 sorgu + getAll | 65 doc | 0.6 ms | yok |
| 10 / 500 | 2 doc get | 1 sorgu + getAll | 50 doc | 0.9 ms | yok |
| 100 / 5000 | 2 doc get | 1 sorgu + getAll | 50 doc | 6.7 ms | yok |
| 1000 / 50000 | 2 doc get | 1 sorgu + getAll | 50 doc | 44.6 ms | yok |

Yetki kontrolünün maliyeti ölçekten bağımsızdır: istek başına 2 doküman okuması. Firestore'un resmî fiyatı 100.000 okuma için $0.03; bu fiyatla 1000 alan × 3 kullanıcı × 500 istek/gün yaklaşık 3M okuma eder, yani ≈ $0.90/gün. Ölçümün yöntemi, ham çıktısı ve yorumu: [PHASE-02 §25](reports/PHASE-02.md).

## Yapılmayanlar

- **Firestore kuralları emülatörde test edilmedi.** Yeni koleksiyonlar `if false`; istemci erişimi zaten yok.
- **Tarayıcı E2E (izole test kullanıcılarıyla rol bazlı):** NOT TESTED. Sayfa `/admin` altında ve CMS oturumu gerektiriyor. Emülatörlü yerel sunucu için Postgres ve CMS rol tohumlaması gerekir; üretim `.env.local` kullanılmaz. Faz 01'den kalan editör rolü testi de bu nedenle açık.
- **Gerçek mobil cihaz / Safari:** Erişim yok, test edilmedi.
