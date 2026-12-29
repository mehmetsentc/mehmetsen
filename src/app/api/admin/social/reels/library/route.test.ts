/** LIBRARY-2 — kaydedilen videolar: kategori, konum ve video etkileşimi tek toplu okumayla eklenir. */
import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeFirestore } from '@/lib/social/accounts/testing/fakeFirestore'

const h = vi.hoisted(() => ({ db: null as unknown }))
vi.mock('@/lib/social/accounts/connect/routeHelpers', () => ({
  requireAccountManager: async () => ({ ctx: { uid: 'u1' } }),
  json: (body: unknown, status = 200) => new Response(JSON.stringify(body), { status, headers: { 'content-type': 'application/json' } }),
}))
const removed = vi.hoisted(() => ({ ids: [] as string[], files: [] as string[] }))
vi.mock('@/lib/firebase/admin', () => ({
  getAdminFirestore: () => h.db,
  getAdminStorage: () => ({ bucket: () => ({ file: (p: string) => ({ delete: async () => { removed.files.push(p) } }) }) }),
}))
vi.mock('@/lib/reels/reelLibrary', () => ({
  forgetReel: async (id: string) => { removed.ids.push(id) },
  listReels: async () => [
    { newsId: 'n1', slug: 's1', headline: 'Antalya sağanak', url: 'https://s/1.mp4', coverUrl: null, seconds: 40, persona: null, style: null, media: null, by: null, createdAt: null, updatedAt: null, renders: 1 },
    { newsId: 'n2', slug: 's2', headline: 'Ulusal', url: 'https://s/2.mp4', coverUrl: null, seconds: 30, persona: null, style: null, media: null, by: null, createdAt: null, updatedAt: null, renders: 1 },
  ],
}))

import { DELETE, GET } from './route'

describe('GET /api/admin/social/reels/library', () => {
  beforeEach(async () => {
    const fs = new FakeFirestore()
    h.db = fs
    await fs.collection('news').doc('n1').set({ categoryId: 'yerel-asayis', citySlug: 'antalya', cityName: 'Antalya', status: 'published' })
    await fs.collection('news').doc('n2').set({ categoryId: 'gundem', status: 'published' })
    await fs.collection('socialEngagement').doc('n1').set({
      newsId: 'n1', slug: 's1', updatedAt: 5, totals: { likes: 30, views: 900, saves: 4 }, approvedComments: [],
      targets: {
        a: { platform: 'instagram', accountId: 'i1', accountName: '@antalya', format: 'reel', externalPostId: 'm', permalink: 'https://instagram.com/r/x', metrics: { views: 900, likes: 20, saves: 4 }, state: 'ok', missing: [], fetchedAt: 5, commentIds: [] },
        b: { platform: 'facebook', accountId: 'f1', accountName: 'Sayfa', format: 'post', externalPostId: 'p', permalink: null, metrics: { likes: 10 }, state: 'ok', missing: [], fetchedAt: 5, commentIds: [] },
      },
    })
  })

  it('kategori / konum ve video etkileşimini (yalnız video biçimleri) ekler; token veya hesap kimliği yok', async () => {
    const res = await GET(new Request('https://x/api/admin/social/reels/library?limit=10'))
    const body = (await res.json()) as { items: Array<Record<string, any>> }
    const [a, b] = body.items
    expect(a).toMatchObject({ newsId: 'n1', categoryId: 'yerel-asayis', citySlug: 'antalya', cityName: 'Antalya' })
    expect(a.engagement.video).toEqual({ views: 900, likes: 20, saves: 4 })
    expect(a.engagement.totals).toEqual({ likes: 30, views: 900, saves: 4 })
    expect(a.engagement.platforms).toHaveLength(2)
    expect(JSON.stringify(a.engagement)).not.toContain('accountId')
    expect(b).toMatchObject({ newsId: 'n2', categoryId: 'gundem', citySlug: null, engagement: null })
  })

  it('yayın kaydındaki başarılı, belirsiz ve başarısız son sonuçlar etkileşim eşitlemesini beklemeden listelenir', async () => {
    const fs = h.db as FakeFirestore
    await fs.collection('socialAccounts').doc('i2').set({ username: 'televole.tivi', displayName: 'Televole' })
    await fs.collection('socialAccounts').doc('i1').set({ username: 'antalya' })
    await fs.collection('socialPublishRecords').doc('n2__i2__reel').set({ newsId: 'n2', accountId: 'i2', platform: 'instagram', format: 'reel', status: 'succeeded', updatedAt: 10 })
    await fs.collection('socialPublishRecords').doc('n2__i3__reel').set({ newsId: 'n2', accountId: 'i3', platform: 'instagram', format: 'reel', status: 'uncertain', updatedAt: 9 })
    await fs.collection('socialPublishRecords').doc('n2__i4__reel').set({ newsId: 'n2', accountId: 'i4', platform: 'instagram', format: 'reel', status: 'failed', updatedAt: 8 })
    await fs.collection('socialPublishRecords').doc('n2__w__reel').set({ newsId: 'n2', accountId: 'w', platform: 'instagram', format: 'reel', status: 'succeeded', updatedAt: 11, workspaceId: 'ws1' })
    await fs.collection('socialPublishRecords').doc('n1__i1__reel').set({ newsId: 'n1', accountId: 'i1', platform: 'instagram', format: 'reel', status: 'succeeded', updatedAt: 7 })
    const res = await GET(new Request('https://x/api/admin/social/reels/library?limit=10'))
    const body = (await res.json()) as { items: Array<Record<string, any>> }
    const [a, b] = body.items
    expect(b.shares).toEqual([
      { accountName: '@televole.tivi', platform: 'instagram', format: 'reel', status: 'succeeded', at: 10, permalink: null },
      { accountName: null, platform: 'instagram', format: 'reel', status: 'uncertain', at: 9, permalink: null },
      // 23 Ara 2026: son denemenin başarısız olduğu da gösterilir («paylaşıldı» sayılmaz; arayüz ayrı etiketler).
      { accountName: null, platform: 'instagram', format: 'reel', status: 'failed', at: 8, permalink: null },
    ])
    expect(a.shares).toEqual([{ accountName: '@antalya', platform: 'instagram', format: 'reel', status: 'succeeded', at: 7, permalink: 'https://instagram.com/r/x' }])
    expect(JSON.stringify(body)).not.toContain('accountId')
  })
  it('HATALI VİDEO (28 Ara 2026): DELETE kaydı, video ve kapak dosyasını siler', async () => {
    const res = await DELETE(new Request('https://x/api/admin/social/reels/library?newsId=n1', { method: 'DELETE' }))
    expect(res.status).toBe(200)
    expect(removed.ids).toEqual(['n1'])
    expect(removed.files).toEqual(['videos/reels/n1.mp4', 'videos/reels/n1-cover.jpg'])
    const bad = await DELETE(new Request('https://x/api/admin/social/reels/library?newsId=..', { method: 'DELETE' }))
    expect(bad.status).toBe(400)
  })

  it('TOPLU HABER (29 Ara 2026): toplu=1 ile bülten videosu da listelenir, istemeyen ekrana gelmez, silinebilir', async () => {
    const fs = h.db as FakeFirestore
    const id = 'ab12cd34ef56ab12cd34'
    await fs.collection('reelDigests').doc(id).set({ id, newsIds: ['n1', 'n2'], title: 'Günün Öne Çıkanları', url: `https://s/digest_${id}.mp4`, caption: 'metin', seconds: 120, createdAt: 1_798_000_000_000, by: 'u1', lines: [] })
    await fs.collection('socialPublishRecords').doc(`digest_${id}__i1__reel`).set({ newsId: `digest_${id}`, accountId: 'i1', platform: 'instagram', format: 'reel', status: 'succeeded', updatedAt: 7 })
    const get = async (q: string) => ((await (await GET(new Request(`https://x/api/admin/social/reels/library?limit=10${q}`))).json()) as { items: Array<Record<string, any>> }).items
    expect((await get('')).map((i) => i.newsId)).toEqual(['n1', 'n2'])
    const d = (await get('&toplu=1')).find((i) => i.digest)
    expect(d).toMatchObject({ newsId: `digest_${id}`, headline: 'Günün Öne Çıkanları', categoryName: 'Toplu haber', digest: { id, count: 2 } })
    expect(d!.shares).toHaveLength(1)
    removed.ids.length = removed.files.length = 0
    expect((await DELETE(new Request(`https://x/api/admin/social/reels/library?newsId=digest_${id}`, { method: 'DELETE' }))).status).toBe(200)
    expect(removed.files).toEqual([`videos/reels/digest_${id}.mp4`, `videos/reels/digest_${id}.jpg`])
    expect(removed.ids).toEqual([])
    expect((await get('&toplu=1')).some((i) => i.digest)).toBe(false)
  })
})
