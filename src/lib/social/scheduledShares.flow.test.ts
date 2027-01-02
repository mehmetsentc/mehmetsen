import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Plan → değiştir → iptal → zamanı gelince BİR kez alınır. Bellekte veri tabanı; platforma istek yok. */
const h = vi.hoisted(() => ({ docs: new Map<string, Record<string, unknown>>() }))
vi.mock('server-only', () => ({}))
vi.mock('./accounts/audit', () => ({ writeSocialAudit: async () => undefined }))
vi.mock('@/lib/firebase/admin', () => {
  const snap = (id: string) => ({ id, exists: h.docs.has(id), data: () => structuredClone(h.docs.get(id)) })
  const ref = (id: string) => ({ id, get: async () => snap(id) })
  const query = (fs: Array<(d: Record<string, unknown>) => boolean>, max = 1e9) => ({
    where: (k: string, op: string, v: number | string) => query([...fs, (d) => (op === '==' ? d[k] === v : d[k] != null && (d[k] as number) <= (v as number))], max),
    orderBy: () => query(fs, max),
    limit: (n: number) => query(fs, n),
    get: async () => ({ docs: [...h.docs].filter(([, d]) => fs.every((f) => f(d))).slice(0, max).map(([id]) => snap(id)) }),
  })
  let chain: Promise<unknown> = Promise.resolve()
  const tx = {
    get: async (r: { id: string }) => snap(r.id),
    set: (r: { id: string }, d: Record<string, unknown>) => void h.docs.set(r.id, structuredClone(d)),
    update: (r: { id: string }, d: Record<string, unknown>) => void h.docs.set(r.id, { ...h.docs.get(r.id), ...structuredClone(d) }),
  }
  const db = {
    collection: () => ({ doc: ref, ...query([]) }),
    runTransaction: (fn: (t: typeof tx) => Promise<unknown>) => (chain = chain.then(() => fn(tx), () => fn(tx))),
  }
  return { getAdminFirestore: () => db }
})

import { claimDueJobs } from './automation/jobs'
import { istanbulToEpoch } from './scheduledShareModel'
import { createScheduledShares, listScheduledShares, updateScheduledShare } from './scheduledShares'

const now = Date.UTC(2027, 0, 2, 9, 0)
const due = istanbulToEpoch('2027-01-02', '15:30')!
const plan = (dueAt: number, at = now) =>
  createScheduledShares({ uid: 'u1', newsId: 'n1', newsTitle: 'Haber', mode: 'post', dueAt, targets: [{ platform: 'instagram', accountId: 'a1', accountName: 'A' }], now: at })

describe('planlı paylaşım akışı', () => {
  beforeEach(() => h.docs.clear())

  it('İstanbul saati UTC olarak saklanır; yeniden okununca plan durur', async () => {
    const { created } = await plan(due)
    expect(new Date(due).toISOString()).toBe('2027-01-02T12:30:00.000Z')
    expect(await listScheduledShares()).toMatchObject([{ id: created[0], status: 'queued', scheduledAt: due }])
  })
  it('geçmiş tarih ne planlanır ne de değişiklikte kabul edilir', async () => {
    await expect(plan(now - 60_000)).rejects.toThrow()
    const { created } = await plan(due)
    expect(await updateScheduledShare('u1', created[0]!, { dueAt: now - 1 }, now)).toMatchObject({ ok: false })
    expect((await listScheduledShares())[0]!.scheduledAt).toBe(due)
  })
  it('aynı plan iki kez kaydedilirse tek iş kalır, saati güncellenir', async () => {
    await plan(due)
    expect(await plan(due + 3_600_000)).toMatchObject({ created: [], updated: ['plan__n1__a1__post'] })
    expect(await listScheduledShares()).toHaveLength(1)
  })
  it('telefon kapalıyken de zamanı gelince alınır; iki çalışandan yalnız biri alır', async () => {
    await plan(due)
    expect(await claimDueJobs(due - 1, 5)).toHaveLength(0)
    const [a, b] = await Promise.all([claimDueJobs(due + 1, 5), claimDueJobs(due + 1, 5)])
    expect(a!.length + b!.length).toBe(1)
    expect(await plan(due + 3_600_000, due + 2)).toMatchObject({ rejected: [{ reason: 'Şu an gönderiliyor' }] })
  })
  it('iptal edilen plan zamanı gelince çalışmaz', async () => {
    const { created } = await plan(due)
    expect(await updateScheduledShare('u1', created[0]!, { cancel: true }, now)).toEqual({ ok: true })
    expect(await claimDueJobs(due + 1, 5)).toHaveLength(0)
  })
})
