/** Faz 03 §15 — geri alma manifesti: bellek içi Firestore. Emülatör provası ayrıca CLI ile yapılır. */
import { beforeEach, describe, expect, it } from 'vitest'
import { FakeFirestore } from '../accounts/testing/fakeFirestore'
import { Collections } from '@/lib/firebase/collections'
import { NAHABER_WORKSPACE_ID } from './types'
import { applyManifest, buildManifest, openManifest, rollbackManifest, sealManifest, verifyManifest, type RollbackManifest } from './migrationManifest'

const KEY = 'a'.repeat(64)
const RUN = 'mig_test_0001'
const P = 'demo-nahaber'
const run = { runId: RUN, confirmRunId: RUN, projectId: P }
let db: FakeFirestore
let m: RollbackManifest
const ref = (id: string) => db.collection(Collections.SOCIAL_ACCOUNTS).doc(id)
const get = async (id: string) => (await ref(id).get()).data() as Record<string, unknown>
const GONE = '__delete__'
/** FakeFirestore'da alan silme: işaret konur, sonra temizlenir. */
const rollback = async (man = m) => {
  const r = await rollbackManifest(db, man, { ...run, deleteField: () => GONE })
  for (const [k, d] of db.store) for (const f of Object.keys(d)) if (d[f] === GONE) { delete d[f]; db.store.set(k, d) }
  return r
}

beforeEach(async () => {
  db = new FakeFirestore()
  for (let i = 1; i <= 5; i++)
    await ref(`instagram_${i}`).set({ platform: 'instagram', externalId: String(i), status: 'active', connectionMethod: 'instagram_login', connectedBy: 'staff', displayName: `H${i}`, ownership: { citySlug: 'antalya', publisherId: null }, accessToken: 'ASLA_MANIFESTE_GIRMEZ' })
  await ref('instagram_9').set({ platform: 'instagram', externalId: '9', status: 'active', connectionMethod: 'instagram_login', ownership: {} })
  m = await buildManifest(db, { runId: RUN, projectId: P, ownerConfirmedIds: ['instagram_1', 'instagram_2', 'instagram_3', 'instagram_4', 'instagram_5'] })
})

describe('manifest', () => {
  it('token ve görünen ad taşımaz; karantinadaki kaydı plana almaz; şifreli dosya gidip gelir', () => {
    expect(m.entries.map((e) => e.id)).toEqual(['instagram_1', 'instagram_2', 'instagram_3', 'instagram_4', 'instagram_5'])
    expect(JSON.stringify(m)).not.toMatch(/ASLA_MANIFESTE|accessToken|"H1"/)
    const sealed = sealManifest(m, KEY)
    expect(sealed).not.toContain('instagram_1')
    expect(openManifest(sealed, KEY)).toEqual(m)
  })
  it('yanlış anahtar, oynanmış dosya, yanlış koşu / proje reddedilir', async () => {
    const sealed = sealManifest(m, KEY)
    expect(() => openManifest(sealed, 'b'.repeat(64))).toThrow()
    expect(() => openManifest(sealed, undefined)).toThrow('manifest_key_missing')
    const o = JSON.parse(sealed)
    o.data = Buffer.from('x' + o.data).toString('base64')
    expect(() => openManifest(JSON.stringify(o), KEY)).toThrow('manifest_file_damaged')
    await expect(applyManifest(db, { ...m, entries: m.entries.map((e) => ({ ...e, next: 'ws_baska' })) }, { ...run, actor: 't' })).rejects.toThrow('manifest_checksum')
    await expect(applyManifest(db, m, { ...run, projectId: 'nahaberapp', actor: 't' })).rejects.toThrow('manifest_project_mismatch')
    await expect(applyManifest(db, m, { ...run, confirmRunId: 'mig_baska_01', actor: 't' })).rejects.toThrow('confirm_mismatch')
  })
  it('yarım kalan koşu devam eder; tekrar çalıştırmak yazmaz; verify geçer; sahiplik değişmez', async () => {
    expect(await applyManifest(db, m, { ...run, actor: 't', maxWrites: 2 })).toMatchObject({ written: 2, remaining: 3 })
    expect((await verifyManifest(db, m, run)).pending).toHaveLength(3)
    expect(await applyManifest(db, m, { ...run, actor: 't' })).toMatchObject({ written: 3, already: 2, conflicts: [] })
    expect(await applyManifest(db, m, { ...run, actor: 't' })).toMatchObject({ written: 0, already: 5 })
    expect(await verifyManifest(db, m, run)).toMatchObject({ ok: true, applied: 5, ownershipUnchanged: true, total: 6 })
    expect((await get('instagram_1')).workspaceId).toBe(NAHABER_WORKSPACE_ID)
    expect((await get('instagram_9')).workspaceId).toBeUndefined()
  })
  it('manifestten sonra değişen kayda yazılmaz', async () => {
    await ref('instagram_2').update({ ownership: { citySlug: 'izmir', publisherId: null } })
    await ref('instagram_3').update({ workspaceId: 'ws_test_x' })
    const r = await applyManifest(db, m, { ...run, actor: 't' })
    expect(r.written).toBe(3)
    expect(r.conflicts).toEqual([{ id: 'instagram_2', reason: 'ownership_changed' }, { id: 'instagram_3', reason: 'fields_changed' }])
    expect((await get('instagram_3')).workspaceId).toBe('ws_test_x')
  })
  it('anahtar yenileme gibi ilgisiz güncelleme çakışma sayılmaz ve geri almada korunur', async () => {
    await ref('instagram_1').update({ tokenExpiresAt: 123 })
    expect((await applyManifest(db, m, { ...run, actor: 't' })).conflicts).toEqual([])
    await ref('instagram_1').update({ tokenExpiresAt: 456 })
    await rollback()
    expect((await get('instagram_1')).tokenExpiresAt).toBe(456)
  })
  it('geri alma tam eski hale döndürür; tekrar çalıştırmak zararsızdır', async () => {
    const before = JSON.stringify([...db.store])
    await applyManifest(db, m, { ...run, actor: 't' })
    expect(await rollback()).toMatchObject({ reverted: 5, conflicts: [] })
    expect(JSON.stringify([...db.store])).toBe(before)
    expect(await rollback()).toMatchObject({ reverted: 0, notApplied: 5 })
  })
  it('geri alma, göçten sonraki geçerli değişikliğin üzerine yazmaz', async () => {
    await applyManifest(db, m, { ...run, actor: 't' })
    await ref('instagram_4').update({ workspaceId: 'ws_musteri' })
    await ref('instagram_5').update({ workspaceMigration: { runId: 'mig_sonraki_02' } })
    const r = await rollback()
    expect(r.reverted).toBe(3)
    expect(r.conflicts.map((c) => c.id)).toEqual(['instagram_4', 'instagram_5'])
    expect((await get('instagram_4')).workspaceId).toBe('ws_musteri')
  })
})
