import { beforeEach, describe, expect, it, vi } from 'vitest'

const h = vi.hoisted(() => ({ render: vi.fn(), start: vi.fn(), set: { urls: ['https://x/1.jpg'], meta: null as null | Record<string, unknown> }, scope: { ok: true } as Record<string, unknown> }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/social/accounts/connect/routeHelpers', () => ({ json: (b: unknown, status = 200) => Response.json(b, { status }), readJsonBody: (r: Request) => r.json(), requireAccountManager: async () => ({ ctx: { uid: 'u' } }) }))
vi.mock('@/lib/social/accounts/actor', () => ({ actorFromCms: () => ({}) }))
vi.mock('@/lib/social/accounts/capabilities', () => ({ platformImplementsCarousel: () => true, publishableKinds: () => ['image_post', 'carousel_post', 'story'] }))
vi.mock('@/lib/social/accounts/manualTargets', () => ({ listManualTargetAccounts: async () => [{ id: 'i1', platform: 'instagram', status: 'active', connectionMethod: 'x', displayName: 'A' }], manualTargetCheck: () => h.scope }))
vi.mock('@/lib/social/accounts/cardLedger', () => ({ unresolvedCardShare: async () => false }))
vi.mock('@/lib/social/accounts/targetedPublish', () => ({ publishToTarget: vi.fn() }))
vi.mock('@/lib/social/instagram', () => ({ publishInstagramStory: vi.fn(), publishToInstagram: vi.fn() }))
vi.mock('@/lib/social/facebook', () => ({ publishFacebookStory: vi.fn(), publishToFacebook: vi.fn() }))
vi.mock('@/lib/social/reelPublish', () => ({ buildReelCaption: () => 'm', reelSeoHashtags: () => [] }))
vi.mock('@/lib/social/articleUrl', () => ({ buildPublicArticleUrl: () => 'https://n/h' }))
vi.mock('@/lib/social/utm', () => ({ withSocialUtm: (u: string) => u }))
vi.mock('@/lib/reels/reelJobs', () => ({ isReelJobId: () => true, readReelJob: vi.fn(), reelJobId: () => 'j', startReelJob: h.start }))
vi.mock('@/lib/newsCards/newsCardStore', () => ({
  cardTemplateBlocks: () => ({}), cardsNeedReview: () => false, newsOwnImages: () => [],
  cardsFor: (_n: unknown, t: string) => ({ template: t, suggested: 'manset', content: { items: [] }, problem: null, blocked: null }),
  loadNewsForCards: async () => ({ doc: {}, input: { title: 'T' }, status: 'published', sensitive: false }),
  renderNewsCardsAndStore: h.render, storedCardSet: async () => h.set,
}))

import { POST } from './route'

const post = async (b: object) => {
  const r = await POST(new Request('https://x/a', { method: 'POST', body: JSON.stringify(b) }), { params: Promise.resolve({ id: 'n1' }) })
  return { status: r.status, body: (await r.json()) as { code?: string; error?: string } }
}
const meta = { template: 'manset', aspect: '4:5', digest: 'd1' }

describe('kart ucu: biçim, stil ve onay denetimi', () => {
  beforeEach(() => {
    vi.clearAllMocks()
    h.set = { urls: ['https://x/1.jpg'], meta }
    h.scope = { ok: true }
    h.render.mockResolvedValue({ key: 'k', urls: ['u'], meta })
    h.start.mockResolvedValue({ jobId: 'j', status: 'running' })
  })
  it('uyumsuz ya da bilinmeyen oran ve stil çizilmez', async () => {
    const r = { action: 'render', template: 'manset' }
    expect(await post({ ...r, format: 'story', aspect: '4:5' })).toMatchObject({ status: 409, body: { code: 'format_mismatch' } })
    expect(await post({ ...r, format: 'post', aspect: '9:16' })).toMatchObject({ status: 409, body: { code: 'format_mismatch' } })
    expect((await post({ ...r, aspect: '16:9' })).status).toBe(400)
    expect((await post({ ...r, edits: { theme: 'yok' } })).status).toBe(400)
    expect((await post({ ...r, edits: { theme: 'constructor' } })).status).toBe(400)
    expect(h.render).not.toHaveBeenCalled()
    expect((await post({ ...r, format: 'story', aspect: '9:16', edits: { theme: 'minimal' } })).status).toBe(200)
  })
  it('4:5 kart hikâye olarak, değişmiş ya da başka şablonun kartı onaylı gibi gönderilmez', async () => {
    const s = { action: 'share', key: 'k', accountId: 'i1' }
    expect(await post({ ...s, format: 'story' })).toMatchObject({ status: 409, body: { code: 'format_mismatch' } })
    expect(await post({ ...s, digest: 'eski' })).toMatchObject({ status: 409, body: { code: 'stale' } })
    expect(await post({ ...s, template: 'skor' })).toMatchObject({ status: 409, body: { code: 'stale' } })
    h.set = { urls: ['https://x/1.jpg'], meta: null }
    expect(await post(s)).toMatchObject({ status: 409, body: { code: 'no_cards' } })
    expect(h.start).not.toHaveBeenCalled()
  })
  it('hesabın yayın kapsamı dışındaki haber şimdi paylaşımda da reddedilir', async () => {
    h.scope = { ok: false, reason: 'Konum kapsamı dışında' }
    expect(await post({ action: 'share', key: 'k', accountId: 'i1' })).toMatchObject({ status: 409, body: { code: 'not_allowed', error: 'Konum kapsamı dışında' } })
    h.scope = { ok: true }
    expect((await post({ action: 'share', key: 'k', accountId: 'i1', template: 'manset', digest: 'd1' })).status).toBe(202)
  })
})
