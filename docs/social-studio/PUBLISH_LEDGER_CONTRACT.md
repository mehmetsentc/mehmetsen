# Yayın defteri sözleşmesi — Faz 03.1

Mevcut koleksiyonlar kullanılır: `smmQueue` (iş) ve `socialPublishRecords` (kanıt).

| Alan | Yer | Not |
|---|---|---|
| workspaceId, contentId, accountId, platform, approvalId | ikisi | Kurumsal kayıtlarda `workspaceId` **yoktur**; eksikliği NaHaber anlamına getirilmez |
| attemptId, idempotencyKey | ikisi | Anahtar: alan + içerik + hesap + içerik özeti |
| containerId | defter | Yayın çağrısından **önce** yazılır |
| publishSentAt | defter (kurumsal video) | Yayın çağrısından hemen önce. `null`: çağrı yapılmadı; alan yok: bilinmiyor (K80, henüz canlıda değil) |
| externalMediaId, externalPostId, permalink, providerRequestId | defter | Anahtar ve ham yanıt yazılmaz |
| errorCategory, errorCode | ikisi | AUTHORIZATION, ACCOUNT, VALIDATION, RATE_LIMIT, PLATFORM, NETWORK, UNCERTAIN |
| createdAt, updatedAt, publishedAt, verifiedAt | defter | |

İş durumları: QUEUED, PROCESSING, PUBLISHED, FAILED, UNCERTAIN, CANCELLED. DRAFT, PENDING_APPROVAL ve APPROVED içerik kaydındadır (`draft`, `submitted`, `approved`). Defterin mevcut durum adları değişmedi.

## Yinelemeyi önleme

| Durum | Davranış |
|---|---|
| Çift tıklama, sekmeyi kapatma | Tek iş; sunucuda sürer |
| İkinci çalışan | Defterde tek hak; ikincisi göndermez |
| Çalışan öldü, yayın çağrısı yapılmadı | Kira dolunca yeniden sıraya (en çok 3) |
| Çalışan öldü, çağrı yapılmış olabilir | UNCERTAIN |
| Kapsayıcı hazır, yayın kesin reddedildi | FAILED; kullanıcı yeniden gönderebilir |
| Zaman aşımı, 5xx, kimliksiz yanıt | UNCERTAIN; otomatik deneme yok |
| Kimlik alındı, gönderi okunamadı | UNCERTAIN (`verification_pending`) |

## Belirsizi çözme

"Platformda denetle" yalnız okur. Aynı metinli tek gönderi bulunursa PUBLISHED. Instagram ve Threads'te kapsayıcı 10 dakika sonra hâlâ yayınlanmamışsa FAILED. Facebook'ta yayınlanmadığı kanıtlanamaz; UNCERTAIN kalır ve yeniden gönderilmez.
