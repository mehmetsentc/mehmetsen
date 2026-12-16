/** K80: yarıda kalan video paylaşımı. Bellek içi Firestore + taklit Meta yanıtları; gerçek platform yok. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeFirestore } from './testing/fakeFirestore'

const h = vi.hoisted(() => ({ db: null as unknown }))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => h.db }))
vi.mock('./resolvePublishTarget', () => ({
  resolvePublishTarget: vi.fn(async (accountId: string) => ({ ok: true, target: { platform: 'instagram', accountId, igUserId: '7771', accessToken: 'TEST_TOKEN', apiBase: 'https://graph.instagram.com/v25.0' } })),
}))
vi.mock('./audit', () => ({ writeSocialAudit: vi.fn(async () => {}) }))

import { checkVideoRecord } from './reconcileVideo'
import { noteProgress } from './publishLedger'
import { buildReelCaption, reelArticleUrl } from '../reelPublish'
import { publishInstagramReel } from '../reelAdapters'
import { neutralizeSocialText } from '../sensitiveNews'
import { INSTAGRAM_LOGIN_GRAPH_BASE } from '../graphConfig'
import type { InstagramPublishTarget } from './targetTypes'

const NOW = Date.parse('2026-12-16T18:00:00Z')
const ACC = 'instagram_7771'
const ID = `n1__${ACC}__reel`
const NEWS = { title: 'Yeni tramvay hattı açıldı', summary: 'Hat 12 durakla hizmet veriyor.', content: 'Hat 12 durakla hizmet veriyor.', slug: 'tramvay', status: 'published' }
const target = { platform: 'instagram', accountId: ACC, igUserId: '7771', accessToken: 'TEST_TOKEN', connectionMethod: 'instagram_login', apiBase: INSTAGRAM_LOGIN_GRAPH_BASE } as unknown as InstagramPublishTarget

let fs: FakeFirestore
let calls: Array<{ url: string; method: string }>
let container: string
let feed: unknown[]
const rec = () => fs.store.get(`socialPublishRecords/${ID}`) as Record<string, unknown>
const seed = (extra: Record<string, unknown> = {}) =>
  fs.collection('socialPublishRecords').doc(ID).set({ newsId: 'n1', accountId: ACC, platform: 'instagram', format: 'reel', status: 'publishing', attemptId: 'abc1', attempts: 1, leaseUntil: NOW - 60_000, externalPostId: null, errorCode: null, updatedAt: NOW - 660_000, updatedBy: 'u', history: [], ...extra })
const check = (attemptId = 'abc1') => checkVideoRecord({ recordId: ID, attemptId, actorUid: 'admin1', now: NOW })
const post = (over: Record<string, unknown> = {}) => ({ id: '555', caption: neutralizeSocialText(buildReelCaption(NEWS, reelArticleUrl('n1', NEWS, 'instagram', 'reel', ACC))).slice(0, 2200), timestamp: new Date(NOW - 400_000).toISOString(), permalink: 'https://www.instagram.com/reel/AAA/', ...over })

beforeEach(async () => {
  fs = new FakeFirestore()
  h.db = fs
  calls = []
  container = 'PUBLISHED'
  feed = []
  await fs.collection('news').doc('n1').set(NEWS)
  vi.stubGlobal('fetch', async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u)
    const method = init?.method ?? 'GET'
    calls.push({ url, method })
    const j = (b: unknown) => new Response(JSON.stringify(b))
    if (method === 'POST') return j({ id: url.endsWith('media_publish') ? '555' : '900' })
    return url.includes('/7771/media') ? j({ data: feed }) : j({ status_code: container })
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.useRealTimers()
  ;(globalThis as Record<symbol, unknown>)[Symbol.for('nahaber.publishDrain')] && Object.assign((globalThis as Record<symbol, object>)[Symbol.for('nahaber.publishDrain')]!, { draining: false })
})

describe('belirsiz video kaydını okuyarak netleştirme', () => {
  it('eski kayıt (kapsayıcı yok): aynı metinli tek gönderi bulunursa kimliğiyle kapanır; hiçbir şey gönderilmez', async () => {
    await seed()
    feed = [post()]
    expect(await check()).toMatchObject({ ok: true, state: 'published', permalink: 'https://www.instagram.com/reel/AAA/' })
    expect(rec()).toMatchObject({ status: 'succeeded', externalPostId: '555' })
    expect(calls.every((c) => c.method === 'GET')).toBe(true)
  })
  it('eski kayıtta eşleşme yoksa «yayınlanmadı» denmez, kayıt değişmez', async () => {
    await seed()
    expect(await check()).toMatchObject({ ok: true, state: 'unknown', code: 'not_found' })
    expect(rec()).toMatchObject({ status: 'publishing' })
  })
  it('denemeden önceki ya da birden fazla eşleşme kanıt sayılmaz', async () => {
    await seed()
    feed = [post({ timestamp: new Date(NOW - 3_600_000).toISOString() })]
    expect(await check()).toMatchObject({ state: 'unknown' })
    feed = [post(), post({ id: '556' })]
    expect(await check()).toMatchObject({ state: 'unknown', code: 'ambiguous' })
  })
  it('izlenen deneme yayın çağrısına gelmediyse platforma sormadan «yayınlanmadı»', async () => {
    await seed({ publishSentAt: null, containerId: '900' })
    expect(await check()).toMatchObject({ state: 'not_published', code: 'not_sent' })
    expect(rec()).toMatchObject({ status: 'failed' })
    expect(calls).toEqual([])
    // geç kalan çalışan artık «gönderiliyor» diyemez
    expect(await noteProgress(ID, 'abc1', { publishSentAt: NOW }, NOW)).toBe(false)
  })
  it('çağrı yapılmış: kapsayıcı durumu belirler', async () => {
    await seed({ publishSentAt: NOW - 650_000, containerId: '900' })
    container = 'PUBLISHED'
    expect(await check()).toMatchObject({ state: 'unknown', code: 'published_id_unknown' })
    container = 'FINISHED'
    expect(await check()).toMatchObject({ state: 'not_published', code: 'container_unpublished' })
  })
  it('süren, kapanmış, değişmiş ya da müşteri kaydına dokunmaz', async () => {
    await seed({ leaseUntil: NOW + 1000 })
    expect(await check()).toMatchObject({ ok: false, code: 'in_progress' })
    await seed({ status: 'succeeded' })
    expect(await check()).toMatchObject({ ok: false, code: 'not_uncertain' })
    await seed()
    expect(await check('def2')).toMatchObject({ ok: false, code: 'stale_record' })
    await seed({ workspaceId: 'ws_1' })
    expect(await check()).toMatchObject({ ok: false, code: 'not_found' })
  })
})

describe('Reels gönderimi: defter bağı ve güvenli kapanış', () => {
  const run = async (note: (p: object) => Promise<boolean>) => {
    vi.useFakeTimers()
    const p = publishInstagramReel({ newsId: 'n1', videoUrl: 'https://v.example/a.mp4', caption: 'x' }, target, { note })
    await vi.advanceTimersByTimeAsync(6000)
    return p
  }
  const sent = () => calls.some((c) => c.url.endsWith('media_publish'))

  it('kapsayıcı, sonra «gönderiliyor» işareti yazılır; ardından tek yayın çağrısı', async () => {
    container = 'FINISHED'
    const notes: object[] = []
    expect(await run(async (p) => (notes.push(p), true))).toMatchObject({ success: true, platformId: '555' })
    expect(notes).toEqual([{ containerId: '900' }, { publishSentAt: expect.any(Number) }])
    expect(calls.filter((c) => c.url.endsWith('media_publish'))).toHaveLength(1)
  })
  it('deneme geçersizse ya da defter yazılamazsa yayın çağrısı yapılmaz', async () => {
    container = 'FINISHED'
    expect(await run(async (p) => !('publishSentAt' in p))).toMatchObject({ success: false, code: 'stale_attempt' })
    expect(await run(async () => Promise.reject(new Error('network timeout')))).toMatchObject({ success: false, code: 'stale_attempt' })
    expect(sent()).toBe(false)
  })
  it('kapatma sinyalinden sonra yayın çağrısı yapılmaz; sonuç belirsiz değil «başarısız» sınıfındadır', async () => {
    const { watchShutdown } = await import('../publishDrain')
    const { classifyOutcome } = await import('./publishLedger')
    const before = process.listeners('SIGTERM')
    watchShutdown()
    const mine = process.listeners('SIGTERM').filter((l) => !before.includes(l))
    expect(mine).toHaveLength(1)
    ;(mine[0] as () => void)()
    container = 'FINISHED'
    const r = await run(async () => true)
    expect(r).toMatchObject({ success: false, code: 'server_draining' })
    expect(sent()).toBe(false)
    expect(classifyOutcome(r, false).status).toBe('failed')
  })
})
