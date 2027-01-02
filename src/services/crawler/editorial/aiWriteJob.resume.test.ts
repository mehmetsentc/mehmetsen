import { beforeEach, describe, expect, it, vi } from 'vitest'

// ── bellek içi Firestore (yalnız kullanılan uçlar) ──
const store = new Map<string, Record<string, unknown>>()
const afterQueue: Array<() => unknown> = []
const written: string[] = []
let onWrite: ((id: string) => void | Promise<void>) | null = null

const docRef = (id: string) => ({
  id,
  get: async () => ({ exists: store.has(id), id, data: () => (store.has(id) ? { ...store.get(id) } : undefined) }),
  set: async (v: Record<string, unknown>, o?: { merge?: boolean }) =>
    void store.set(id, o?.merge ? { ...(store.get(id) ?? {}), ...v } : { ...v }),
})
let lock: Promise<unknown> = Promise.resolve()
const db = {
  collection: () => ({
    doc: docRef,
    where: (f: string, _op: string, min: number) => ({
      limit: () => ({
        get: async () => ({
          docs: [...store.entries()].filter(([, d]) => Number(d[f]) >= min).map(([id, d]) => ({ id, data: () => ({ ...d }) })),
        }),
      }),
    }),
  }),
  runTransaction<T>(fn: (tx: unknown) => Promise<T>): Promise<T> {
    const tx = {
      get: (r: ReturnType<typeof docRef>) => r.get(),
      set: (r: ReturnType<typeof docRef>, v: Record<string, unknown>) => void store.set(r.id, { ...v }),
      update: (r: ReturnType<typeof docRef>, v: Record<string, unknown>) => void store.set(r.id, { ...store.get(r.id), ...v }),
    }
    const p = lock.then(() => fn(tx))
    lock = p.catch(() => undefined)
    return p
  },
}

vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => db }))
vi.mock('next/server', () => ({ after: (fn: () => unknown) => void afterQueue.push(fn) }))
vi.mock('@/lib/jobs/jobContext', () => ({ runInJob: (_id: string, fn: () => unknown) => fn() }))
vi.mock('@/services/crawler/store/drizzle', () => ({
  DrizzleCrawlerStore: class {
    getRawArticle = async (id: string) => ({ id, title: `Başlık ${id}` })
  },
}))
vi.mock('./aiPublish', () => ({
  publishRawArticlesWithAi: async (o: { ids: string[]; shouldStop?: () => boolean; onItem: (i: unknown) => Promise<void> }) => {
    for (const id of o.ids) {
      if (o.shouldStop?.()) break
      written.push(id)
      await onWrite?.(id)
      await o.onItem({ rawArticleId: id, outcome: 'draft', newsId: `n_${id}`, editPath: `/admin/news/n_${id}/edit` })
    }
    return { requested: o.ids.length }
  },
}))

const jobs = await import('./aiWriteJob')
const { trackedFrom } = await import('@/lib/reels/jobTracker')
const JOB = 'aiwrite_test01'
const now = () => Date.now()
const drain = async () => {
  while (afterQueue.length) await afterQueue.shift()!()
}
const dead = (over: Record<string, unknown> = {}) => ({
  status: 'running',
  startedAt: now() - 120_000,
  heartbeatAt: now() - 90_000,
  argsJson: JSON.stringify({ ids: ['a', 'b', 'c'] }),
  progressJson: JSON.stringify({ total: 3, items: [{ id: 'a', title: 'A', ok: true, note: null, href: null }] }),
  runId: 'eski',
  ...over,
})
const items = () => (JSON.parse(String(store.get(JOB)!.progressJson)) as { items: Array<{ id: string }> }).items.map((i) => i.id)

beforeEach(() => {
  store.clear()
  afterQueue.length = 0
  written.length = 0
  onWrite = null
})

describe('AI yazımı yarıda kalırsa', () => {
  it('yalnız bitmemiş haberler yazılır, iş tamamlanır', async () => {
    store.set(JOB, dead())
    expect(await jobs.resumeAiWriteJobIfDead(JOB, store.get(JOB)!)).toBe(true)
    await drain()
    expect(written).toEqual(['b', 'c'])
    expect(items()).toEqual(['a', 'b', 'c'])
    expect(store.get(JOB)).toMatchObject({ status: 'done', resumes: 1 })
  })

  it('aynı anda iki sorgu gelirse işi yalnız biri devralır', async () => {
    store.set(JOB, dead())
    const d = { ...store.get(JOB)! }
    const r = await Promise.all([jobs.resumeAiWriteJobIfDead(JOB, d), jobs.resumeAiWriteJobIfDead(JOB, d)])
    expect(r.filter(Boolean)).toHaveLength(1)
    await drain()
    expect(written).toEqual(['b', 'c'])
  })

  it.each([
    ['canlı iş', { heartbeatAt: Date.now() }],
    ['bitmiş iş', { status: 'done' }],
    ['eski sürümün işi (sinyalsiz)', { heartbeatAt: null }],
    ['3 kez devralınmış iş', { resumes: 3 }],
    ['süresi dolmuş iş', { startedAt: Date.now() - 690_000 }],
    ['girdisi olmayan iş', { argsJson: null }],
  ])('%s devralınmaz', async (_ad, over) => {
    store.set(JOB, dead(over))
    expect(await jobs.resumeAiWriteJobIfDead(JOB, store.get(JOB)!)).toBe(false)
    expect(await jobs.sweepDeadAiWriteJobs()).toEqual([])
    expect(written).toEqual([])
  })

  it('video işine dokunulmaz', async () => {
    store.set('build_n1', dead())
    expect(await jobs.resumeAiWriteJobIfDead('build_n1', store.get('build_n1')!)).toBe(false)
  })

  it('panel kapalıysa cron tamamlar', async () => {
    store.set(JOB, dead())
    expect(await jobs.sweepDeadAiWriteJobs()).toEqual([JOB])
    expect(store.get(JOB)!.status).toBe('done')
  })

  it('iş başka sürece geçerse eski süreç durur ve kaydı kapatmaz', async () => {
    const s = { getRawArticle: async (id: string) => ({ id, title: id }) } as never
    const v = await jobs.startAiWriteJob({ store: s, ids: ['x', 'y', 'z'], by: 'u' })
    expect(store.get(v.jobId)).toMatchObject({ status: 'running', argsJson: JSON.stringify({ ids: ['x', 'y', 'z'] }) })
    expect(store.get(v.jobId)!.heartbeatAt).toBeTruthy()
    onWrite = (id) => {
      if (id === 'x') store.set(v.jobId, { ...store.get(v.jobId), runId: 'yeni' })
    }
    await drain()
    expect(written).toEqual(['x'])
    expect(store.get(v.jobId)).toMatchObject({ status: 'running', runId: 'yeni' })
  })

  it('kesintisiz yazım eskisi gibi biter', async () => {
    const s = { getRawArticle: async (id: string) => ({ id, title: id }) } as never
    const v = await jobs.startAiWriteJob({ store: s, ids: ['x', 'y', 'x'], by: 'u' })
    await drain()
    expect(written).toEqual(['x', 'y'])
    expect(store.get(v.jobId)!.status).toBe('done')
  })

  it('panel: 3 dakika susan iş yarıda kaldı görünür, sinyal veren iş sürer', () => {
    const t = now()
    const d = { status: 'running', startedAt: t - 300_000 }
    expect(trackedFrom(JOB, { ...d, heartbeatAt: t - 200_000 }, t, 840_000)).toMatchObject({ status: 'failed', error: expect.stringContaining('yarıda kaldı') })
    expect(trackedFrom(JOB, { ...d, heartbeatAt: t - 20_000 }, t, 840_000)?.status).toBe('running')
    expect(trackedFrom(JOB, { ...d, heartbeatAt: null }, t, 840_000)?.status).toBe('running')
  })
})

describe('çift istek koruması (T02)', () => {
  it('aynı requestId tek iş açar; süren haberler yeniden seçilemez, bitenler seçilebilir', async () => {
    store.clear(); afterQueue.length = 0; written.length = 0; onWrite = null
    const args = { store: { getRawArticle: async (id: string) => ({ id, title: id }) } as never, ids: ['a', 'b'], by: 'u1', requestId: 'r1' }
    const [x, y] = await Promise.all([jobs.startAiWriteJob(args), jobs.startAiWriteJob(args)])
    expect(x.jobId).toBe(y.jobId)
    expect(afterQueue).toHaveLength(1)
    expect([...(await jobs.activeAiWriteIds())].sort()).toEqual(['a', 'b'])
    await afterQueue[0]!()
    expect(written).toEqual(['a', 'b'])
    expect((await jobs.activeAiWriteIds()).size).toBe(0)
    // başka kullanıcı aynı kimliği gönderse de ayrı iştir
    expect((await jobs.startAiWriteJob({ ...args, by: 'u2' })).jobId).not.toBe(x.jobId)
  })
})
