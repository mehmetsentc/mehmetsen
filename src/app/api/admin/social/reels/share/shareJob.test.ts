import { beforeEach, describe, expect, it, vi } from 'vitest'

type Job = { jobId: string; status: string; by: string; error: null; httpStatus: null; result: null }
type Started = { jobId: string; run: () => Promise<{ result: unknown }>; remote?: { args: Record<string, unknown> } }
const h = vi.hoisted(() => ({
  uid: 'u1',
  selectable: true,
  jobs: new Map<string, unknown>(),
  started: [] as unknown[],
  build: vi.fn(async (..._a: unknown[]) => ({ url: 'v.mp4', coverUrl: null, reused: false, note: null })),
}))
const jobs = h.jobs as Map<string, Job>
const started = h.started as Started[]

vi.mock('server-only', () => ({}))
vi.mock('next/server', async (orig) => ({ ...(await orig<object>()), after: vi.fn() }))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: vi.fn() }))
vi.mock('@/lib/social/accounts/connect/actorRoute', () => ({ requireActor: async () => ({ actor: { uid: h.uid } }) }))
vi.mock('@/lib/social/accounts/connect/routeHelpers', () => ({
  json: (body: unknown, status = 200) => Response.json(body, { status }),
  readJsonBody: (r: Request) => r.json(),
}))
vi.mock('@/lib/social/accounts/manualTargets', () => ({
  manualTargetsForNews: async () => ({
    ok: true,
    options: [{ accountId: 'instagram_1', platform: 'instagram', selectable: h.selectable, ...(h.selectable ? {} : { code: 'uncertain_previous_attempt', reason: 'Önceki deneme sürüyor' }) }],
  }),
}))
vi.mock('@/lib/social/publishOneSocial', () => ({ publishOneSocial: vi.fn() }))
vi.mock('@/lib/reels/templatePrefsStore', () => ({ recordTemplateUse: vi.fn(async () => true) }))
vi.mock('@/lib/reels/digestService', () => ({ parseVideoSignature: () => ({ mode: 'nahaber' }) }))
vi.mock('@/lib/reels/reelService', () => ({ buildReelForNews: h.build }))
vi.mock('@/lib/reels/reelJobs', async (orig) => ({
  ...(await orig<object>()),
  readReelJob: async (id: string) => h.jobs.get(id) ?? null,
  startReelJob: async (i: Started) => {
    h.started.push(i)
    const job = { jobId: i.jobId, status: 'running', by: h.uid, error: null, httpStatus: null, result: null }
    h.jobs.set(i.jobId, job)
    return job
  },
}))

import { publishOneSocial } from '@/lib/social/publishOneSocial'
import { POST } from './route'

const send = async (body: Record<string, unknown>) => {
  const r = await POST(new Request('https://x.invalid/', { method: 'POST', body: JSON.stringify({ newsId: 'haber123', ...body }) }))
  return { status: r.status, body: (await r.json()) as { joined?: boolean; job?: { jobId: string }; code?: string } }
}
const share = (extra: Record<string, unknown> = {}) => send({ accountId: 'instagram_1', format: 'reel', async: true, ...extra })

beforeEach(() => {
  h.uid = 'u1'
  h.selectable = true
  jobs.clear()
  started.length = 0
  h.build.mockClear()
  vi.mocked(publishOneSocial).mockClear()
})

describe('paylaşım sürerken yeniden «Paylaş» (REELS-JOIN)', () => {
  for (const [name, extra] of [['varsayılan', {}], ['tarz seçili', { style: 'orijinal_video' }], ['dil seçili', { lang: 'en' }], ['tarz ve dil seçili', { style: 'orijinal_video', lang: 'de' }]] as const) {
    it(`${name}: aynı kullanıcı süren işe bağlanır, ikinci iş başlamaz`, async () => {
      const first = await share(extra)
      expect(first.status).toBe(202)
      h.selectable = false
      const again = await share(extra)
      expect(again).toMatchObject({ status: 202, body: { joined: true, job: { jobId: first.body.job!.jobId } } })
      expect(started).toHaveLength(1)
      expect(publishOneSocial).not.toHaveBeenCalled()
    })
  }
  it('başka tarzla basılırsa süren işin sonucu o tarzınmış gibi gösterilmez', async () => {
    await share({ style: 'orijinal_video' })
    h.selectable = false
    expect(await share({ style: 'kayitli' })).toMatchObject({ status: 409, body: { code: 'uncertain_previous_attempt' } })
    expect(started).toHaveLength(1)
    expect(publishOneSocial).not.toHaveBeenCalled()
  })
  it('başka kullanıcı ve bitmiş iş bağlanmaz', async () => {
    const { body } = await share({ lang: 'en' })
    h.selectable = false
    h.uid = 'u2'
    expect((await share({ lang: 'en' })).status).toBe(409)
    h.uid = 'u1'
    jobs.get(body.job!.jobId)!.status = 'done'
    expect((await share({ lang: 'en' })).status).toBe(409)
    expect(started).toHaveLength(1)
    expect(publishOneSocial).not.toHaveBeenCalled()
  })
})

describe('video hazırlama işi', () => {
  it('farklı müzik, dil ve tarz ayrı iştir; aynısı aynı iştir', async () => {
    const id = async (extra: Record<string, unknown>) => (await send({ prepare: true, format: 'reel', ...extra })).body.job!.jobId
    const ids = [await id({}), await id({ music: 'off' }), await id({ music: 'on' }), await id({ lang: 'en' }), await id({ style: 'orijinal_video' })]
    expect(new Set(ids).size).toBe(5)
    expect(await id({ music: 'off' })).toBe(ids[1])
  })
  it('editörün müzik, dil ve tarz seçimi video üretimine ulaşır (site ve reel-worker)', async () => {
    await send({ prepare: true, format: 'reel', music: 'off', lang: 'en', style: 'orijinal_video' })
    expect(started[0]!.remote!.args).toMatchObject({ music: 'off', lang: 'en', style: 'orijinal_video' })
    await started[0]!.run()
    expect(h.build).toHaveBeenCalledWith('haber123', expect.objectContaining({ by: 'u1', musicChoice: 'off', lang: 'en', template: 'orijinal_video' }))
  })
  it('müzik seçilmediyse müziksiz sayılmaz', async () => {
    await send({ prepare: true, format: 'reel' })
    await started[0]!.run()
    expect(h.build).toHaveBeenCalledWith('haber123', expect.objectContaining({ musicChoice: null }))
  })
})
