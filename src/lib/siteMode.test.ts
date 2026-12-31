import { readFileSync } from 'node:fs'
import { afterEach, describe, expect, it, vi } from 'vitest'
// @ts-expect-error -- Next'in içindeki derlenmiş eşleştirici; tip dosyası yok
import { pathToRegexp } from 'next/dist/compiled/path-to-regexp'
import {
  CLOSED_PAGE, CLOSED_SOURCE, closedSiteHeaders, closedSiteRedirects, closedSiteRewrites,
  fullStoryCta, isPanelHost, isPublicSiteClosed, publicShareLink,
} from './siteMode'
import { existsSync } from 'node:fs'
import { CLOSED_API_PAGE, CLOSED_API_PREFIXES } from './siteMode'
import { withSocialUtm } from './social/utm'
import { digestCaption } from './reels/digestService'
import { getCitySlugFromHost } from './cityHost'

type Rule = { source: string; has: Array<{ type: string; value: string }>; destination?: string }
const hit = (r: Rule, host: string, path: string) =>
  r.has[0]!.type === 'host' && new RegExp(`^${r.has[0]!.value}$`).test(host) && pathToRegexp(r.source).test(path)
const redirect = (host: string, path: string) => (closedSiteRedirects() as Rule[]).find((r) => hit(r, host, path))?.destination ?? null
const closed = (host: string, path: string) => (closedSiteRewrites() as Rule[]).some((r) => hit(r, host, path))

afterEach(() => vi.unstubAllEnvs())

describe('SITE-CLOSED', () => {
  it('varsayılan kapalı, yalnız PUBLIC_SITE_OPEN=1 açar', () => {
    expect(isPublicSiteClosed({})).toBe(true)
    expect(isPublicSiteClosed({ PUBLIC_SITE_OPEN: '1' })).toBe(false)
  })

  it.each(['/', '/haber/bir-haber', '/kategori/spor', '/yerel/izmir', '/etiket/x', '/reels', '/video', '/kayit', '/iletisim', '/kunye', '/hukuk/kvkk', '/ayarlar', '/settings', '/offline', '/sitemap.xml', '/rss.xml', '/rss/spor', '/sitemaps/articles-2026-12.xml', '/apiler', '/administrator'])(
    'gazete yolu kapalı: %s', (p) => {
      for (const h of ['www.nahaber.com', 'nahaber.com', 'test.nahaber.com', 'antalya.nahaber.com', 'canakkale.nahaber.com']) expect(closed(h, p)).toBe(true)
    })

  it.each(['/api/health', '/api/social/webhooks/meta', '/api/og/social/abc', '/api/img', '/_next/static/chunks/a.js', '/_next/image', '/__/auth/handler', '/gizlilik', '/aydinlatma-metni', '/ayarlar/kosullar', '/sosyal-hesap-veri-silme', '/settings/account/delete', '/ayarlar/hesap/sil', '/settings/social', '/robots.txt', '/ads.txt', '/yandex_8bdd4d12e6de027f.html', '/brand/icon-192.png', '/reels/x.mp4', '/sw.js', '/yakinda.html'])(
    'açık kalır: %s', (p) => expect(closed('www.nahaber.com', p)).toBe(false))

  it('okur API\'leri veritabanına ulaşmadan kapanır, gerçek klasörlere karşılık gelir', () => {
    const dest = (path: string) => (closedSiteRewrites() as Rule[]).find((r) => hit(r, 'www.nahaber.com', path))?.destination ?? null
    for (const p of CLOSED_API_PREFIXES) expect(existsSync(`src/app/api/${p}`), p).toBe(true)
    for (const p of ['/api/feed/home', '/api/feed/v2/reader/x', '/api/city/news', '/api/news/top', '/api/rss', '/api/public/news-list']) expect(dest(p), p).toBe(CLOSED_API_PAGE)
  })

  it.each(['/api/admin/news', '/api/cron/social-automation', '/api/social-studio/workspaces', '/api/gateway/v1/status', '/api/search', '/api/img', '/api/news/view', '/api/events/sync', '/api/reels/music/x', '/api/social/webhooks/tiktok', '/api/social/compliance/meta/deletion', '/api/auth/cms-sync', '/api/publisher-studio/mine', '/api/ai-studio/worker', '/api/kapali'])(
    'panel, SaaS ve işçi API\'si açık kalır: %s', (p) => {
      for (const h of ['www.nahaber.com', 'admin.nahaber.com']) expect(closed(h, p)).toBe(false)
    })

  it('panel kendi adresinde açık, gazete orada da kapalı', () => {
    for (const p of ['/admin', '/admin/news', '/giris', '/social-studio/x']) expect(closed('admin.nahaber.com', p)).toBe(false)
    expect(closed('admin.nahaber.com', '/haber/x')).toBe(true)
    expect(redirect('admin.nahaber.com', '/')).toBe('/admin')
    expect(redirect('admin.nahaber.com', '/admin')).toBeNull()
    expect(redirect('admin.nahaber.com', '/api/admin/gmail/callback')).toBeNull()
  })

  it('www panel ve OAuth dönüşlerini panel adresine taşır, diğer API çağrılarını taşımaz', () => {
    expect(redirect('www.nahaber.com', '/admin/social/accounts')).toBe('https://admin.nahaber.com/admin/:path*')
    expect(redirect('test.nahaber.com', '/admin/news')).toBe('https://admin.nahaber.com/admin/:path*')
    expect(redirect('nahaber.com', '/login')).toBe('https://admin.nahaber.com/giris')
    expect(redirect('www.nahaber.com', '/api/admin/social/oauth/instagram/callback')).toBe('https://admin.nahaber.com/api/admin/social/oauth/:platform/callback')
    expect(redirect('www.nahaber.com', '/api/admin/news')).toBeNull()
    expect(redirect('www.nahaber.com', '/api/social/webhooks/meta')).toBeNull()
  })

  it('yerel geliştirme ve iç çağrılar etkilenmez', () => {
    for (const h of ['localhost:3000', '127.0.0.1:3000', 'xnahaber.com']) {
      expect(closed(h, '/haber/x')).toBe(false)
      expect(redirect(h, '/admin')).toBeNull()
    }
  })

  it('noindex haber yollarına konur, ana sayfaya konmaz', () => {
    const noindex = (closedSiteHeaders() as Array<Rule & { headers: Array<{ key: string }> }>).filter((r) => r.headers.some((h) => h.key === 'X-Robots-Tag'))
    expect(noindex.some((r) => hit(r, 'www.nahaber.com', '/haber/x'))).toBe(true)
    expect(noindex.some((r) => hit(r, 'www.nahaber.com', '/'))).toBe(false)
    expect(noindex.some((r) => hit(r, 'www.nahaber.com', '/gizlilik'))).toBe(false)
  })

  it('kapalıyken paylaşımlara site bağlantısı girmez', () => {
    const url = 'https://www.nahaber.com/haber/x'
    const o = { platform: 'instagram', format: 'post' } as const
    vi.stubEnv('PUBLIC_SITE_OPEN', '')
    expect(publicShareLink(url)).toBeUndefined()
    expect(withSocialUtm(url, o)).toBeUndefined()
    expect(digestCaption('Gün', '30 Aralık', ['a'])).not.toContain('nahaber.com')
    expect(fullStoryCta()).toBe('Takipte kalın')
    vi.stubEnv('PUBLIC_SITE_OPEN', '1')
    expect(withSocialUtm(url, o)).toContain(url)
    expect(fullStoryCta()).toBe('Haberin tamamı')
  })

  it('admin bir il sitesi sayılmaz', () => {
    expect(isPanelHost('admin.nahaber.com:443')).toBe(true)
    expect(isPanelHost('www.nahaber.com')).toBe(false)
    expect(getCitySlugFromHost('admin.nahaber.com')).toBeNull()
  })

  it('kapalı ekran dosyası yerinde', () => {
    expect(readFileSync(`public${CLOSED_PAGE}`, 'utf8')).toContain('Çok yakında')
    expect(CLOSED_SOURCE).toContain('gizlilik')
  })
})
