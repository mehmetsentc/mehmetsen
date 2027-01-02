import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  status: {} as Record<string, string>,
  waiting: [] as string[],
  active: new Set<string>(),
  start: vi.fn(async (o: { ids: string[] }) => ({ jobId: 'aiwrite_x', status: 'running', ids: o.ids })),
  auth: { uid: 'u1', role: 'super_admin' } as { uid: string; role: string } | null,
}))
vi.mock('@/lib/cmsAuthServer', () => ({ verifyCmsToken: async () => h.auth }))
vi.mock('@/db', () => ({ hasDatabaseUrl: () => true }))
vi.mock('@/services/crawler/store/drizzle', () => ({
  DrizzleCrawlerStore: class {
    getRawArticle = async (id: string) => (h.status[id] ? { id, title: id, editorialStatus: h.status[id] } : null)
    listEditorAiQueued = async () => h.waiting.map((id) => ({ id }))
  },
}))
vi.mock('@/services/crawler/editorial/aiWriteJob', () => ({ startAiWriteJob: h.start, activeAiWriteIds: async () => h.active }))
vi.mock('@/services/news/sameStory.server', () => ({ partitionSameStory: async (ids: string[]) => ({ keep: ids, blocked: [] }) }))
vi.mock('@/services/crawler/automatedAiPolicy', () => ({ isManualEditorAiEnabled: () => true }))
vi.mock('@/services/crawler/editorial/aiPublish', () => ({
  AI_PUBLISH_BATCH_CAP: 20,
  authorizeEditorAiPublish: (role: string) => (role === 'viewer' ? { ok: false, error: 'yetki yok' } : { ok: true }),
  publishRawArticlesWithAi: vi.fn(),
}))
import { POST } from './route'

const ten = Array.from({ length: 10 }, (_, i) => `r${i}`)
const send = (body: unknown) => POST(new Request('http://x/', { method: 'POST', body: JSON.stringify(body) }))

describe('toplu AI yazımı: seçim denetimi (T02)', () => {
  beforeEach(() => {
    h.start.mockClear(); h.active = new Set(); h.waiting = []; h.auth = { uid: 'u1', role: 'super_admin' }
    h.status = Object.fromEntries(ten.map((id) => [id, 'NEW']))
  })
  it('10 seçili, 2 uygun değil: 8 haber işe girer, 2 atlama gerekçelidir', async () => {
    h.status.r3 = 'PUBLISHED'; h.status.r7 = 'DELETED'
    const res = await send({ ids: ten, background: true, requestId: 'q' })
    const body = await res.json()
    expect(res.status).toBe(202)
    expect(body.queued).toBe(8)
    expect(h.start.mock.calls[0]![0]).toMatchObject({ ids: ten.filter((i) => i !== 'r3' && i !== 'r7'), by: 'u1', requestId: 'q' })
    expect(body.blocked).toEqual([
      { rawArticleId: 'r3', outcome: 'skipped', error: 'Zaten yayında' },
      { rawArticleId: 'r7', outcome: 'skipped', error: 'Silinmiş kayıt' },
    ])
  })
  it('hepsi zaten yazılıyorsa yeni iş açılmaz, sıradaki başka haberler de tetiklenmez', async () => {
    h.active = new Set(ten); h.waiting = ['baska']
    const body = await (await send({ ids: ten, background: true })).json()
    expect(h.start).not.toHaveBeenCalled()
    expect(body).toMatchObject({ skipped: 10, requested: 10 })
    expect(body.results[0].error).toBe('Bu haber zaten yazılıyor')
  })
  it('veritabanında «yazılıyor» görünen ve olmayan kayıt da atlanır', async () => {
    h.status.r1 = 'AI_PROCESSING'; delete h.status.r2
    const body = await (await send({ ids: ['r1', 'r2', 'r4'], background: true })).json()
    expect(body.queued).toBe(1)
    expect(body.blocked.map((b: { error: string }) => b.error)).toEqual(['Bu haber zaten yazılıyor', 'Ham haber bulunamadı'])
  })
  it('oturum ve rol sunucuda denetlenir', async () => {
    h.auth = null
    expect((await send({ ids: ten })).status).toBe(401)
    h.auth = { uid: 'v', role: 'viewer' }
    expect((await send({ ids: ten })).status).toBe(403)
    expect(h.start).not.toHaveBeenCalled()
  })
})
