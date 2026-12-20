import { beforeEach, describe, expect, it, vi } from 'vitest'

/** Bellekte sahte `reelJobs` koleksiyonu; her okunan belge sayılır (Firestore faturası gibi). */
const store = new Map<string, Record<string, unknown>>()
let reads = 0

type Filter = { op: '>=' | '>'; value: number }
function query(filter: Filter, lim = 1e9) {
  return {
    orderBy: () => ({
      limit: (n: number) => ({
        get: async () => {
          const docs = [...store.entries()]
            .filter(([, d]) => (filter.op === '>=' ? Number(d.startedAt) >= filter.value : Number(d.startedAt) > filter.value))
            .sort((a, b) => Number(b[1].startedAt) - Number(a[1].startedAt))
            .slice(0, Math.min(n, lim))
            .map(([id, d]) => ({ id, data: () => ({ ...d }) }))
          reads += Math.max(1, docs.length)
          return { docs }
        },
      }),
    }),
  }
}

vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => ({
    collection: () => ({
      where: (_f: string, op: '>=' | '>', value: number) => query({ op, value }),
      doc: (id: string) => ({ id }),
    }),
    getAll: async (...refs: Array<{ id: string }>) => {
      reads += refs.length
      return refs.map((r) => ({ id: r.id, exists: store.has(r.id), data: () => ({ ...store.get(r.id) }) }))
    },
  }),
}))

const { recentReelJobRows, __resetRecentReelJobsCache, needsRefresh } = await import('./recentReelJobsCache')

const H = 3600_000
const now0 = 1_800_000_000_000

function seed() {
  store.clear()
  for (let i = 0; i < 120; i++) store.set(`done_${i}`, { status: 'done', startedAt: now0 - (i + 1) * 10 * 60_000, finishedAt: now0 - (i + 1) * 10 * 60_000 + 60_000, by: 'u1' })
  store.set('run_1', { status: 'running', startedAt: now0 - 5 * 60_000, by: 'u1' })
  store.set('old', { status: 'done', startedAt: now0 - 30 * H, finishedAt: now0 - 30 * H, by: 'u1' })
}

describe('recentReelJobRows', () => {
  beforeEach(() => {
    __resetRecentReelJobsCache()
    seed()
    reads = 0
    delete process.env.REEL_JOBS_RECENT_CACHE
  })

  it('ilk istek tam sorgu ile aynı sonucu verir', async () => {
    const rows = await recentReelJobRows(now0)
    expect(rows.map((r) => r.id)).toEqual([...store.entries()].filter(([, d]) => Number(d.startedAt) >= now0 - 24 * H).sort((a, b) => Number(b[1].startedAt) - Number(a[1].startedAt)).slice(0, 150).map(([id]) => id))
    expect(rows.some((r) => r.id === 'old')).toBe(false)
  })

  it('sonraki yoklamalar yalnız yeni ve süren işleri okur, sonuç güncel kalır', async () => {
    await recentReelJobRows(now0)
    const fullReads = reads
    reads = 0
    // süren iş bitti, yeni bir iş geldi
    store.set('run_1', { ...store.get('run_1'), status: 'done', finishedAt: now0 + 20_000 })
    store.set('new_1', { status: 'running', startedAt: now0 + 10_000, by: 'u1' })
    const rows = await recentReelJobRows(now0 + 30_000)
    expect(reads).toBeLessThan(10)
    expect(fullReads).toBeGreaterThan(100)
    expect(rows[0]!.id).toBe('new_1')
    expect(rows.find((r) => r.id === 'run_1')!.data.status).toBe('done')
    expect(rows.length).toBe(122)
  })

  it('daha yeni bir işten sonra yazılan iş de görünür', async () => {
    store.set('yeni', { status: 'running', startedAt: now0, by: 'u1' })
    await recentReelJobRows(now0)
    store.set('gec_yazilan', { status: 'running', startedAt: now0 - 2_000, by: 'u1' })
    expect((await recentReelJobRows(now0 + 3_000)).some((r) => r.id === 'gec_yazilan')).toBe(true)
  })

  it('10 dakikada bir yeniden tam sorgu yapar', async () => {
    await recentReelJobRows(now0)
    reads = 0
    await recentReelJobRows(now0 + 11 * 60_000)
    expect(reads).toBeGreaterThan(100)
  })

  it('REEL_JOBS_RECENT_CACHE=0 her istekte tam sorgu', async () => {
    process.env.REEL_JOBS_RECENT_CACHE = '0'
    await recentReelJobRows(now0)
    reads = 0
    await recentReelJobRows(now0 + 1000)
    expect(reads).toBeGreaterThan(100)
  })

  it('needsRefresh: bitmemiş ya da yeni bitmiş iş yeniden okunur', () => {
    expect(needsRefresh({ status: 'running' }, now0)).toBe(true)
    expect(needsRefresh({ status: 'queued' }, now0)).toBe(true)
    expect(needsRefresh({ status: 'done', finishedAt: now0 - 60_000 }, now0)).toBe(true)
    expect(needsRefresh({ status: 'done', finishedAt: now0 - 10 * 60_000 }, now0)).toBe(false)
    expect(needsRefresh({ status: 'failed' }, now0)).toBe(true)
  })
})
