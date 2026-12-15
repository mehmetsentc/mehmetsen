# Firestore yedekleme planı (K41)

> **UYGULANDI (15 Ara 2026, 13:02 UTC, proje sahibinin onayıyla).** Aşağıdaki "açılmadı" ifadeleri karar öncesine aittir.
>
> | Ayar | Durum |
> |---|---|
> | PITR | Açık; saklama 7 gün (geçmiş 15 Ara 12:03 UTC'den birikiyor) |
> | Günlük yedek | Açık, 7 gün saklama |
> | Haftalık yedek | Açık, pazar (UTC), 8 hafta saklama |
> | Ölçülen boyut (veri + indeks) | **19.04 GiB**, bölge `eur3` |
> | Tahmini aylık maliyet | PITR ≈ $2.9 + günlük ≈ $4.0 + haftalık ≈ $4.6 = **≈ $11.4** (haftalık yedekler 8 haftada birikir) |
> | Geri yükleme provası | **Yapılmadı**; ilk yedek bekleniyor. Tek seferlik ≈ $3.8 |
>
> Tahmin, fiyatın saatlik olduğu varsayımına dayanır; `eur3` için ayrı fiyat doğrulanmadı. İlk faturada kontrol edilmeli. Migration kapısı için prova hâlâ gerekli.

> Faz 01, 15 Ara 2026. **Plan belgesidir: hiçbir ayar değiştirilmedi.** Yedek zamanlaması ve PITR ücretli Firestore özellikleridir. Bu yüzden açılmaları proje sahibinin onayına bağlıdır (ana direktif: ücretli servis ve ayar değişikliği onaylıdır).

## Bugünkü durum (Faz 04A.1 tespiti)

- Point-in-time recovery (PITR): **kapalı**
- Sürüm saklama: **1 saat** (varsayılan)
- Planlı yedek (backup schedule): **yok**
- Etkisi: 1 saatten eski hatalı bir yazma ya da silme geri alınamaz. Sosyal hesaplar (`socialAccounts`), şifreli tokenlar (`socialAccountSecrets`), yayın defteri (`socialPublishRecords`) ve uyum talepleri (`socialComplianceRequests`) bu kapsamdadır.

## Önerilen düzen

| Katman | Ayar | Ne sağlar | Maliyet notu |
|---|---|---|---|
| 1. PITR | Veritabanında PITR aç (7 gün) | Son 7 gün içindeki herhangi bir dakikaya okuma / dışa aktarma | Saklanan sürüm verisi kadar depolama ücreti |
| 2. Günlük yedek | `firestore backups schedules create --recurrence=daily --retention=7d` | Son 7 günün tam yedeği | Yedek boyutu × gün depolama |
| 3. Haftalık yedek | `--recurrence=weekly --day-of-week=SUN --retention=8w` | 8 haftalık geri dönüş | Aynı |
| 4. Kritik koleksiyon dışa aktarımı (isteğe bağlı) | Aylık `gcloud firestore export --collection-ids=socialAccounts,socialAccountSecrets,socialComplianceRequests` → ayrı bucket | Uzun süreli arşiv | Bucket depolama |

Faz 02 öncesi en az 1 ve 2 önerilir. Faz 02 çok kiracılı veri modeli ve migration getirecek; migration'dan hemen önce elle bir yedek alınmalıdır.

## Geri yükleme provası (açıldıktan sonra)

1. Yedeği **yeni bir veritabanına** geri yükleyin (`firestore databases restore --destination-database=restore-test-…`). Üretim veritabanının üzerine yazılmaz.
2. `socialAccounts` sayısını (bugün 65) ve örnek bir hesabın alanlarını karşılaştırın. Token alanları şifrelidir, değerleri okunmaz.
3. Test veritabanını silin (ücret durur).
4. Sonucu bu belgeye tarih ve süreyle yazın.

## Faz 02 — maliyet ve karar paketi (15 Ara 2026)

**Hiçbir ücretli hizmet açılmadı.** Fiyatlar 15 Ara 2026'da resmî sayfalardan okundu:
- https://cloud.google.com/firestore/pricing (Standard edition)
- https://firebase.google.com/docs/firestore/pitr
- https://firebase.google.com/docs/firestore/backups

Bölge bazlı fiyat tabloları sayfadan ayrı ayrı okunamadı. Aşağıdaki değerler sayfadaki tek tablodandır; proje bölgesinde küçük fark olabilir.

| Kalem | Resmî fiyat | Not |
|---|---|---|
| Okuma / yazma / silme | 100.000 doküman başına $0.03 / $0.09 / $0.01 | Günlük ücretsiz: 50k okuma, 20k yazma, 20k silme |
| Saklanan veri | GiB başına $0.000205479 | Tabloda zaman birimi yok; saatlik kabul edilirse ≈ **$0.15 / GiB-ay** |
| PITR verisi | Saklanan veriyle aynı birim fiyat, ayrı faturalanır | 7 günlük pencere. Kapatılsa bile en fazla 1 günlük ücret çıkabilir. Açılış ücreti sayfada yazmıyor. |
| Yedek verisi | GiB başına $0.000041096 | Saatlik kabul edilirse ≈ **$0.03 / GiB-ay** |
| Geri yükleme / klon | GiB başına $0.20 | Tek seferlik |
| Ücretsiz katman | PITR, yedek, geri yükleme ve klon ücretsiz katmanda yok | Blaze planı gerekir |

### Tahmin (veri boyutu ölçülmedi)

Veritabanının toplam boyutu bu fazda ölçülmedi: konsol kullanım sayfası okunmadı ve MCP'de boyut aracı yok. Bu yüzden tahmin farklı boyutlar için verildi. Formül:

- PITR ≈ boyut × $0.15/ay (+ 7 gündeki değişim)
- Günlük yedek (7 gün saklama) ≈ 7 × boyut × $0.03/ay
- Haftalık yedek (8 hafta saklama) ≈ 8 × boyut × $0.03/ay

| Veritabanı boyutu | PITR / ay | Günlük yedek (7 g) / ay | Haftalık yedek (8 h) / ay | Tek izole geri yükleme testi |
|---|---|---|---|---|
| 1 GiB | ≈ $0.15 | ≈ $0.21 | ≈ $0.24 | $0.20 |
| 5 GiB | ≈ $0.75 | ≈ $1.05 | ≈ $1.20 | $1.00 |
| 20 GiB | ≈ $3.00 | ≈ $4.20 | ≈ $4.80 | $4.00 |

Sosyal koleksiyonlar küçüktür (ör. `socialAccounts` 65 kayıt). Toplam boyutu haber koleksiyonları belirler.

### RPO / RTO hedefi (öneri)

- **RPO:** PITR ile dakika düzeyinde (7 gün içinde). Yalnız günlük yedekle en fazla 24 saat.
- **RTO:** Yeni veritabanına geri yükleme süresi boyuta bağlıdır (dakikalar–saatler). Sonrasında uygulama yönlendirmesi ya da seçici veri kopyalama gerekir; hedef 4 saat.

### Migration kapısı

Production workspace Apply'ı ancak şu sırayla yapılabilir:

1. PITR açık **ya da** Apply'dan hemen önce alınmış bir yedek var.
2. Bu yedek izole veritabanına geri yüklenip doğrulanmış.
3. Apply komutuna `--backup-verified=<yedek-adı>` verilir.

Migration yalnız iki üst düzey alan ekler ve runId ile geri alınabilir (`rollback`). Bu yüzden yedek ikinci güvenlik katmanıdır.

### Tek karar paketi (önerilen)

- (a) PITR'yi aç.
- (b) Günlük yedek, 7 gün saklama.
- (c) Haftalık yedek, 8 hafta saklama.
- (d) Bir kez izole geri yükleme provası.

Beklenen aylık maliyet: veritabanı 5 GiB ise ≈ $3, 20 GiB ise ≈ $12; buna bir kerelik geri yükleme provası ($1–4) eklenir. **Onay sizde.**

## Onay bekleyen adım

Proje sahibi şu adımları onaylarsa uygulanır: (a) PITR'yi açma, (b) günlük ve haftalık yedek zamanlaması. Komutlar Firebase/GCP konsolundan ya da `gcloud` ile tek seferde verilir. Bu Faz 01'de yapılmadı.
