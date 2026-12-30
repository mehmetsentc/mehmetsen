import type { MetadataRoute } from 'next'
import { isPublicSiteClosed } from '@/lib/siteMode'
import { headers } from 'next/headers'
import { getSiteUrl } from '@/lib/seo'
import { getCitySlugFromHost } from '@/lib/cityHost'
import { getIndexableTopicPaths } from '@/lib/sitemap/seoSitemaps'

/**
 * robots.txt — host-aware.
 * - City subdomains (canakkale.nahaber.com) → city sitemap URL'leri
 * - National (www.nahaber.com) → ulusal sitemap seti
 */
export default async function robots(): Promise<MetadataRoute.Robots> {
  // SITE-CLOSED: taramaya açık kalır ki arama motorları noindex'i görsün; site haritası duyurulmaz.
  if (isPublicSiteClosed()) return { rules: [{ userAgent: '*', allow: '/', disallow: ['/admin/', '/api/'] }] }
  const headerStore = await headers()
  const host = headerStore.get('x-forwarded-host') ?? headerStore.get('host') ?? ''
  const citySlug = getCitySlugFromHost(host)

  const siteUrl = citySlug
    ? `https://${citySlug}.nahaber.com`
    : getSiteUrl()

  // Host directive: domain only (no https:// prefix) — Yandex extension, Google ignores it
  const hostDomain = citySlug
    ? `${citySlug}.nahaber.com`
    : siteUrl.replace(/^https?:\/\//, '')

  const commonDisallow = [
    '/admin/',
    '/api/',
    '/settings/',
    '/settings',
    '/ayarlar/',
    '/ayarlar',
    '/messages/',
    '/messages',
    '/mesajlar/',
    '/mesajlar',
    '/notifications',
    '/bildirimler',
    '/login',
    '/giris',
    '/register',
    '/kayit',
    '/onboarding',
    '/post/create',
    '/post/',
    '/saved',
    '/kaydedilenler',
    '/search',
    '/ara',
    '/offline',
    '/dev/',
    '/publisher-studio/',
    '/studio/',
    '/preview/',
    '/draft/',
    '/auth/',
    '/u/',
    '/api/internal/',
    '/synthetic/',
  ]

  const AI_BOTS = [
    'GPTBot',
    'ChatGPT-User',
    'OAI-SearchBot',
    'CCBot',
    'anthropic-ai',
    'ClaudeBot',
    'Claude-Web',
    'Google-Extended',
    'PerplexityBot',
    'Bytespider',
    'Amazonbot',
    'cohere-ai',
    'Diffbot',
    'ImagesiftBot',
  ]

  // FINOPS-SEO-1: third-party SEO-tool crawlers. They do not feed any search
  // engine index, yet they crawled every uncached article/tag page (~40% of all
  // requests) and drove Firestore reads + egress. Search engines (Googlebot*,
  // bingbot, YandexBot, Applebot) and link-preview bots are NOT listed here.
  const SEO_TOOL_BOTS = [
    'SemrushBot',
    'SiteAuditBot',
    'AhrefsBot',
    'AhrefsSiteAudit',
    'MJ12bot',
    'DotBot',
    'DataForSeoBot',
    'BLEXBot',
    'Barkrowler',
    'PetalBot',
    'SeekportBot',
    'Reflectionbot',
    'Baiduspider',
  ]

  // FinOps 6 Oct: Amazon's search crawler walked noindex tag pages on the city
  // host every ~10s (Vercel logs), each an uncached Firestore tag query. It may
  // still crawl articles and categories; only the noindex /etiket/ pages are off.
  const TAG_CRAWL_LIMITED_BOTS = ['Amzn-SearchBot']
  const tagLimitedRule = {
    userAgent: TAG_CRAWL_LIMITED_BOTS,
    allow: '/',
    disallow: [...commonDisallow, '/etiket/'],
  }

  // FinOps 27 Oct: Anthropic's search crawler (Claude-SearchBot, not covered by
  // the ClaudeBot training-crawler block above) made ~81k requests/day, walking
  // ~17k unique /etiket/ and /yazar/ paths per 12h. Each cold path is an ISR
  // write + uncached Firestore query (Vercel ISR Writes doubled 26–27 Oct).
  // Articles and categories on www stay crawlable so NaHaber still appears in
  // Claude search; tag/author long-tail pages are off. City hosts only serve
  // www-canonical duplicates, so the bot is kept off them entirely.
  const LONG_TAIL_LIMITED_BOTS = ['Claude-SearchBot']
  const longTailLimitedRule = {
    userAgent: LONG_TAIL_LIMITED_BOTS,
    allow: '/',
    disallow: [...commonDisallow, '/etiket/', '/yazar/'],
  }
  const cityLongTailLimitedRule = {
    userAgent: LONG_TAIL_LIMITED_BOTS,
    disallow: '/',
  }

  if (citySlug) {
    // ── City subdomain ──────────────────────────────────────────────────────
    return {
      rules: [
        {
          userAgent: '*',
          allow: '/',
          // FinOps 13 Nov: tag long tail is off for every crawler on city hosts.
          disallow: [...commonDisallow, '/etiket/'],
        },
        {
          userAgent: 'Googlebot-News',
          allow: ['/haber/', '/kategori/', '/etkinlik', '/spor'],
          disallow: ['/admin/', '/api/'],
        },
        {
          userAgent: 'Googlebot-Image',
          allow: ['/haber/', '/kategori/'],
          disallow: ['/admin/', '/api/'],
        },
        {
          userAgent: AI_BOTS,
          disallow: '/',
        },
        {
          userAgent: SEO_TOOL_BOTS,
          disallow: '/',
        },
        tagLimitedRule,
        cityLongTailLimitedRule,
      ],
      // SEO-2C: city hosts own no NewsArticle URLs (article canonicals are www),
      // so their /news-sitemap.xml is permanently empty and is not advertised.
      // The route itself still serves a valid empty urlset.
      sitemap: [`${siteUrl}/sitemap.xml`],
      host: hostDomain,
    }
  }

  // ── National site ─────────────────────────────────────────────────────────
  const indexableTopicPaths = await getIndexableTopicPaths()
  return {
    rules: [
      {
        userAgent: '*',
        // FinOps 13 Nov: /etiket/ off for all crawlers; topic pages that pass the SEO
        // gate (same list as sitemap-topics.xml) stay allowed (longest match wins).
        allow: ['/', ...indexableTopicPaths],
        disallow: [...commonDisallow, '/etiket/'],
      },
      {
        userAgent: 'Googlebot-News',
          allow: ['/haber/', '/kategori/', '/yerel/', '/', '/cok-okunanlar', ...indexableTopicPaths],
          disallow: ['/admin/', '/api/', '/ayarlar', '/settings', '/giris', '/login', '/kayit', '/register'],
      },
      {
        userAgent: 'Googlebot-Image',
          allow: ['/haber/', '/kategori/', '/yerel/', '/', '/images-sitemap.xml'],
        disallow: ['/admin/', '/api/'],
      },
      {
        userAgent: 'Googlebot-Video',
          allow: ['/haber/', '/reels', '/video', '/video-sitemap.xml'],
        disallow: ['/admin/', '/api/'],
      },
      {
        userAgent: AI_BOTS,
        disallow: '/',
      },
      {
        userAgent: SEO_TOOL_BOTS,
        disallow: '/',
      },
      tagLimitedRule,
      longTailLimitedRule,
    ],
    sitemap: [
      `${siteUrl}/sitemap.xml`,
      `${siteUrl}/news-sitemap.xml`,
      `${siteUrl}/video-sitemap.xml`,
      `${siteUrl}/images-sitemap.xml`,
    ],
    host: siteUrl,
  }
}
