/** Faz 03 §13 — Genel Bakış tek sorgu + önbellek. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
const h = vi.hoisted(() => ({ docs: [] as Array<Record<string, unknown>>, reads: 0 }))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => ({
    collection: () => {
      let since = 0
      let cap = 0
      const q = {
        where: (_f: string, _o: string, v: number) => ((since = v), q),
        orderBy: () => q,
        select: () => q,
        limit: (n: number) => ((cap = n), q),
        get: async () => {
          const d = h.docs.filter((r) => (r.updatedAt as number) >= since).sort((a, b) => (b.updatedAt as number) - (a.updatedAt as number)).slice(0, cap)
          h.reads += d.length
          return { docs: d.map((x) => ({ data: () => x })), size: d.length }
        },
      }
      return q
    },
  }),
}))
import { publishOverviewStats, publishWindowStats, resetOverviewCache } from './publishStats'

const NOW = 1_800_000_000_000
const H = 3_600_000
const rec = (hoursAgo: number, status = 'published') => ({ status, platform: 'instagram', updatedAt: NOW - hoursAgo * H })
beforeEach(() => {
  h.docs = [rec(1), rec(5, 'failed'), rec(30), rec(160), rec(200)]
  h.reads = 0
  resetOverviewCache()
})
describe('publishOverviewStats', () => {
  it('eski iki sorguyla aynı sayıları verir, daha az okur', async () => {
    const day = await publishWindowStats(NOW, 24)
    const week = await publishWindowStats(NOW, 168)
    const before = h.reads
    h.reads = 0
    const r = await publishOverviewStats(NOW)
    expect(r.day).toEqual(day)
    expect(r.week).toEqual(week)
    expect([before, h.reads]).toEqual([6, 4])
  })
  it('60 sn içinde yeniden okumaz, sonra okur', async () => {
    await publishOverviewStats(NOW)
    h.reads = 0
    await publishOverviewStats(NOW + 59_000)
    expect(h.reads).toBe(0)
    await publishOverviewStats(NOW + 61_000)
    expect(h.reads).toBeGreaterThan(0)
  })
  it('sınır: kesilen pencere işaretlenir; tamamı görülen gün işaretlenmez', async () => {
    const r = await publishOverviewStats(NOW, 3)
    expect([r.day.capped, r.week.capped]).toEqual([false, true])
    resetOverviewCache()
    const t = await publishOverviewStats(NOW, 2)
    expect(t.day.capped).toBe(true)
  })
})
