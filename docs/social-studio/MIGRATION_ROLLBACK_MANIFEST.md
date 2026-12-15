# Göç geri alma manifesti — Faz 03

Ücretli yedek olmadan hesap → çalışma alanı göçünü geri alınabilir kılar. Kod: `src/lib/social/workspace/migrationManifest.ts`, komut: `scripts/social-workspace-migration.mts`.

## İçerik

Kayıt kimliği, belge sürümü, sahiplik parmak izi, iki alanın (`workspaceId`, `workspaceMigration`) önceki değeri, yeni değer, koşu kimliği, zaman, proje kimliği, sağlama toplamı. **Token, ad ve izin yoktur.**

## Kurallar

| Kural | Davranış |
|---|---|
| Manifestsiz apply / rollback | Çalışmaz |
| Dosya | AES-256-GCM; anahtar `SOCIAL_MIGRATION_MANIFEST_KEY` (64 hex, site anahtarından ayrı); üzerine yazılmaz |
| Yanlış proje, koşu, sağlama ya da sürüm | Reddedilir |
| Apply | Kayıt başına transaction. Sahiplik ya da alan manifestten sonra değiştiyse yazmaz, çakışma bildirir |
| Yarım kalan koşu | Aynı komut kaldığı yerden devam eder; tekrar yazmaz |
| Verify | Uygulanan, bekleyen ve uyuşmayan kayıtlar; toplam sayı ve sahipliğin değişmediği |
| Rollback | Yalnız bu koşunun yazdığı ve sonradan değişmemiş kayıt. Sonraki geçerli değişikliğin üzerine yazmaz |
| Anahtar yenileme gibi ilgisiz güncelleme | Çakışma sayılmaz, geri almada korunur |

## Emülatör provası (15 Ara 2026) — PASS

65 sentetik hesap, `tests/social-studio-e2e/migration-rehearsal.sh`:

| Adım | Sonuç |
|---|---|
| Manifest | 65 kayıt; dosyada token ya da ad 0 |
| Manifestsiz apply | Reddedildi |
| Apply, 20 kayıtta kesildi | 20 yazıldı, 45 kaldı |
| Devam | 45 yazıldı, 20 atlandı |
| Verify | 65/65, sahiplik değişmedi |
| Tekrar apply | 0 yazma |
| Rollback (1 kayıt sonradan değiştirildi) | 64 geri alındı, 1 çakışma korundu |
| Önce / sonra özeti | Yalnız sonradan değişen kayıt farklı |
| Production hedefi | Bayrak olmadan reddedildi |

## Yedek değildir

Yalnız bu iki alanı geri getirir. Başka alan, koleksiyon ya da silinen belge için işe yaramaz.

**Değerlendirme:** göç yalnız iki üst düzey alan eklediği için bu işlemin geri alınmasına yeterlidir. Proje sahibinin "doğrulanmış yedek olmadan göç yapma" kuralını kendiliğinden kaldırmaz; karar proje sahibinindir. `--backup-verified` kapısı duruyor.
