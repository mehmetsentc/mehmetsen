# İşçi (worker) izolasyonu — Faz 02

## Kontroller

| Yer | Kontrol | Uyuşmazlıkta |
|---|---|---|
| `automation/worker.ts → processJob` | `workerTargetCheck` (iş, kural ve hesap alanı) | İş `cancelled` olur (`workspace_mismatch` / `workspace_unknown`), token çözülmez |
| `scheduledShares.ts → scheduledWorkspaceGate` | Hedef alan + workspace hesabında çalışma anında kullanıcının `canPublishToAccount` yetkisi | `member_no_access` ile iptal (üyelik kaldırılmışsa planlı iş yayınlanmaz) |
| Token çözümü (`resolvePublishTarget`) | Yalnız kontrollerden sonra | — |

## Kurallar

- Hesabın alanı `effectiveWorkspaceId` ile türetilir: `ownership` kanıtı ya da `workspaceId`.
- Kuralın sahiplik alanı hesabın alanından farklıysa iş çalışmaz. Sahipsiz kural bir müşteri hesabını hedeflerse de çalışmaz.
- Belirsiz yayın otomatik tekrar gönderilmez (mevcut defter kuralı, değişmedi).
- **Mevcut 65 hesaba etkisi:** Hepsi `ws_nahaber`'e çözülüyor ([dry run](MIGRATION_DRY_RUN.md)). Kurumsal ve il kuralları aynı alanda kaldığı için hiçbir iş iptal edilmez. Test T21 bunu da doğrular (il kuralı + il hesabı → izin).

## Testler

`crossTenant.test.ts` T04 ve T21.
