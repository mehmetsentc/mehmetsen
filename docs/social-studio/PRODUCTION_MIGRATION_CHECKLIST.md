# Production göç kontrol listesi

**Durum: UYGULANMADI. Ayrı onay gerekir.** Göç yapılmadan sistem çalışır; alan `ownership`'ten türetilir.

## Önce
- [ ] Proje sahibinin yazılı onayı; manifestin yedek yerine kabul edilip edilmediği açıkça yazılı
- [ ] Canlı `inventory` ve `dry-run`: 65 kayıt, karantina 0
- [ ] 6 hesabın teyidi (`--owner-confirmed`, D-024)
- [ ] Manifest anahtarı üretildi, proje sahibinde saklanıyor
- [ ] `manifest` komutu; dosya iki ayrı yerde; Git'e eklenmedi
- [ ] Otomasyon turunun dışında bir zaman

## Sırasında
- [ ] `apply --max=1` → `verify` → panelde o hesap normal
- [ ] `apply --max=10` → `verify`
- [ ] Kalanı → `verify`: `ok:true`, `ownershipUnchanged:true`
- [ ] Çakışma varsa dur ve incele

## Sonra
- [ ] 65 hesap / 65 hazır; bir otomasyon turu normal
- [ ] Sorun varsa `rollback`; çakışma listesi elle incelenir
- [ ] Manifest 90 gün saklanır

## Komutlar (onaydan sonra)

`manifest` → `apply` → `verify` → gerekirse `rollback`. Production yazımı `SOCIAL_WORKSPACE_MIGRATION_APPLY=1` ve `--backup-verified` ister. Parametreler `scripts/social-workspace-migration.mts` başlığındadır.
