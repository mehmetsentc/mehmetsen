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

## Faz 03 — müşteri medya deposu

- Kayıt `socialWorkspaceMedia/{asset}`; nesne `workspaces/{ws}/media/{asset}/{dosya}`. İkisi aynı alanı göstermiyorsa kayıt yok sayılır.
- İstemci nesne anahtarı göndermez; yalnız dosya kimliği gönderir.
- Yükleme sunucudan geçer: en çok 25 MB, JPEG / PNG / WebP / MP4 / MOV, tür dosya içeriğinden belirlenir.
- Okuma: 5 dakikalık imzalı bağlantı. Nesne herkese kapalı.
- Silme: `media:delete`, iki adımlı onay, denetim kaydı.
- Test: başka alanın dosyası okunamaz, silinemez, içeriğe eklenemez (studio.test, E2E 13 ve 15).
- **NOT TESTED:** gerçek Google Cloud Storage'da imzalı bağlantının süre sonunda kapanması. Depo emülatörü imza süresini zorlamaz; testte yalnız bağlantının ≤300 sn ile üretildiği doğrulandı.

Haber görselleri ve mevcut stüdyo üretimleri değişmedi; müşteri panelinde hiçbiri listelenmez.

## Eski medya göç planı (uygulanmadı)

1. Stüdyo proje koleksiyonlarının envanteri: sahip kanıtı olan / olmayan.
2. Yeni üretim `workspaces/{ws}/…` altına yazılır (Faz 11/16).
3. Eski nesneler **kopyalanır**, taşınmaz; kayıt yeni anahtarı gösterir, eski anahtar geri dönüş için saklanır.
4. Doğrulama sonrası eski nesnelerin silinmesi ayrı onay ister. Sahibi belirsiz olan karantinada kalır.
