/** Hesap raporları: günlük ölçüm → saklama → dönem hesabı → yetki. Gerçek platform / Firebase yok. */
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeFirestore } from '../accounts/testing/fakeFirestore'

const h = vi.hoisted(() => ({ db: null as unknown, accounts: {} as Record<string, any>, resolved: [] as string[] }))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => h.db }))
vi.mock('../accounts/accountStore', () => ({ loadSocialAccount: async (id: string) => (h.accounts[id] ? { state: 'ok', account: h.accounts[id] } : { state: 'missing' }) }))
vi.mock('../accounts/connect/flows', async () => {
  const { canViewAccount } = await import('../accounts/access')
  return { listAccountsForActor: async (actor: any) => Object.values(h.accounts).filter((a) => canViewAccount(actor, a.ownership)) }
})
vi.mock('../accounts/resolvePublishTarget', () => ({
  resolvePublishTarget: async (id: string) => {
    h.resolved.push(id)
    const a = h.accounts[id]
    if (a.status !== 'active') return { ok: false, code: a.status }
    const apiBase = { facebook: 'https://graph.facebook.com/v25.0', instagram: 'https://graph.instagram.com/v25.0', threads: 'https://graph.threads.net/v1.0', youtube: 'https://www.googleapis.com/youtube/v3' }[a.platform as 'facebook']
    return { ok: true, target: { platform: a.platform, accountId: id, apiBase, accessToken: 'T', pageId: '1', igUserId: '1', threadsUserId: '1', channelId: '1' } }
  },
}))

import { accountDetail, accountReport, measureAccount, measureNow, runAccountMetricsTick } from './store'
import { addDays, buckets, dayStart, daysToFetch, figures, KEEP_DAYS, nextDailyRun, packDays, parseDays, summary, trDay, type Days } from './model'

const T0 = Date.parse('2026-12-16T01:30:00Z') // TR 04:30
const DAY = 86_400_000
let fs: FakeFirestore
let calls: URL[] = []
let answer: (u: URL) => { status?: number; body: unknown }
const acc = (id: string, ownership: object, extra: object = {}) => {
  const platform = id.split('_')[0]!
  const method = { instagram: 'instagram_login', threads: 'threads_oauth', youtube: 'google_oauth', facebook: 'facebook_login', tiktok: 'tiktok_oauth' }[platform]
  h.accounts[id] = { id, platform, connectionMethod: method, status: 'active', displayName: id, username: null, grantedPermissions: ['instagram_business_manage_insights', 'threads_manage_insights'], ownership: { citySlug: null, publisherId: null, ...ownership }, ...extra }
}
const doc = (id: string) => fs.store.get(`socialAccountMetrics/${id}`) as any
const central = { uid: 'c', central: true, provinces: [], publisherManage: [], publisherPublish: [], isStaff: true }
const tv = (name: string, value: number) => ({ name, total_value: { value } })

beforeEach(() => {
  fs = new FakeFirestore()
  h.db = fs
  h.accounts = {}
  h.resolved = []
  calls = []
  vi.stubEnv('SOCIAL_ACCOUNT_METRICS_ENABLED', 'true')
  vi.stubGlobal('fetch', async (i: string) => {
    const u = new URL(String(i))
    calls.push(u)
    const r = answer(u)
    return new Response(JSON.stringify(r.body), { status: r.status ?? 200 })
  })
})
afterEach(() => {
  vi.unstubAllGlobals()
  vi.unstubAllEnvs()
})

describe('model', () => {
  it('gün sınırı Türkiye saatidir', () => {
    expect(trDay(Date.parse('2026-12-15T21:00:00Z'))).toBe('2026-12-16')
    expect(trDay(Date.parse('2026-12-15T20:59:59Z'))).toBe('2026-12-15')
    expect(trDay(dayStart('2026-12-16'))).toBe('2026-12-16')
  })
  it('ölçüm yoksa null, bir kısmı varsa eksik işaretli; asla 0 uydurmaz', () => {
    expect(figures({}, '2026-12-01', '2026-12-07')).toEqual({ followersChange: { value: null, partial: false }, views: { value: null, partial: false }, likes: { value: null, partial: false } })
    const d: Days = { '2026-12-01': { v: 5 }, '2026-12-02': { v: 0, l: 0 }, '2026-11-30': { f: 100 }, '2026-12-07': { f: 90 } }
    const f = figures(d, '2026-12-01', '2026-12-07')
    expect(f.views).toEqual({ value: 5, partial: true })
    expect(f.likes).toEqual({ value: 0, partial: true })
    expect(f.followersChange).toEqual({ value: -10, partial: false })
  })
  it('tek takipçi ölçümü değişim üretmez', () => {
    expect(figures({ '2026-12-05': { f: 10 } }, '2026-12-01', '2026-12-07').followersChange.value).toBeNull()
  })
  it('günlük / haftalık / aylık aralıklar; önceki dönem eşit uzunlukta', () => {
    const d: Days = {}
    for (let i = 1; i <= 61; i++) d[addDays('2026-12-16', -i)] = { v: i <= 30 ? 2 : 1, f: 1000 - i }
    const s = (p: 'gun' | 'hafta' | 'ay') => summary(d, p, '2026-12-16')
    expect([s('gun').from, s('gun').to]).toEqual(['2026-12-15', '2026-12-15'])
    expect([s('hafta').from, s('hafta').now.views.value, s('hafta').now.followersChange.value]).toEqual(['2026-12-09', 14, 7])
    expect([s('ay').now.views.value, s('ay').before.views.value]).toEqual([60, 30])
    expect(s('ay').before.views.partial).toBe(false)
  })
  it('haftalar Pzt–Paz, aylar takvim ayı; boş dönem listelenmez', () => {
    const d: Days = { '2026-12-14': { v: 1 }, '2026-12-13': { v: 2 }, '2026-11-30': { v: 4 } }
    expect(buckets(d, 'hafta', '2026-12-16').map((b) => [b.from, b.to, b.views.value])).toEqual([['2026-12-14', '2026-12-15', 1], ['2026-12-07', '2026-12-13', 2], ['2026-11-30', '2026-12-06', 4]])
    expect(buckets(d, 'ay', '2026-12-16').map((b) => [b.from, b.to, b.views.value])).toEqual([['2026-12-01', '2026-12-15', 3], ['2026-11-01', '2026-11-30', 4]])
  })
  it('saklama sınırlı; bozuk kayıt boş sayılır; sıra ertesi gün 03–05 TR', () => {
    const d: Days = {}
    for (let i = 0; i < 450; i++) d[addDays('2026-12-16', -i)] = { v: 1 }
    const kept = Object.keys(parseDays(packDays(d)))
    expect([kept.length, kept.at(-1)]).toEqual([KEEP_DAYS, '2026-12-16'])
    expect(parseDays('{bozuk')).toEqual({})
    const n = nextDailyRun(T0, 'instagram_1')
    expect(n).toBeGreaterThanOrEqual(dayStart('2026-12-17') + 3 * 3_600_000)
    expect(n).toBeLessThan(dayStart('2026-12-17') + 5 * 3_600_000)
    expect(daysToFetch({}, '2026-12-16').slice(0, 3)).toEqual(['2026-12-15', '2026-12-14', '2026-12-13'])
  })
})

describe('ölçüm', () => {
  const ig = (u: URL) => (u.pathname.endsWith('/insights') ? { body: { data: [tv('views', 10), tv('likes', 3)] } } : { body: { followers_count: 500 } })

  it('bayrak kapalıyken hiçbir okuma ve çağrı yapılmaz', async () => {
    vi.stubEnv('SOCIAL_ACCOUNT_METRICS_ENABLED', '')
    acc('instagram_1', { central: true })
    expect(await runAccountMetricsTick(() => T0, { deadline: T0 + 1e6 })).toBeNull()
    expect(await measureNow(central, 'instagram_1', T0)).toMatchObject({ ok: false, code: 'disabled' })
    expect([calls.length, fs.store.size]).toEqual([0, 0])
  })
  it('Instagram: gün gün okur, gün sınırları taşmaz, 30 gün dolunca ertesi güne geçer', async () => {
    answer = ig
    acc('instagram_1', { central: true })
    let t = T0
    for (let i = 0; i < 10; i++) {
      expect(await measureAccount('instagram_1', t)).toBe(true)
      if (doc('instagram_1').nextAt !== t + 600_000) break
      t += 600_000
    }
    const days = parseDays(doc('instagram_1').daysJson)
    expect(Object.values(days).filter((d) => d.v === 10 && d.l === 3)).toHaveLength(30)
    expect(days['2026-12-15']!.f).toBe(500)
    expect(doc('instagram_1').nextAt).toBe(nextDailyRun(t, 'instagram_1'))
    const q = calls.find((u) => u.pathname.endsWith('/insights'))!.searchParams
    expect([q.get('since'), q.get('until')]).toEqual([String(dayStart('2026-12-15') / 1000), String(dayStart('2026-12-16') / 1000 - 1)])
  })
  it('aynı gün ikinci ölçüm dünün kapanışını değiştirmez; ertesi gün fark hesaplanır', async () => {
    let n = 500
    answer = (u) => (u.pathname.endsWith('/insights') ? { body: { data: [] } } : { body: { followers_count: n } })
    acc('instagram_1', { central: true })
    await measureAccount('instagram_1', T0)
    n = 510
    await measureAccount('instagram_1', T0 + 3_600_000)
    expect([parseDays(doc('instagram_1').daysJson)['2026-12-15']!.f, doc('instagram_1').latest.followers]).toEqual([500, 510])
    n = 520
    await measureAccount('instagram_1', T0 + DAY)
    const r = (await accountReport(central, 'gun', T0 + DAY)).rows[0]!
    expect(r.now.followersChange).toEqual({ value: 20, partial: false })
    expect([r.now.views.value, r.followers]).toEqual([null, 520]) // boş veri 0 değildir
  })
  it('izin yoksa istatistik çağrısı yapılmaz ve izin durumu yazılır', async () => {
    answer = ig
    acc('instagram_1', { central: true }, { grantedPermissions: ['instagram_business_basic'] })
    acc('threads_1', { central: true }, { grantedPermissions: ['threads_basic'] })
    await measureAccount('instagram_1', T0)
    await measureAccount('threads_1', T0)
    expect(calls).toHaveLength(1)
    expect(doc('instagram_1').states).toEqual({ followers: 'ok', views: 'permission', likes: 'permission' })
    expect(doc('threads_1').states.followers).toBe('permission')
  })
  it('geçici hata: eski veri korunur, aynı gün yeniden denenir', async () => {
    answer = ig
    acc('instagram_1', { central: true })
    await measureAccount('instagram_1', T0)
    const before = doc('instagram_1').daysJson
    answer = () => ({ status: 500, body: { error: { code: 2 } } })
    expect(await measureAccount('instagram_1', T0 + 3_600_000)).toBe(false)
    expect(doc('instagram_1')).toMatchObject({ daysJson: before, failures: 1, nextAt: T0 + 3 * 3_600_000, latest: { followers: 500 } })
  })
  it('Threads: görüntülenme zaman serisi de toplam da gelse okunur', async () => {
    acc('threads_1', { central: true })
    const th = (series: boolean) => (u: URL) => {
      const m = u.searchParams.get('metric')!
      if (m === 'followers_count') return { body: { data: [tv('followers_count', 70)] } }
      if (m === 'views') return { body: { data: series ? [{ name: 'views', values: [{ value: 9, end_time: '2026-12-16T08:00:00+0000' }] }] : [tv('views', 999)] } }
      return { body: { data: [tv('likes', 4), ...(m.includes('views') ? [tv('views', 8)] : [])] } }
    }
    answer = th(true)
    await measureAccount('threads_1', T0)
    expect(parseDays(doc('threads_1').daysJson)['2026-12-15']).toEqual({ x: 1, v: 9, l: 4, f: 70 })
    answer = th(false)
    await measureAccount('threads_1', T0 + 1000)
    expect(parseDays(doc('threads_1').daysJson)['2026-12-15']).toMatchObject({ v: 8, l: 4 })
  })
  it('YouTube: toplam görüntülenmenin günlük farkı; beğeni desteklenmez', async () => {
    let v = 1000
    answer = () => ({ body: { items: [{ statistics: { subscriberCount: '50', viewCount: String(v) } }] } })
    acc('youtube_1', { central: true })
    await measureAccount('youtube_1', T0)
    v = 1300
    await measureAccount('youtube_1', T0 + DAY)
    const r = (await accountReport(central, 'gun', T0 + DAY)).rows[0]!
    expect([r.now.views.value, r.now.likes.value, r.states.likes]).toEqual([300, null, 'unsupported'])
  })
  it('TikTok jetonu yenilenmez; bağlantı sorunu kaydedilir', async () => {
    acc('tiktok_1', { central: true })
    acc('instagram_1', { central: true }, { status: 'needs_reauth' })
    await measureAccount('tiktok_1', T0)
    await measureAccount('instagram_1', T0)
    expect(h.resolved).toEqual(['instagram_1'])
    expect(doc('instagram_1').problem).toBe('needs_reauth')
    expect(calls).toHaveLength(0)
  })
})

describe('yetki', () => {
  it('merkez yönetici müşteri ve kişisel hesapları görmez, ölçemez; üye görür, yalnız görüntüleyen ölçemez', async () => {
    acc('instagram_1', { central: true })
    acc('instagram_2', { workspaceId: 'ws_a' })
    acc('instagram_3', { ownerUid: 'c' })
    expect((await accountReport(central, 'hafta', T0)).rows.map((r) => r.id)).toEqual(['instagram_1'])
    expect(await accountDetail(central, 'instagram_2', 'hafta', T0)).toBeNull()
    expect(await measureNow(central, 'instagram_2', T0)).toMatchObject({ status: 404 })
    const viewer = { ...central, central: false, workspaceRoles: { ws_a: 'VIEWER' as const } }
    expect((await accountReport(viewer, 'hafta', T0)).rows.map((r) => r.id)).toEqual(['instagram_2'])
    expect(await measureNow(viewer, 'instagram_2', T0)).toMatchObject({ status: 404 })
    expect(calls).toHaveLength(0)
  })
  it('elle ölçüm 5 dakikada bir', async () => {
    answer = () => ({ body: { followers_count: 1, data: [] } })
    acc('instagram_1', { central: true })
    expect(await measureNow(central, 'instagram_1', T0)).toEqual({ ok: true })
    expect(await measureNow(central, 'instagram_1', T0 + 60_000)).toMatchObject({ status: 429 })
  })
})
