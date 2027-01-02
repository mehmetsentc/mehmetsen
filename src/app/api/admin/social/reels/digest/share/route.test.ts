import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({
  started: [] as Array<{ jobId: string; run: () => Promise<{ result: unknown; httpStatus?: number }> }>,
  yt: vi.fn(async (..._a: unknown[]) => ({ success: true, platformId: 'abc' })),
  ig: vi.fn(async (..._a: unknown[]) => ({ success: true, platformId: 'ig' })),
  acc: (id: string, platform: string, ids: string[]) => ({ id, platform, status: 'active', displayName: id, username: null, scope: { geo: { kind: 'any' }, storyGeo: { kind: 'any' }, allCategories: !ids.length, categoryIds: ids, storyAllCategories: !ids.length, storyCategoryIds: ids } }),
}))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => ({ collection: () => ({ doc: (id: string) => id }), getAll: async (...ids: string[]) => ids.map((id) => ({ id, exists: true, data: () => ({ categoryId: 'dunya', status: 'published' }) })) }),
}))
vi.mock('@/lib/social/accounts/connect/routeHelpers', () => ({
  json: (b: unknown, status = 200) => Response.json(b, { status }),
  readJsonBody: (r: Request) => r.json(),
  requireAccountManager: async () => ({ ctx: { uid: 'u1' } }),
}))
vi.mock('@/lib/social/accounts/actor', () => ({ actorFromCms: () => ({}) }))
vi.mock('@/lib/social/accounts/capabilities', async (o) => ({ ...(await o<object>()), supportsReel: () => true, supportsVideoStory: () => true, scopeFormats: () => [] }))
vi.mock('@/lib/social/accounts/publishScope', async (o) => ({ ...(await o<object>()), readPublishScope: (a: { scope: unknown }) => a.scope }))
vi.mock('@/lib/social/accounts/manualTargets', () => ({ listManualTargetAccounts: async () => [h.acc('yt1', 'youtube', []), h.acc('ig1', 'instagram', ['dunya']), h.acc('ig2', 'instagram', ['spor'])] }))
vi.mock('@/lib/social/accounts/targetedPublish', () => ({ publishToTarget: async (o: { publish: (t: unknown) => Promise<object> }) => o.publish({}) }))
vi.mock('@/lib/social/youtubeShorts', () => ({ publishYouTubeShort: h.yt, youtubePrivacy: () => 'private' }))
vi.mock('@/lib/social/reelAdapters', () => ({ publishInstagramReel: h.ig, publishFacebookReel: vi.fn(), publishThreadsVideo: vi.fn(), publishInstagramVideoStory: vi.fn(), publishFacebookVideoStory: vi.fn() }))
vi.mock('@/lib/reels/digestService', () => ({ getDigest: async (id: string) => (id ? { id, newsIds: ['haber1', 'haber2'], title: 'İran', url: 'https://storage.googleapis.com/x.mp4', caption: 'İran · 2 Ocak 2027', seconds: 101 } : null) }))
vi.mock('@/lib/reels/reelJobs', async (o) => ({ ...(await o<object>()), startReelJob: async (i: (typeof h.started)[number]) => (h.started.push(i), { jobId: i.jobId, status: 'running' }) }))

import { GET, POST } from './route'
const U = 'https://x.invalid/api'
const get = async (q: string) => (await GET(new Request(`${U}?${q}`))).json() as Promise<{ accounts: Array<{ accountId: string; relevant: boolean | null }>; storyCategories: string[] }>
const post = (b: object) => POST(new Request(U, { method: 'POST', body: JSON.stringify(b) }))

beforeEach(() => {
  h.started.length = 0
  h.yt.mockClear()
})

describe('toplu video paylaşımı', () => {
  it('YouTube yalnız reels listesinde; ilgili hesaplar işaretli', async () => {
    const r = await get('format=reel&digestId=d1')
    expect(r.accounts.map((a) => [a.accountId, a.relevant])).toEqual([['yt1', true], ['ig1', true], ['ig2', false]])
    expect(r.storyCategories).toHaveLength(1)
    expect((await get('format=video_story&digestId=d1')).accounts.map((a) => a.accountId)).toEqual(['ig1', 'ig2'])
  })
  it('async: gönderim işin içinde, YouTube yükleyicisiyle yapılır', async () => {
    const res = await post({ digestId: 'd1', accountId: 'yt1', format: 'reel', async: true })
    expect(res.status).toBe(202)
    expect(h.yt).not.toHaveBeenCalled()
    const out = await h.started[0]!.run()
    expect(h.yt).toHaveBeenCalledTimes(1)
    expect(h.yt.mock.calls[0]![0]).toMatchObject({ newsId: 'digest_d1', title: 'İran · 2 Ocak 2027', long: false })
    expect(out.httpStatus).toBe(200)
  })
  it('YouTube hikâyesi reddedilir', async () => {
    expect((await post({ digestId: 'd1', accountId: 'yt1', format: 'video_story', async: true })).status).toBe(409)
    expect(h.started).toHaveLength(0)
  })
})
