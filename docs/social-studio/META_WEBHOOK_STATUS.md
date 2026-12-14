# Meta Webhook Durumu

Kontrol tarihi: 14 Ara 2026.

| Kontrol | Durum | Kanıt |
|---|---|---|
| GET challenge | Kodda var; `SOCIAL_META_WEBHOOK_VERIFY_TOKEN` ≥16 karakter, sabit zamanlı karşılaştırma, `hub.challenge` biçim kontrolü | `src/lib/social/inbox/webhookAuth.ts` |
| Verify token | **Coolify'da yok** → GET 403. Değer gizli olduğundan forma asistan girmez; proje sahibi ekler (NEXT_TASK) | Faz 00.3 canlı ölçüm |
| POST imza | Ham gövde üzerinden HMAC-SHA256, `X-Hub-Signature-256`, FB veya IG app secret | `webhookAuth.verifySignature`, `inbox.test.ts` |
| Geçersiz imza | 403, hiçbir şey kaydedilmez | test |
| Tekrar / duplicate | `socialWebhookEvents` (gövde hash, 4 gün) + mesaj kimliği idempotency; Meta 36 saate kadar tekrar dener | kod |
| İşleme | 200 hızlı; taslak/otomatik yanıt ortak worker'da | kod |
| Loglama | payload loglanmaz | kod |
| Threads webhooks | Ürün eklenmemiş; imza biçimi belgelenmemiş | panel, belge |

## Sürüm

Graph API changelog (https://developers.facebook.com/docs/graph-api/changelog): **v27.0** en güncel (4 Kas 2026), v26.0 (29 Tem 2026), **v25.0 29 Tem 2028'e kadar geçerli.** Paneldeki v26/v27 alan işaretleri abonelik sürümüdür; kodun v25.0 kullanması bugün hata değildir. Sürüm yükseltme Faz 05/06 işi (K34 → düşük).

Abonelikler değiştirilmedi.

## Faz 04A.1 (14 Ara 2026, canlı `e3d8bfb`)

- Verify token Coolify'da hâlâ tanımlı değil. Proje sahibi ekleyecek (D-016).
- Canlı testler:
  - Yanlış token ile GET 403.
  - İmzasız POST 403.
  - Yanlış imzalı POST 403.
- Doğru token ile challenge testi yapılmadı (NOT TESTED).
- Aboneliklere dokunulmadı.

## 15 Ara 2026 — verify token eklendi

- Proje sahibi `SOCIAL_META_WEBHOOK_VERIFY_TOKEN` değerini Coolify'a ekledi. Değişken yalnız runtime'da tanımlı, build'e dahil değil.
- Restart herhangi bir rebuild yapmadan 1 dk 13 sn'de başarıyla tamamlandı.
- Instagram API → "API setup with Instagram login" → Configure webhooks bölümünde aynı değer girildi ve "Verify and save" başarıyla tamamlandı.
  - Meta, ayarı yalnız doğru challenge yanıtı alınca kaydeder.
  - **Doğru token ile challenge: PASS** (Meta doğrulaması).
- Canlı kontrol:
  - Yanlış token ile GET 403.
  - `/api/health` 200.
- Callback URL ve mevcut abonelikler değişmedi.
- Token değeri hiçbir belgeye yazılmadı.
