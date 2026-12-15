import { beforeEach, describe, expect, it } from 'vitest'
import { FakeFirestore } from '../accounts/testing/fakeFirestore'
import { Collections } from '@/lib/firebase/collections'
import { applyPlan, dryRun, rollback, verify } from './migration'

let db: FakeFirestore
const put = (id: string, data: Record<string, unknown>) => db.collection(Collections.SOCIAL_ACCOUNTS).doc(id).set({ platform: id.split('_')[0], status: 'active', displayName: `NaHaber ${id}`, ...data })

beforeEach(async () => {
  db = new FakeFirestore()
  await put('facebook_1', { ownership: { central: true, citySlug: null, publisherId: null } })
  await put('instagram_2', { ownership: { citySlug: 'burdur', publisherId: null } })
  await put('instagram_3', { ownership: { citySlug: 'atlantis', publisherId: null } })
  await put('threads_4', { ownership: { citySlug: null, publisherId: 'pub9' } })
})

describe('legacy → workspace migration', () => {
  it('dry-run hiçbir şey yazmaz', async () => {
    const before = db.writes
    const plan = await dryRun(db)
    expect(db.writes).toBe(before)
    expect(plan.summary).toMatchObject({ total: 4, updates: 3, byState: { quarantine: 1 } })
  })

  it('apply onay ister, karantinaya dokunmaz, ownership değişmez, idempotent ve devam ettirilebilir', async () => {
    await expect(applyPlan(db, { runId: 'mig_test01', confirmRunId: 'mig_other', actor: 't' })).rejects.toThrow('confirm_mismatch')
    const first = await applyPlan(db, { runId: 'mig_test01', confirmRunId: 'mig_test01', actor: 't', maxWrites: 1 }, 1)
    expect(first.written).toBe(1)
    const second = await applyPlan(db, { runId: 'mig_test01', confirmRunId: 'mig_test01', actor: 't' }, 2)
    expect(second).toMatchObject({ written: 2, skippedAlreadySet: 1, skippedQuarantine: 1 })
    const third = await applyPlan(db, { runId: 'mig_test01', confirmRunId: 'mig_test01', actor: 't' }, 3)
    expect(third.written).toBe(0)
    const q = (await db.collection(Collections.SOCIAL_ACCOUNTS).doc('instagram_3').get()).data()!
    expect(q.workspaceId).toBeUndefined()
    const c = (await db.collection(Collections.SOCIAL_ACCOUNTS).doc('facebook_1').get()).data()!
    expect(c).toMatchObject({ workspaceId: 'ws_nahaber', ownership: { central: true } })
    expect((await verify(db)).ok).toBe(true)
  })

  it('plan sonrası sahiplik değişirse kayıt atlanır', async () => {
    const orig = db.runTransaction.bind(db)
    let once = false
    db.runTransaction = (async (fn: never) => {
      if (!once) {
        once = true
        await put('facebook_1', { ownership: { citySlug: null, publisherId: 'pubX' } })
      }
      return orig(fn)
    }) as never
    const r = await applyPlan(db, { runId: 'mig_test02', confirmRunId: 'mig_test02', actor: 't' })
    expect(r.changedSincePlan).toBe(1)
  })

  it('markasız kurumsal hesap teyit olmadan yazılmaz', async () => {
    await put('instagram_9', { ownership: { central: true }, displayName: 'Ortak Radyo', username: 'ortakradyo' })
    const r = await applyPlan(db, { runId: 'mig_test04', confirmRunId: 'mig_test04', actor: 't' })
    expect(r.skippedNeedsConfirmation).toBe(1)
    expect((await db.collection(Collections.SOCIAL_ACCOUNTS).doc('instagram_9').get()).data()!.workspaceId).toBeUndefined()
    const r2 = await applyPlan(db, { runId: 'mig_test04', confirmRunId: 'mig_test04', actor: 't', ownerConfirmedIds: ['instagram_9'] })
    expect(r2.written).toBe(1)
  })

  it('rollback yalnız kendi runId kayıtlarını geri alır', async () => {
    await applyPlan(db, { runId: 'mig_test03', confirmRunId: 'mig_test03', actor: 't' })
    const r = await rollback(db, { runId: 'mig_test03', confirmRunId: 'mig_test03' })
    expect(r.reverted).toBe(3)
    expect((await db.collection(Collections.SOCIAL_ACCOUNTS).doc('instagram_2').get()).data()!.workspaceId).toBeNull()
    expect((await dryRun(db)).summary.updates).toBe(3)
  })
})
