/**
 * Faz 02 — eski sosyal hesapları çalışma alanına bağlama aracı.
 *
 *   npx tsx scripts/social-workspace-migration.mts inventory --target=emulator
 *   npx tsx scripts/social-workspace-migration.mts dry-run   --target=emulator|production [--out=plan.md]
 *   npx tsx scripts/social-workspace-migration.mts validate  --target=…
 *   npx tsx scripts/social-workspace-migration.mts manifest  --target=… --run=mig_xxx --manifest=dosya [--owner-confirmed=id1,id2]
 *   npx tsx scripts/social-workspace-migration.mts apply     --target=… --run=mig_xxx --confirm=mig_xxx --manifest=dosya [--max=10]
 *   npx tsx scripts/social-workspace-migration.mts verify    --target=… --run=mig_xxx --manifest=dosya
 *   npx tsx scripts/social-workspace-migration.mts rollback  --target=… --run=mig_xxx --confirm=mig_xxx --manifest=dosya
 *
 * Güvenlik:
 *   - Manifest şifrelidir (SOCIAL_MIGRATION_MANIFEST_KEY, 64 hex; site anahtarından ayrı). Manifest
 *     olmadan apply ve rollback çalışmaz. Manifest tam veritabanı yedeği DEĞİLDİR.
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
  const mf = await import('../src/lib/social/workspace/migrationManifest')
  const { readFileSync, writeFileSync, existsSync } = await import('node:fs')
  const db = getAdminFirestore()
  const projectId = String((db as unknown as { projectId?: string }).projectId || process.env.GCLOUD_PROJECT || '')
  const key = process.env.SOCIAL_MIGRATION_MANIFEST_KEY
  const runId = arg('run') ?? ''
  const file = () => {
    const f = arg('manifest')
    if (!f) throw new Error('--manifest=<dosya> zorunlu')
    return f
  }
  const run = () => ({ runId, confirmRunId: arg('confirm') ?? '', projectId })
  const print = (v: unknown) => console.log(JSON.stringify(v, null, 2))
  switch (mode) {
    case 'inventory':
    case 'dry-run':
    case 'validate': {
      const plan = await m.dryRun(db)
      console.log(JSON.stringify(plan.summary, null, 2))
      const out = arg('out')
      if (out) {
        writeFileSync(out, m.planToMarkdown(plan.rows))
        console.log(`plan → ${out}`)
      }
      break
    }
    case 'manifest': {
      const f = file()
      if (existsSync(f)) throw new Error('manifest dosyası zaten var; üzerine yazılmaz')
      const man = await mf.buildManifest(db, { runId, projectId, ownerConfirmedIds: (arg('owner-confirmed') ?? '').split(',').filter(Boolean) })
      writeFileSync(f, mf.sealManifest(man, key), { mode: 0o600, flag: 'wx' })
      // Geri okunur: açılamayan manifestle göçe başlanmaz.
      mf.assertManifest(mf.openManifest(readFileSync(f, 'utf8'), key), { runId, projectId })
      print({ runId, projectId, entries: man.entries.length, total: man.inventory.total, checksum: man.checksum })
      break
    }
    case 'apply': {
      const max = arg('max')
      print(await mf.applyManifest(db, mf.openManifest(readFileSync(file(), 'utf8'), key), { ...run(), actor: 'cli', maxWrites: max ? Number(max) : undefined }))
      break
    }
    case 'verify': {
      const r = await mf.verifyManifest(db, mf.openManifest(readFileSync(file(), 'utf8'), key), { runId, projectId })
      print(r)
      if (!r.ok) process.exitCode = 2
      break
    }
    case 'rollback':
      print(await mf.rollbackManifest(db, mf.openManifest(readFileSync(file(), 'utf8'), key), { ...run(), deleteField: () => FieldValue.delete() }))
      break
    default:
      throw new Error('mod: inventory | dry-run | validate | manifest | apply | verify | rollback')
  }
}

main().catch((e) => {
  console.error('HATA:', e instanceof Error ? e.message : e)
  process.exit(1)
})
