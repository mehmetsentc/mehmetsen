/**
 * Faz 02 — sentetik çok kiracı yük testi (bellek içi FakeFirestore; gerçek veri yok).
 * Ölçek: workspace/hesap = 1/65, 10/500, 100/5000, 1000/50000. Her workspace 3 üye.
 * Ölçülen: istek başına doküman okuması (maliyetin belirleyicisi) ve süre.
 *   npx tsx scripts/bench/social-workspace-bench.mts
 */
import { FakeFirestore } from '../../src/lib/social/accounts/testing/fakeFirestore'
import { Collections } from '../../src/lib/firebase/collections'
import { authorizeCore } from '../../src/lib/social/workspace/authorize'
import { resolveWorkspaceRoles } from '../../src/lib/social/workspace/membership'
import { planFrom } from '../../src/lib/social/workspace/migration'
import { membershipDocId } from '../../src/lib/social/workspace/types'

const SCALES: Array<[number, number]> = [[1, 65], [10, 500], [100, 5000], [1000, 50000]]
const T = 1_800_000_000_000
const rows: string[] = []
for (const [W, A] of SCALES) {
  const db = new FakeFirestore()
  for (let w = 0; w < W; w++) {
    const id = `ws_bench${w}`
    db.store.set(`${Collections.SOCIAL_WORKSPACES}/${id}`, { name: id, kind: 'agency', status: 'active', isTest: true, createdAt: T, updatedAt: T, expiresAt: null, settings: {} })
    for (const [i, role] of (['WORKSPACE_OWNER', 'SOCIAL_MEDIA_MANAGER', 'VIEWER'] as const).entries())
      db.store.set(`${Collections.SOCIAL_WORKSPACE_MEMBERS}/${membershipDocId(id, `u${w}_${i}`)}`, { workspaceId: id, uid: `u${w}_${i}`, role, status: 'active', createdAt: T, updatedAt: T, expiresAt: null })
  }
  const accounts: Array<{ id: string; data: Record<string, unknown> }> = []
  for (let a = 0; a < A; a++) {
    const data = { platform: 'instagram', status: 'active', displayName: `Hesap ${a}`, ownership: { citySlug: null, publisherId: null, workspaceId: `ws_bench${a % W}` } }
    db.store.set(`${Collections.SOCIAL_ACCOUNTS}/instagram_${a}`, data)
    accounts.push({ id: `instagram_${a}`, data })
  }
  const probe = `ws_bench${W - 1}`
  let r0 = db.reads
  let t0 = performance.now()
  const N = 200
  for (let i = 0; i < N; i++) await authorizeCore(db, `u${W - 1}_1`, probe, 'content:publish', T)
  const authMs = (performance.now() - t0) / N
  const authReads = (db.reads - r0) / N
  r0 = db.reads
  t0 = performance.now()
  for (let i = 0; i < N; i++) await resolveWorkspaceRoles(db, `u${W - 1}_1`, T)
  const rolesMs = (performance.now() - t0) / N
  const rolesReads = (db.reads - r0) / N
  r0 = db.reads
  t0 = performance.now()
  const snap = await db.collection(Collections.SOCIAL_ACCOUNTS).where('ownership.workspaceId', '==', probe).limit(500).get()
  const listMs = performance.now() - t0
  const listDocs = snap.docs.length
  t0 = performance.now()
  const plan = planFrom(accounts)
  const planMs = performance.now() - t0
  // Cross-tenant check at scale: a member of ws 0 never authorises on the probe workspace.
  const leak = W > 1 ? (await authorizeCore(db, 'u0_0', probe, 'workspace:view', T)).ok : false
  rows.push(`| ${W} / ${A} | ${authReads.toFixed(1)} (query) + get | ${authMs.toFixed(3)} | ${rolesMs.toFixed(3)} | ${listDocs} | ${listMs.toFixed(1)} | ${planMs.toFixed(1)} (${plan.summary.total}) | ${leak ? 'SIZINTI' : 'yok'} |`)
}
console.log('| Workspace / Hesap | authorizeCore sorgu okuması | authorize ms | rol çözümü ms | Alan hesap listesi (doc) | liste ms | sınıflandırma ms (kayıt) | Çapraz erişim |')
console.log('|---|---|---|---|---|---|---|---|')
for (const r of rows) console.log(r)
