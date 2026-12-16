import { beforeEach, describe, expect, it, vi } from 'vitest'
import { FakeFirestore } from '../accounts/testing/fakeFirestore'

const h = vi.hoisted(() => ({ db: null as unknown }))
vi.mock('server-only', () => ({}))
vi.mock('@/lib/firebase/admin', () => ({ getAdminFirestore: () => h.db }))

import { accountsCsv, buildReport, istanbulDay, periodStart, summarize, type ReportAccount, type ReportPost } from './report'
import { reportHtml } from './print'
import { loadSocialReport, resetReportCache } from './load'

const NOW = Date.parse('2026-12-16T21:00:00+03:00')
const H = 3_600_000
const post = (id: string, o: Partial<ReportPost> = {}): ReportPost => ({ id, newsId: id, accountId: 'instagram_1', platform: 'instagram', format: 'reel', publishedAt: NOW - H, metrics: {}, fetchedAt: null, permalink: null, ...o })
const acc = (id: string, o: Partial<ReportAccount> = {}): ReportAccount => ({ id, name: `@${id}`, platform: 'instagram', citySlug: null, cityName: null, insightsMissing: true, ...o })

describe('rapor hesabı', () => {
  it('okunmamış sayı 0 değil null; ortalama yalnız okunanlara bölünür', () => {
    expect(summarize([post('a')])).toMatchObject({ published: 1, trackable: 1, measured: 0, avgLikes: null, sums: { likes: null, views: null } })
    expect(summarize([post('a', { metrics: { likes: 10, comments: 0 } }), post('b'), post('c', { format: 'story' })])).toMatchObject({ published: 3, trackable: 2, measured: 1, avgLikes: 10, sums: { likes: 10, comments: 0, views: null } })
  })
  it('gün İstanbul saatine göre; gece yarısı sonrası yeni güne yazılır', () => {
    expect(istanbulDay(Date.parse('2026-12-15T21:30:00Z'))).toBe('2026-12-16')
    expect(periodStart(NOW, 7)).toBe(Date.parse('2026-12-10T00:00:00+03:00'))
    const r = buildReport({ now: NOW, days: 7, capped: false, posts: [post('a', { publishedAt: Date.parse('2026-12-15T21:30:00Z') }), post('eski', { publishedAt: NOW - 9 * 24 * H })], accounts: new Map() })
    expect(r.daily).toHaveLength(7)
    expect(r.daily[0]).toMatchObject({ day: '2026-12-16', published: 1 })
    expect(r.total.published).toBe(1)
  })
  it('platform ve şehir süzgeci; sıralama ve en iyiler', () => {
    const accounts = new Map([['instagram_1', acc('instagram_1', { citySlug: 'bursa', cityName: 'Bursa' })], ['youtube_1', acc('youtube_1', { platform: 'youtube' })]])
    const posts = [post('a', { metrics: { likes: 5 } }), post('b', { metrics: { likes: 50, comments: 2 } }), post('y', { accountId: 'youtube_1', platform: 'youtube', metrics: { likes: 100, views: 900 } }), post('z', { metrics: { likes: 0, comments: 0 } })]
    const all = buildReport({ now: NOW, days: 7, capped: false, posts, accounts })
    expect(all.accounts.map((x) => x.account.id)).toEqual(['youtube_1', 'instagram_1'])
    expect(all.top.map((x) => x.id)).toEqual(['y', 'b', 'a'])
    expect(buildReport({ now: NOW, days: 7, capped: false, posts, accounts, city: 'bursa' }).total).toMatchObject({ published: 3, sums: { likes: 55, views: null } })
    expect(buildReport({ now: NOW, days: 7, capped: false, posts, accounts, city: '__none' }).total.published).toBe(1)
    const ig = buildReport({ now: NOW, days: 7, capped: false, posts, accounts, platform: 'instagram' })
    expect(ig.total.published).toBe(3)
    expect(ig.cities).toEqual([{ slug: 'bursa', name: 'Bursa' }])
  })
  it('CSV: okunmamış sayı boş, formül etkisiz, ayraç kaçışlı', () => {
    const { accounts } = buildReport({ now: NOW, days: 7, capped: false, posts: [post('a', { metrics: { likes: 3 } }), post('b', { metrics: { likes: 4 } })], accounts: new Map([['instagram_1', acc('instagram_1', { name: '=1+1;x' })]]) })
    expect(accountsCsv(accounts).split('\r\n')[1]).toBe(`"'=1+1;x";instagram;;2;2;2;7;;;;;3,5`)
  })
})

describe('PDF çıktısı', () => {
  const html = (posts: ReportPost[], accounts: Map<string, ReportAccount>) => {
    const r = { ...buildReport({ now: NOW, days: 7, capped: false, posts, accounts }), top: [] }
    return reportHtml({ ...r, top: posts.map((p) => ({ ...p, title: '<img src=x onerror=alert(1)>', accountName: 'x' })) }, { title: 't', rows: r.accounts, scope: 'Bütün hesaplar', platformLabel: (p) => p, formatLabel: (f) => f })
  }
  it('okunmamış sayı 0 yazılmaz; metin kaçışlı; yalnız https bağlantı', () => {
    const out = html([post('a', { metrics: { likes: 1234 }, permalink: 'javascript:alert(1)' })], new Map([['instagram_1', acc('instagram_1', { name: '<b>x</b>', active: true })]]))
    expect(out).toContain('1.234')
    expect(out).toContain('izin yok')
    expect(out).toContain('<td class="n">1.234</td><td class="n">—</td><td class="n">—</td></tr>')
    expect(out).not.toContain('<img')
    expect(out).not.toContain('<b>x</b></b>')
    expect(out).not.toContain('javascript:')
  })
  it('paylaşım yapılmayan bağlı hesap ayrı yazılır; bağlı olmayan yazılmaz', () => {
    const accounts = new Map([['instagram_1', acc('instagram_1', { active: true })], ['b', acc('bos', { active: true })], ['k', acc('kapali', { active: false })]])
    const r = buildReport({ now: NOW, days: 7, capped: false, posts: [post('a')], accounts })
    expect(r.idle.map((a) => a.id)).toEqual(['bos'])
    expect(html([post('a')], accounts)).toContain('@bos (instagram)')
  })
})

describe('rapor verisi', () => {
  let db: FakeFirestore
  const rec = (newsId: string, o: Record<string, unknown> = {}) =>
    db.store.set(`socialPublishRecords/${newsId}__instagram_1__${o.format ?? 'reel'}`, { newsId, accountId: 'instagram_1', platform: 'instagram', format: 'reel', status: 'succeeded', updatedAt: NOW - H, ...o })
  beforeEach(() => {
    resetReportCache()
    db = new FakeFirestore()
    h.db = db
    db.store.set('socialAccounts/instagram_1', { platform: 'instagram', connectionMethod: 'instagram_login', username: 'bursa', displayName: 'Bursa', ownership: { citySlug: 'bursa' }, grantedPermissions: ['instagram_business_basic'] })
  })
  it('yalnız başarılı kurum yayınları; sayılar kendi kaydından; başlık haberden', async () => {
    rec('n1')
    rec('n2', { status: 'uncertain' })
    rec('n3', { workspaceId: 'ws_1' })
    db.store.set('socialEngagement/n1', { newsId: 'n1', targets: { n1__instagram_1__reel: { metrics: { likes: 7 }, fetchedAt: NOW - 1000, permalink: 'https://p' }, n1__baska__reel: { metrics: { likes: 99 }, fetchedAt: NOW } } })
    db.store.set('news/n1', { title: 'Başlık' })
    const r = await loadSocialReport({ now: NOW, days: 7 })
    expect(r.total).toMatchObject({ published: 1, measured: 1, sums: { likes: 7 } })
    expect(r.accounts[0]!.account).toMatchObject({ name: '@bursa', cityName: 'Bursa', insightsMissing: true })
    expect(r.top[0]).toMatchObject({ title: 'Başlık', permalink: 'https://p' })
    expect(r.lastReadAt).toBe(NOW - 1000)
    expect(db.writes).toBe(0)
  })
  it('süzgeç değişince yeniden okumaz; 15 dk sonra okur', async () => {
    rec('n1')
    await loadSocialReport({ now: NOW, days: 7 })
    const reads = db.reads
    await loadSocialReport({ now: NOW + 60_000, days: 7, platform: 'youtube' })
    expect(db.reads).toBe(reads)
    await loadSocialReport({ now: NOW + 16 * 60_000, days: 7 })
    expect(db.reads).toBeGreaterThan(reads)
  })
})
