# Eski hesapların workspace'e bağlanması — Faz 02

Motor: `src/lib/social/workspace/migration.ts` + `legacyClassification.ts`. CLI: `scripts/social-workspace-migration.mts`. Test: `migration.test.ts`, `legacyAndRbac.test.ts`.

## Kurallar

- **workspaceId eksik diye NaHaber varsayılmaz.** Her hesap kanıta göre sınıflandırılır:
  - `ownership.central === true` → `ws_nahaber`
  - 81 il listesindeki `citySlug` → `ws_nahaber`
  - `publisherId` → `ws_pub_<id>`
  - `ownerUid` → `ws_usr_<uid>`
  - Kanıt yoksa, birden fazla sahip türü varsa, il bilinmiyorsa ya da workspaceId çelişkiliyse → **karantina**. Karantinadaki kayda yazılmaz.
- **Marka kanıtı:** Kurumsal sınıflanan hesabın adında NaHaber markası yoksa sahip teyidi istenir. Apply, `--owner-confirmed=id1,id2` olmadan bu hesaplara yazmaz.
- **Yazılan alanlar:** Yalnız üst düzey `workspaceId` ve `workspaceMigration {runId, at, by, evidence}` yazılır. `ownership` değişmez, tokenlar okunmaz, yeniden yetkilendirme gerekmez.
- **Güvenli çalıştırma:** Her kayıt ayrı transaction'da yeniden sınıflanır. Plandan sonra değişmiş kayıt atlanır. Tekrar çalıştırmak aynı sonucu verir (idempotent), yarıda kalan çalıştırma kaldığı yerden sürer.

## Modlar

| Mod | Yazar mı | Not |
|---|---|---|
| inventory / dry-run / validate | hayır | Alan maskesiyle okur; `--out=plan.md` |
| apply | evet | `--run=mig_x --confirm=mig_x`; production'da ayrıca `SOCIAL_WORKSPACE_MIGRATION_APPLY=1` ve `--backup-verified=<ad>` |
| verify | hayır | Yazılan her kaydın sınıfıyla uyumu |
| rollback | evet | Yalnız verilen runId'nin yazdığı alanları siler |

## Durum

- Canlı dry run: 65/65 kanıtla `ws_nahaber`, karantina 0, teyit isteyen 6 → [MIGRATION_DRY_RUN.md](MIGRATION_DRY_RUN.md).
- **Production Apply yapılmadı.** Ön koşullar:
  1. Proje sahibinin ayrı onayı.
  2. Doğrulanmış yedek ([FIRESTORE_BACKUP_PLAN.md](FIRESTORE_BACKUP_PLAN.md)).
  3. 6 hesabın sahiplik teyidi.
- Not: Apply yapılmasa da sistem doğru çalışır. Çalışma alanı, `ownership` alanından çalışma anında türetilir (`effectiveWorkspaceId`). Apply yalnız sorgu ve indeks kolaylığı ile denetim izi sağlar.
