# Firestore yedekleme planı (K41)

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

## Onay bekleyen adım

Proje sahibi şu adımları onaylarsa uygulanır: (a) PITR'yi açma, (b) günlük ve haftalık yedek zamanlaması. Komutlar Firebase/GCP konsolundan ya da `gcloud` ile tek seferde verilir. Bu Faz 01'de yapılmadı.
