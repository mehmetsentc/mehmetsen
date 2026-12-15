/**
 * Faz 02 — eski sosyal hesapları çalışma alanına bağlama aracı.
 *
 *   npx tsx scripts/social-workspace-migration.mts inventory --target=emulator
 *   npx tsx scripts/social-workspace-migration.mts dry-run   --target=emulator|production [--out=plan.md]
 *   npx tsx scripts/social-workspace-migration.mts validate  --target=…
 *   npx tsx scripts/social-workspace-migration.mts apply     --target=… --run=mig_xxx --confirm=mig_xxx [--max=10] [--owner-confirmed=id1,id2]
 *   npx tsx scripts/social-workspace-migration.mts verify    --target=…
 *   npx tsx scripts/social-workspace-migration.mts rollback  --target=… --run=mig_xxx --confirm=mig_xxx
 *
 * Güvenlik:
 *   - inventory / dry-run / validate / verify: yalnız okur, alan maskesiyle (token alanı okunmaz).
 *   - apply / rollback production'da ayrıca SOCIAL_WORKSPACE_MIGRATION_APPLY=1 ve
 *     --backup-verified=<yedek-adı> ister. Proje sahibinin onayı olmadan çalıştırılmaz.
 *   - Yalnız üst düzey `workspaceId` + `workspaceMigration` yazılır; `ownership` değişmez,
 *     karantinadaki kayıtlara dokunulmaz, hiçbir hesap yeniden yetkilendirme gerektirmez.
 */
const arg = (n: string) => process.argv.find((a) => a.startsWith(`--${n}=`))?.slice(n.length + 3) ?? null
const mode = process.argv[2]

async function main() {
  const target = arg('target')
  if (target !== 'emulator' && target !== 'production') throw new Error('--target=emulator|production zorunlu')
  if (target === 'emulator' && !process.env.FIRESTORE_EMULATOR_HOST) throw new Error('FIRESTORE_EMULATOR_HOST tanımlı değil')
  const writes = mode === 'apply' || mode === 'rollback'
  if (writes && target === 'production') {
    if (process.env.SOCIAL_WORKSPACE_MIGRATION_APPLY !== '1') throw new Error('production yazımı kapalı (SOCIAL_WORKSPACE_MIGRATION_APPLY=1 gerekir)')
    if (!arg('backup-verified')) throw new Error('--backup-verified=<yedek-adı> zorunlu (doğrulanmış yedek olmadan migration yok)')
  }
  const { getAdminFirestore } = await import('../src/lib/firebase/admin')
  const { FieldValue } = await import('firebase-admin/firestore')
  const m = await import('../src/lib/social/workspace/migration')
  m.setDeleteSentinel(() => FieldValue.delete())
  const db = getAdminFirestore()
  switch (mode) {
    case 'inventory':
    case 'dry-run':
    case 'validate': {
      const plan = await m.dryRun(db)
      console.log(JSON.stringify(plan.summary, null, 2))
      const out = arg('out')
      if (out) {
        const { writeFileSync } = await import('node:fs')
        writeFileSync(out, m.planToMarkdown(plan.rows))
        console.log(`plan → ${out}`)
      }
      break
    }
    case 'apply': {
      const runId = arg('run') ?? ''
      const max = arg('max')
      console.log(JSON.stringify(await m.applyPlan(db, { runId, confirmRunId: arg('confirm') ?? '', actor: 'cli', maxWrites: max ? Number(max) : undefined, ownerConfirmedIds: (arg('owner-confirmed') ?? '').split(',').filter(Boolean) }), null, 2))
      break
    }
    case 'verify':
      console.log(JSON.stringify(await m.verify(db), null, 2))
      break
    case 'rollback':
      console.log(JSON.stringify(await m.rollback(db, { runId: arg('run') ?? '', confirmRunId: arg('confirm') ?? '' }), null, 2))
      break
    default:
      throw new Error('mod: inventory | dry-run | validate | apply | verify | rollback')
  }
}

main().catch((e) => {
  console.error('HATA:', e instanceof Error ? e.message : e)
  process.exit(1)
})
