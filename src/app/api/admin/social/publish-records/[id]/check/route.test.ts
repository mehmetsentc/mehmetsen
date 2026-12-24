/**
 * «Platformda doğrula» ucu: yetki, platforma giden istek türü ve yerel kayda yazılanlar AYRI denetlenir.
 * Yetki zinciri gerçektir (requireAccountManager → canManageSocialAccounts); yalnız kimlik çözümü, veritabanı ve
 * platform yanıtı taklittir. Gerçek hesap ya da platform kullanılmaz.
 */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeFirestore } from '@/lib/social/accounts/testing/fakeFirestore'

const h = vi.hoisted(() => ({ db: null as unknown, ctx: null as unknown, audits: [] as Array<Record<string, any>> }))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => h.db }))
vi.mock('@/lib/cmsAuthServer', async (orig) => ({ ...(await orig<object>()), verifyCmsToken: vi.fn(async () => h.ctx) }))
vi.mock('@/lib/social/accounts/audit', () => ({ writeSocialAudit: vi.fn(async (a: Record<string, any>) => void h.audits.push(a)) }))
vi.mock('@/lib/social/accounts/resolvePublishTarget', () => ({
  resolvePublishTarget: vi.fn(async (accountId: string) => ({ ok: true, target: { platform: 'instagram', accountId, igUserId: '7771', accessToken: 'TEST_TOKEN', apiBase: 'https://graph.instagram.com/v25.0' } })),
}))

import { POST } from './route'
import { claimPublish } from '@/lib/social/accounts/publishLedger'
import { buildReelCaption, reelArticleUrl } from '@/lib/social/reelPublish'
import { neutralizeSocialText } from '@/lib/social/sensitiveNews'

const ACC = 'instagram_7771'
const ID = `n1__${ACC}__reel`
const NEWS = { title: 'Yeni tramvay hattı açıldı', summary: 'Hat 12 durakla hizmet veriyor.', content: 'Hat 12 durakla hizmet veriyor.', slug: 'tramvay', status: 'published' }
const ADMIN = { uid: 'admin1', role: 'super_admin', scope: { kind: 'unscoped' } }

let fs: FakeFirestore
let calls: Array<{ url: string; method: string }>
let container: string
let feed: unknown[]
const rec = () => structuredClone(fs.store.get(`socialPublishRecords/${ID}`)) as Record<string, any>
const queue = () => [...fs.store.keys()].filter((k) => k.endsWith(`/${ID}`) && !k.startsWith('socialPublishRecords/'))
const send = (body: unknown = { attemptId: 'abc1' }, origin = 'https://panel.test') =>
  POST(new Request(`https://panel.test/api/admin/social/publish-records/${ID}/check`, { method: 'POST', headers: { origin, 'content-type': 'application/json' }, body: JSON.stringify(body) }), {
    params: Promise.resolve({ id: ID }),
  })
const claim = () => claimPublish({ newsId: 'n1', accountId: ACC, platform: 'instagram', format: 'reel', force: false, actorUid: 'cron', now: Date.now() })

beforeEach(async () => {
  fs = new FakeFirestore()
  h.db = fs
  h.ctx = ADMIN
  h.audits = []
  calls = []
  container = 'PUBLISHED'
  const now = Date.now()
  feed = [{ id: '555', caption: neutralizeSocialText(buildReelCaption(NEWS, reelArticleUrl('n1', NEWS, 'instagram', 'reel', ACC))).slice(0, 2200), timestamp: new Date(now - 400_000).toISOString(), permalink: 'https://www.instagram.com/reel/AAA/' }]
  await fs.collection('news').doc('n1').set(NEWS)
  await fs.collection('socialPublishRecords').doc(ID).set({
    newsId: 'n1', accountId: ACC, platform: 'instagram', format: 'reel', status: 'uncertain', attemptId: 'abc1', attempts: 1, leaseUntil: null, externalPostId: null, errorCode: 'timeout',
    containerId: '900', publishSentAt: now - 900_000, updatedAt: now - 900_000, history: [],
  })
  vi.stubGlobal('fetch', async (u: RequestInfo | URL, init?: RequestInit) => {
    const url = String(u)
    calls.push({ url, method: init?.method ?? 'GET' })
    return new Response(JSON.stringify(url.includes('/7771/media') ? { data: feed } : { status_code: container }))
  })
})
afterEach(() => vi.unstubAllGlobals())

describe('yetki: reddedilen istek ne platformu okur ne kayda yazar', () => {
  it.each([
    ['oturum yok', () => { h.ctx = null }, undefined, 401],
    ['il / kategori kapsamlı yetkili', () => { h.ctx = { ...ADMIN, scope: { kind: 'province' } } }, undefined, 403],
    ['hesap yönetme izni olmayan rol', () => { h.ctx = { ...ADMIN, role: 'user' } }, undefined, 403],
    ['yabancı köken', () => {}, 'https://baska.test', 403],
  ])('%s', async (_ad, hazirla, origin, status) => {
    hazirla()
    const once = rec()
    expect((await send(undefined, origin)).status).toBe(status)
    expect(rec()).toEqual(once)
    expect([calls, h.audits, queue()]).toEqual([[], [], []])
  })
  it('deneme kimliği yoksa 400, eskiyse 409; kayıt ve platform değişmez', async () => {
    const once = rec()
    expect((await send({})).status).toBe(400)
    expect((await send({ attemptId: 'def2' })).status).toBe(409)
    expect(rec()).toEqual(once)
    expect(calls).toEqual([])
  })
})

describe('platforma yalnız GET gider; yerel kayda ne yazıldığı sonuca bağlıdır', () => {
  it('bulundu: kayıt «succeeded» olur, etkileşim kuyruğuna tek satır ve günlüğe tek satır yazılır', async () => {
    expect(await (await send()).json()).toMatchObject({ state: 'published' })
    expect(rec()).toMatchObject({ status: 'succeeded', externalPostId: '555', updatedBy: 'admin1' })
    expect(queue()).toHaveLength(1)
    expect(h.audits).toHaveLength(1)
    expect(calls.length).toBeGreaterThan(0)
    expect(calls.every((c) => c.method === 'GET')).toBe(true)
    // kayıt artık yeniden gönderime kapalı
    expect(await claim()).toMatchObject({ ok: false, code: 'already_published' })
  })
  it('hâlâ belirsiz: yayın kaydına yazılmaz, yalnız işlem günlüğüne düşer; yeni gönderim kilitli kalır', async () => {
    feed = []
    const once = rec()
    expect(await (await send()).json()).toMatchObject({ state: 'unknown' })
    expect(rec()).toEqual(once)
    expect(queue()).toEqual([])
    expect(h.audits).toHaveLength(1)
    expect(await claim()).toMatchObject({ ok: false, code: 'uncertain_previous_attempt' })
  })
  it('yayınlanmadığı kanıtlandı: kayıt «failed» olur ve kilit açılır; bu uç kendisi gönderim yapmaz', async () => {
    container = 'EXPIRED'
    expect(await (await send()).json()).toMatchObject({ state: 'not_published', code: 'container_expired' })
    expect(rec()).toMatchObject({ status: 'failed', externalPostId: null })
    expect(queue()).toEqual([])
    expect(calls.every((c) => c.method === 'GET')).toBe(true)
    expect(await claim()).toMatchObject({ ok: true })
  })
})

describe('tekrar güvenliği', () => {
  it('ikinci istek 409 alır; kayıt, geçmiş ve kuyruk bir daha değişmez', async () => {
    await send()
    const once = rec()
    expect((await send()).status).toBe(409)
    expect(rec()).toEqual(once)
    expect(once.history).toHaveLength(1)
    expect(queue()).toHaveLength(1)
  })
  it('aynı anda gelen iki istekten yalnız biri kaydı kapatır', async () => {
    const durum = (await Promise.all([send(), send()])).map((r) => r.status).sort()
    expect(durum).toEqual([200, 409])
    expect(rec().history).toHaveLength(1)
    expect(queue()).toHaveLength(1)
    expect(h.audits).toHaveLength(1)
  })
})
