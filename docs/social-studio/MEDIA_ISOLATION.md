# Medya izolasyonu — Faz 02

## Yeni workspace medyası

- **Anahtar biçimi:** `workspaces/{workspaceId}/media/{assetId}/{dosya}` (`media.ts → workspaceMediaKey`).
- **Erişim:** `GET /api/admin/social/workspaces/[id]/media?key=`. Akış:
  - Koruma (`media:view`).
  - Anahtarın bu alana ait olduğu doğrulanır (`authorizeMediaKey`): katı regex; `..`, `//`, `\`, `%2e`, `%2f` reddedilir.
  - Nesnenin varlığı kontrol edilir.
  - **5 dakikalık** v4 imzalı URL üretilir.
- **Yükleme kuralları:** `isAllowedUpload` (tür + boyut) ve `safeFileName`.
- **Test:** T08. Başka alanın anahtarı reddedilir, yol kaçışları reddedilir, haber görsel anahtarları reddedilir.

## Mevcut medya (değişmedi)

- **Haber görselleri** (R2 `news/…`, herkese açık): **dokunulmadı**. Haber sitesindeki görseller çalışmaya devam eder.
- **Sosyal ve stüdyo üretimleri** (GCS `social-images/`, `videos/reels/`, `story/`, `edit/`, `ads/`, `lists/`, `news-cards/`, `ai-studio/`): sahip öneki yoktur ve NaHaber'in kendi üretimleridir. Müşteri alanına henüz medya üretimi açılmadığı için taşınmadı.
- **Kalan iş (Faz 11/16):** Müşteri alanında stüdyo üretimi açıldığında çıktılar `workspaces/{ws}/…` altına yazılmalı. Stüdyo projelerine (`mediaProjects` vb.) `workspaceId` eklenmeli. Bunlar migration gerektirdiğinden ayrı paket olarak yapılacak.
