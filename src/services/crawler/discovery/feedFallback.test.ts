import { describe, expect, it } from 'vitest'
import { parseRssFeed } from './rss'
import { discoverSource } from './run'
import { MemoryCrawlerStore } from '../store/memory'

const MILLIYET = `<?xml version="1.0" encoding="utf-8"?><rss xmlns:atom="http://www.w3.org/2005/Atom" version="2.0"><channel><title>Milliyet</title>
<item><guid isPermaLink="false">7712933</guid><title><![CDATA[ABD Senatosundan kritik karar]]></title><description/><pubDate>Wed, 02 Dec 2026 18:15:38  Z</pubDate><atom:link href="https://www.milliyet.com.tr/dunya/abd-senatosundan-kritik-karar-7712933"/></item>
</channel></rss>`

describe('Milliyet RSS (atom:link + çift boşluklu tarih)', () => {
  it('bağlantıyı ve tarihi okur', () => {
    const items = parseRssFeed(MILLIYET, 'https://www.milliyet.com.tr/rss/rssnew/gundemrss.xml')
    expect(items).toHaveLength(1)
    expect(items[0]!.url).toContain('milliyet.com.tr/dunya/abd-senatosundan-kritik-karar-7712933')
    expect(items[0]!.publishedAt?.toISOString()).toBe('2026-12-02T18:15:38.000Z')
  })
})

describe('site haritası taze haber vermezse ana sayfa yedeği', () => {
  it('eski site haritası → ana sayfadaki haber bağlantıları keşfedilir', async () => {
    const store = new MemoryCrawlerStore()
    const source = await store.insertSource({
      name: 'wired', domain: 'wired.test', baseUrl: 'https://wired.test/', countryCode: 'TR', language: 'tr',
      discoveryMethod: 'SITEMAP', sitemapUrls: ['https://wired.test/sitemap.xml'], rssUrls: [], listingUrls: [],
      status: 'ACTIVE',
    } as never)
    const pages: Record<string, { body: string; type: string }> = {
      'https://wired.test/sitemap.xml': { type: 'application/xml', body: '<?xml version="1.0"?><urlset xmlns="http://www.sitemaps.org/schemas/sitemap/0.9"><url><loc>https://wired.test/eski-haber-h</loc><lastmod>2026-08-10T15:42:52+03:00</lastmod></url></urlset>' },
      'https://wired.test/': { type: 'text/html', body: '<html><body><a href="/yapay-zeka-yeni-model-tanitildi-h">Yapay zeka yeni model tanıtıldı</a><a href="/android-17-yayimlandi-yeni-ozellik-geldi-h">Android 17</a></body></html>' },
    }
    const fetchImpl = (async (input: unknown) => {
      const url = String(input)
      if (url.endsWith('/robots.txt')) return new Response('User-agent: *\nAllow: /\n', { status: 200 })
      const p = pages[url]
      return new Response(p?.body ?? 'yok', { status: p ? 200 : 404, headers: { 'content-type': p?.type ?? 'text/html' } })
    }) as never
    const out = await discoverSource({ source, store, fetchImpl, lookup: async () => ['93.184.216.34'] })
    expect(out.discovered).toBeGreaterThanOrEqual(1)
  })
})
