import type { NextConfig } from 'next'
import path from 'node:path'
import { NEWS_IMAGE_REMOTE_PATTERNS } from './src/constants/imageHosts'
import { COST_FREEZE_ENABLED } from './src/lib/costFreeze'
import { closedSiteHeaders, closedSiteRedirects, closedSiteRewrites, isPublicSiteClosed } from './src/lib/siteMode'

/** SITE-CLOSED: gazete «Çok yakında», panel admin.nahaber.com (bkz. src/lib/siteMode.ts). */
const SITE_CLOSED = isPublicSiteClosed()

/**
 * SEO-1A-X.1 — serve blocking metadata (canonical, robots, title, OG…) in
 * `<head>` to Googlebot.
 *
 * Next.js 15.2+ streams `generateMetadata` output into `<body>` for every user
 * agent that is not an "HTML-limited bot". Googlebot is not on Next's default
 * list, but Google only accepts `rel="canonical"` (and hreflang) inside
 * `<head>` (developers.google.com/search/docs/crawling-indexing/consolidate-duplicate-urls).
 *
 * `htmlLimitedBots` REPLACES Next's default list, so this is the verbatim
 * Next.js 15.5.19 default (next/dist/shared/lib/router/utils/html-bots.js)
 * plus `Googlebot(?!-)`: the real Googlebot Smartphone/Desktop crawler
 * ("Googlebot/2.1"), not Googlebot-Image/-Video/-News tokens. Next applies
 * the pattern case-insensitively. Normal browsers keep streaming metadata.
 *
 * src/lib/seo/htmlLimitedBots.seo1ax.test.ts fails if a Next upgrade changes
 * the default list, so it cannot silently drift.
 */
const HTML_LIMITED_BOTS =
  /[\w-]+-Google|Google-[\w-]+|Chrome-Lighthouse|Slurp|DuckDuckBot|baiduspider|yandex|sogou|bitlybot|tumblr|vkShare|quora link preview|redditbot|ia_archiver|Bingbot|BingPreview|applebot|facebookexternalhit|facebookcatalog|Twitterbot|LinkedInBot|Slackbot|Discordbot|WhatsApp|SkypeUriPreview|Yeti|googleweblight|Googlebot(?!-)/

const nextConfig: NextConfig = {
  outputFileTracingRoot: path.resolve(__dirname),
  // REELS-1: native canvas + ffmpeg binary stay external; the render route ships
  // its fonts/brand audio and the ffmpeg binary with the function.
  serverExternalPackages: ['@napi-rs/canvas', 'ffmpeg-static'],
  // Şablon önizleme videoları (public/reels/sablonlar) CDN'den sunulur; hiçbir fonksiyon okumaz.
  // process.cwd()+'public' okuyan kodlar yüzünden izlemeye giriyor ve 250 MB sınırını aşıyordu (10 Ara).
  outputFileTracingExcludes: {
    '*': ['./public/reels/sablonlar/**/*'],
  },
  outputFileTracingIncludes: {
    // AI STÜDYO: pod açılışında işçi kodu siteden alınır (model diskine SSH'siz güncelleme)
    '/api/ai-studio/worker': ['./ai-server/*'],
    // Kiralık kart: önyükleme kiralarken, program kart açılınca siteden alınır
    '/api/ai-studio/card': ['./services/card/*'],
    // Ücretsiz medya motoru: çok adımlı işler (ffmpeg, yazı katmanları, hazır spiker görselleri)
    '/api/admin/ai-studio': ['./services/card/*', './src/lib/reels/assets/fonts/*', './src/lib/reels/assets/brand/*', './public/ai-studio/*', './node_modules/ffmpeg-static/ffmpeg'],
    '/api/cron/reel-jobs-sweep': ['./src/lib/reels/assets/fonts/*', './src/lib/reels/assets/brand/*', './public/ai-studio/*', './node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/social/reels/render': ['./src/lib/reels/assets/**/*', './node_modules/ffmpeg-static/ffmpeg'],
    // Reels share (studio) and the automation worker render the reel too.
    '/api/admin/social/reels/share': ['./src/lib/reels/assets/**/*', './node_modules/ffmpeg-static/ffmpeg'],
    '/api/cron/social-automation': ['./src/lib/reels/assets/**/*', './node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/social/reels/digest': ['./src/lib/reels/assets/**/*', './node_modules/ffmpeg-static/ffmpeg'],
    // MEDIA-1: media-project clips (ffmpeg + fonts + logo for the text layer).
    // HABER-VIDEO: reading a news video's duration when its cutting project is opened
    '/api/admin/social/media-projects': ['./node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/social/media-projects/[id]/render': ['./src/lib/reels/assets/fonts/*', './src/lib/reels/assets/brand/*', './src/lib/reels/assets/audio/broadcast/outro-soft.wav', './node_modules/ffmpeg-static/ffmpeg'],
    // STORY-1: «Konu → Video» (ffmpeg + caption fonts; asset reading uses ffmpeg for video frames).
    '/api/admin/social/story-projects/[id]/render': ['./src/lib/reels/assets/fonts/*', './src/lib/reels/assets/audio/broadcast/*', './src/lib/reels/assets/brand/logo-mark.png', './src/lib/story/watermark.png', './node_modules/ffmpeg-static/ffmpeg'],
    // KURGU — CapCut-style editor: export needs fonts, brand/closing, music beds, ffmpeg; create/assets probe durations
    '/api/admin/video/projects': ['./node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/video/projects/[id]/assets': ['./node_modules/ffmpeg-static/ffmpeg'],
    // REKLAM STÜDYOSU: firma reklamı (logosuz) — reklam fontları, yazı fontları, müzik yatakları, ffmpeg
    '/api/admin/ad-studio/[id]/render': ['./src/lib/reels/assets/fonts/*', './src/lib/adStudio/fonts/*', './src/lib/reels/assets/audio/broadcast/bed-*.m4a', './node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/ad-studio/[id]/media': ['./node_modules/ffmpeg-static/ffmpeg'],
    // seslendirmeyi videoya uydurma (atempo)
    '/api/admin/ad-studio/[id]/voice': ['./node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/video/projects/[id]/render': ['./src/lib/reels/assets/fonts/*', './src/lib/reels/assets/brand/*', './src/lib/reels/assets/audio/broadcast/*', './src/lib/story/watermark.png', './node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/social/story-projects/[id]/assets': ['./src/lib/reels/assets/fonts/*', './node_modules/ffmpeg-static/ffmpeg'],
    // LİSTE / TEKNOLOJİ / ETKİNLİK STÜDYOSU: video okuma (ffmpeg), parça/tek parça video ve kart çizimi (yazı tipleri, ses efektleri, müzik yatakları), seslendirme
    '/api/admin/list-studio/[id]/media': ['./node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/list-studio/[id]/voice': ['./node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/list-studio/[id]/sample': ['./node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/news/[id]/cards': ['./src/lib/reels/assets/fonts/*', './src/lib/adStudio/fonts/*'],
    '/api/admin/news/[id]/story-preview': ['./src/lib/reels/assets/fonts/*', './src/lib/reels/assets/brand/*'],
    '/api/admin/news/[id]/reel-preview': ['./src/lib/reels/assets/fonts/*', './src/lib/reels/assets/brand/*'],
    '/api/admin/list-studio/[id]/render': ['./src/lib/reels/assets/fonts/*', './src/lib/reels/assets/brand/*', './src/lib/adStudio/fonts/*', './src/lib/reels/assets/audio/broadcast/*', './src/lib/story/watermark.png', './node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/list-studio/[id]/share': ['./src/lib/reels/assets/fonts/*', './src/lib/adStudio/fonts/*', './node_modules/ffmpeg-static/ffmpeg'],
    '/api/reels/sfx/[name]': ['./src/lib/reels/assets/audio/broadcast/*.wav'],
    '/api/reels/music/[name]': ['./src/lib/reels/assets/audio/broadcast/bed-*.m4a'],
    // MÜZİK DEPOSU: yüklenen müzik ffmpeg ile kesilip eşitlenir
    '/api/admin/social/reels/music': ['./node_modules/ffmpeg-static/ffmpeg'],
    // REELS-6: post / image-story cards in the NaHaber theme (fonts + logo only).
    '/api/admin/social/force-reshare': ['./src/lib/reels/assets/fonts/*', './src/lib/reels/assets/brand/*'],
    '/api/admin/social/publish-records/[id]/republish': ['./src/lib/reels/assets/fonts/*', './src/lib/reels/assets/brand/*'],
    '/api/social/share': ['./src/lib/reels/assets/fonts/*', './src/lib/reels/assets/brand/*'],
    '/api/cron/social': ['./src/lib/reels/assets/fonts/*', './src/lib/reels/assets/brand/*'],
    // REELS-ENOENT (24 Kas): these routes start automation jobs right after the response
    // (after()), and a reel job renders the video there — it needs the whole reel kit
    // (closing sting audio, music beds, ffmpeg), not only fonts/logo.
    '/api/admin/news/[id]': ['./src/lib/reels/assets/**/*', './src/lib/story/watermark.png', './node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/news': ['./src/lib/reels/assets/**/*', './src/lib/story/watermark.png', './node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/news/[id]/approve': ['./src/lib/reels/assets/**/*', './src/lib/story/watermark.png', './node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/news-drafts/[id]/approve': ['./src/lib/reels/assets/**/*', './src/lib/story/watermark.png', './node_modules/ffmpeg-static/ffmpeg'],
    '/api/admin/news-queue/[id]/approve': ['./src/lib/reels/assets/**/*', './src/lib/story/watermark.png', './node_modules/ffmpeg-static/ffmpeg'],
    '/api/social/eligibility': ['./src/lib/reels/assets/**/*', './src/lib/story/watermark.png', './node_modules/ffmpeg-static/ffmpeg'],
  },
  htmlLimitedBots: HTML_LIMITED_BOTS,
  compress: true,
  poweredByHeader: false,
  productionBrowserSourceMaps: false,

  // Client-visible deploy stamp for soft-prompt / update detection.
  env: {
    // SITE-CLOSED: panelin tarayıcı kodu da aynı anahtarı görsün.
    PUBLIC_SITE_OPEN: process.env.PUBLIC_SITE_OPEN ?? '',
    NEXT_PUBLIC_APP_VERSION:
      process.env.NEXT_PUBLIC_APP_VERSION ||
      process.env.VERCEL_GIT_COMMIT_SHA?.slice(0, 7) ||
      process.env.npm_package_version ||
      '0.1.0',
  },

  // F2.5 — react-hot-toast'u kendi sonner-shim'imize yönlendir.
  // Tüm legacy `import toast from 'react-hot-toast'` çağrıları artık NaHaber
  // design-token'lı sonner UI'sından beslenir. Dosyalara dokunulmadı.
  webpack: (config) => {
    config.resolve = config.resolve || {}
    config.resolve.alias = {
      ...(config.resolve.alias || {}),
      'react-hot-toast': path.resolve(__dirname, 'src/lib/toast-shim.ts'),
    }
    config.watchOptions = {
      ...config.watchOptions,
      ignored: [
        '**/.git/**',
        '**/node_modules/**',
        '**/.worktrees/**',
        '**/.tmp/**',
        '**/Claude outputs/**',
        '**/Nahaber_Feed 2/**',
        '**/_to_delete/**',
      ],
    }
    return config
  },
  turbopack: {
    resolveAlias: {
      'react-hot-toast': './src/lib/toast-shim.ts',
    },
  },

  images: {
    // Cache optimized images for 7 days
    minimumCacheTTL: 60 * 60 * 24 * 7,
    formats: ['image/avif', 'image/webp'],
    deviceSizes: [640, 750, 828, 1080, 1200],
    imageSizes: [16, 32, 48, 64, 96, 128, 256],
    remotePatterns: [
      { protocol: 'https', hostname: 'firebasestorage.googleapis.com' },
      { protocol: 'https', hostname: 'storage.googleapis.com' },
      { protocol: 'https', hostname: 'lh3.googleusercontent.com' },
      { protocol: 'https', hostname: 'www.biletix.com' },
      { protocol: 'https', hostname: 'cdn.bubilet.com.tr' },
      { protocol: 'https', hostname: 'www.paribucineverse.com' },
      ...NEWS_IMAGE_REMOTE_PATTERNS,
    ],
  },

  async redirects() {
    const routes = [
      ...(SITE_CLOSED ? closedSiteRedirects() : []),
      // FinOps: bots crawl the public `nahaber.vercel.app` alias as a duplicate site.
      // Root middleware.ts is not executed in this src/app layout, so the gate lives here.
      // API/cron keep working on the alias; deployment URLs (nahaber-<hash>-*.vercel.app) untouched.
      {
        source: '/',
        has: [{ type: 'host' as const, value: 'nahaber.vercel.app' }],
        destination: 'https://www.nahaber.com/',
        permanent: true,
      },
      {
        source: '/:path((?!api/).*)',
        has: [{ type: 'host' as const, value: 'nahaber.vercel.app' }],
        destination: 'https://www.nahaber.com/:path',
        permanent: true,
      },
      { source: '/news/:slug', destination: '/haber/:slug', permanent: true },
      { source: '/local', destination: '/yerel', permanent: true },
      { source: '/local/:path*', destination: '/yerel/:path*', permanent: true },
      { source: '/feed', destination: '/', permanent: true },
      { source: '/search', destination: '/ara', permanent: true },
      { source: '/search/:path*', destination: '/ara/:path*', permanent: true },
      { source: '/settings/privacy-policy', destination: '/ayarlar/gizlilik-politikasi', permanent: true },
      { source: '/settings/account/delete', destination: '/ayarlar/hesap/sil', permanent: true },
      { source: '/settings/privacy', destination: '/ayarlar/gizlilik', permanent: true },
      { source: '/settings/notifications', destination: '/ayarlar/bildirimler', permanent: true },
      { source: '/settings/appearance', destination: '/ayarlar/gorunum', permanent: true },
      { source: '/settings/help', destination: '/ayarlar/yardim', permanent: true },
      { source: '/settings/about', destination: '/ayarlar/hakkinda', permanent: true },
      { source: '/settings/terms', destination: '/ayarlar/kosullar', permanent: true },
      { source: '/settings/profile', destination: '/ayarlar/profil', permanent: true },
      { source: '/settings', destination: '/ayarlar', permanent: true },
      { source: '/messages/:path*', destination: '/mesajlar/:path*', permanent: true },
      { source: '/messages', destination: '/mesajlar', permanent: true },
      { source: '/notifications', destination: '/bildirimler', permanent: true },
      { source: '/weather', destination: '/hava-durumu', permanent: true },
      { source: '/events', destination: '/etkinlikler', permanent: true },
      { source: '/discover', destination: '/kesfet', permanent: true },
      { source: '/login', destination: '/giris', permanent: true },
      { source: '/register', destination: '/kayit', permanent: true },
      { source: '/saved', destination: '/kaydedilenler', permanent: true },
      { source: '/influencer', destination: '/fenomenler', permanent: true },
      { source: '/profile/:username', destination: '/profil/:username', permanent: true },
      { source: '/hukuk/gizlilik', destination: '/gizlilik', permanent: true },
      { source: '/kune', destination: '/kunye', permanent: true },
      { source: '/kategori/otomotiv', destination: '/kategori/otomobil', permanent: true },
      { source: '/kategori/etkinlikler', destination: '/etkinlikler', permanent: true },
      // SEO-8: /son-dakika was a 404; the breaking-news hub lives at /kategori/son-dakika.
      { source: '/son-dakika', destination: '/kategori/son-dakika', permanent: true },
      { source: '/konu/:slug', destination: '/etiket/:slug', permanent: true },
      { source: '/sitemap-news-:n.xml', destination: '/sitemap/:n.xml', permanent: false },
      { source: '/burclar', destination: '/kategori/astroloji', permanent: true },
    ]
    if (!COST_FREEZE_ENABLED) return routes
    // Runs before middleware and route handlers. The previous middleware
    // matcher never intercepted the live homepage, so this redirect is the gate.
    return [
      {
        // Crawl discovery must keep serving XML/text (GSC "sitemap is HTML" on 29 Sep).
        source:
          '/((?!api/health|bakim.html|_next/static|_next/image|favicon.ico|robots\\.txt|sitemap\\.xml|news-sitemap\\.xml|sitemaps/|news-sitemaps/|images-sitemap\\.xml|video-sitemap\\.xml|sitemap-[a-z]+\\.xml|sitemap/).*)',
        destination: '/bakim.html',
        permanent: false,
      },
      ...routes,
    ]
  },

  async rewrites() {
    // The national `/` page is ISR and does not read the host. City apps open
    // that URL. Rewrite before the file lookup so Antalya and Çanakkale never
    // receive the cached nahaber.com homepage. Host or X-Forwarded-Host covers
    // Cloudflare in front of Vercel.
    // The ISR national `/kategori/:id` does not read the host either (SEO-6), so
    // city category pages need the same host rewrite. Root middleware.ts is not
    // compiled (src/ layout), so these rewrites are the only city routing.
    const cityHomeRewrite = (host: string) => {
      // Next anchors `has` values (^…$). Dots are regex; allow an optional
      // port and a comma-separated proxy chain after the city host.
      const value = `${host.replace(/\./g, '\\.')}(?::\\d+)?(?:,.*)?`
      const routes: Array<[string, string]> = [
        ['/', '/city-site'],
        ['/kategori/:id', '/city-site/kategori/:id'],
      ]
      return routes.flatMap(([source, destination]) => [
        {
          source,
          has: [{ type: 'host' as const, value }],
          destination,
        },
        {
          source,
          has: [{ type: 'header' as const, key: 'x-forwarded-host', value }],
          destination,
        },
      ])
    }
    return {
      beforeFiles: [
        // AUTH-DOMAIN-1: Firebase Auth helper pages served first-party.
        // With authDomain = www.nahaber.com the Google/Apple redirect returns to
        // this origin, so Safari/iOS/Chrome third-party storage partitioning no
        // longer drops the sign-in result (firebaseapp.com was a third party).
        {
          source: '/__/auth/:path*',
          destination: 'https://nahaberapp.firebaseapp.com/__/auth/:path*',
        },
        {
          source: '/__/firebase/:path*',
          destination: 'https://nahaberapp.firebaseapp.com/__/firebase/:path*',
        },
        ...(SITE_CLOSED ? closedSiteRewrites() : []),
        ...cityHomeRewrite('antalya.nahaber.com'),
        ...cityHomeRewrite('canakkale.nahaber.com'),
        ...cityHomeRewrite('antalya.localhost'),
        ...cityHomeRewrite('canakkale.localhost'),
      ],
      afterFiles: [
      { source: '/ara', destination: '/search' },
      { source: '/ara/:path*', destination: '/search/:path*' },
      { source: '/ayarlar/gizlilik-politikasi', destination: '/settings/privacy-policy' },
      { source: '/ayarlar/hesap/sil', destination: '/settings/account/delete' },
      { source: '/ayarlar/gizlilik', destination: '/settings/privacy' },
      { source: '/ayarlar/bildirimler', destination: '/settings/notifications' },
      { source: '/ayarlar/gorunum', destination: '/settings/appearance' },
      { source: '/ayarlar/yardim', destination: '/settings/help' },
      { source: '/ayarlar/hakkinda', destination: '/settings/about' },
      { source: '/ayarlar/kosullar', destination: '/settings/terms' },
      { source: '/ayarlar/profil', destination: '/settings/profile' },
      { source: '/ayarlar', destination: '/settings' },
      { source: '/mesajlar/:path*', destination: '/messages/:path*' },
      { source: '/mesajlar', destination: '/messages' },
      { source: '/bildirimler', destination: '/notifications' },
      { source: '/hava-durumu', destination: '/weather' },
      { source: '/etkinlikler', destination: '/events' },
      { source: '/kesfet', destination: '/discover' },
      { source: '/giris', destination: '/login' },
      { source: '/kayit', destination: '/register' },
      { source: '/kaydedilenler', destination: '/saved' },
      { source: '/fenomenler', destination: '/influencer' },
      { source: '/profil/:username', destination: '/profile/:username' },
      ],
    }
  },

  // HTTP caching headers — Vercel CDN caches these globally (Pro)
  async headers() {
    return [
      // Production hashed assets: 1 year immutable. Dev chunks reuse
      // /_next/static/chunks/app/page.js — caching them freezes old UI.
      ...(process.env.NODE_ENV === 'production'
        ? [
            {
              source: '/_next/static/(.*)',
              headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
            },
          ]
        : []),
      // Finance rates: 60s CDN cache + stale-while-revalidate
      {
        source: '/api/finance/rates',
        headers: [{ key: 'Cache-Control', value: 's-maxage=60, stale-while-revalidate=120' }],
      },
      // Weather: 10 min CDN cache
      {
        source: '/api/weather',
        headers: [{ key: 'Cache-Control', value: 's-maxage=600, stale-while-revalidate=300' }],
      },
      // Top news: 2 min CDN cache
      {
        source: '/api/news/top',
        headers: [{ key: 'Cache-Control', value: 's-maxage=120, stale-while-revalidate=60' }],
      },
      // Home feed pagination + lazy category rails
      {
        source: '/api/feed/more',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, s-maxage=120, stale-while-revalidate=300',
          },
        ],
      },
      {
        source: '/api/feed/category-rails',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, s-maxage=120, stale-while-revalidate=300',
          },
        ],
      },
      // City news: 2 min CDN cache
      {
        source: '/api/city/news',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, s-maxage=120, stale-while-revalidate=300',
          },
        ],
      },
      // OG images: 24h CDN cache
      {
        source: '/api/og/(.*)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=3600, s-maxage=86400, stale-while-revalidate=86400' }],
      },
      // RSS feeds: 5 min CDN cache
      {
        source: '/rss/(.*)',
        headers: [{ key: 'Cache-Control', value: 's-maxage=300, stale-while-revalidate=60' }],
      },
      // Sitemaps: 1 hour CDN cache
      {
        source: '/sitemap(.*).xml',
        headers: [{ key: 'Cache-Control', value: 's-maxage=3600, stale-while-revalidate=600' }],
      },
      // Brand assets & PWA icons: 1 year immutable (Vercel CDN)
      {
        source: '/brand/(.*)',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/(.*\\.(?:png|jpg|jpeg|webp|avif|ico|svg|woff2))',
        headers: [{ key: 'Cache-Control', value: 'public, max-age=31536000, immutable' }],
      },
      {
        source: '/api/img',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=86400, s-maxage=604800, stale-while-revalidate=2592000',
          },
        ],
      },
      {
        source: '/haber/:path*',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, s-maxage=60, stale-while-revalidate=120, must-revalidate',
          },
        ],
      },
      // Service worker: always revalidate so clients pick up SW updates quickly
      {
        source: '/sw.js',
        headers: [
          { key: 'Cache-Control', value: 'public, max-age=0, must-revalidate' },
          { key: 'Service-Worker-Allowed', value: '/' },
          { key: 'Content-Type', value: 'application/javascript; charset=utf-8' },
        ],
      },
      // HTML document shell: short CDN TTL so Capacitor remote WebView
      // (server.url → https://www.nahaber.com) picks up UI after deploy.
      // Hashed /_next/static assets remain immutable (above).
      {
        source: '/feed',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, s-maxage=60, stale-while-revalidate=120, must-revalidate',
          },
        ],
      },
      {
        source: '/',
        headers: [
          {
            key: 'Cache-Control',
            value: 'public, max-age=0, s-maxage=60, stale-while-revalidate=120, must-revalidate',
          },
        ],
      },
      {
        source: '/manifest.webmanifest',
        headers: [
          { key: 'Content-Type', value: 'application/manifest+json; charset=utf-8' },
          { key: 'Cache-Control', value: 'public, max-age=3600' },
        ],
      },
      // Sports scores: 2 min CDN cache
      {
        source: '/api/sports/matches',
        headers: [{ key: 'Cache-Control', value: 's-maxage=120, stale-while-revalidate=60' }],
      },
      // Security headers
      {
        source: '/(.*)',
        headers: [
          { key: 'X-Content-Type-Options', value: 'nosniff' },
          { key: 'X-Frame-Options', value: 'SAMEORIGIN' },
          { key: 'Referrer-Policy', value: 'strict-origin-when-cross-origin' },
          // HSTS — 2 years + subdomains + preload-list eligible. Once this is
          // in production for ~30 days you can submit nahaber.com to
          // https://hstspreload.org so all browsers ship the upgrade.
          {
            key: 'Strict-Transport-Security',
            value: 'max-age=63072000; includeSubDomains; preload',
          },
          // Lock down browser feature surfaces we don't use — defence in depth
          // against a future XSS being able to pop up camera/mic/payment APIs.
          {
            key: 'Permissions-Policy',
            value: [
              'accelerometer=()',
              // YouTube reels embeds need cross-origin autoplay + EME (encrypted-media).
              'autoplay=(self "https://www.youtube.com" "https://www.youtube-nocookie.com" "https://player.vimeo.com" "https://www.dailymotion.com")',
              'camera=()',
              'clipboard-read=(self)',
              'clipboard-write=(self)',
              'display-capture=()',
              'document-domain=()',
              'encrypted-media=(self "https://www.youtube.com" "https://www.youtube-nocookie.com" "https://player.vimeo.com" "https://www.dailymotion.com")',
              'fullscreen=(self)',
              'gamepad=()',
              'geolocation=(self)',
              'gyroscope=()',
              'hid=()',
              'idle-detection=()',
              'magnetometer=()',
              'microphone=()',
              'midi=()',
              'payment=()',
              'picture-in-picture=(self)',
              'publickey-credentials-get=(self)',
              'screen-wake-lock=(self)',
              'serial=()',
              'sync-xhr=()',
              'usb=()',
              'web-share=(self)',
              'xr-spatial-tracking=()',
            ].join(', '),
          },
          {
            key: 'Content-Security-Policy',
            value: [
              "default-src 'self'",
              "script-src 'self' 'unsafe-inline' 'unsafe-eval' https://www.googletagmanager.com https://www.google-analytics.com https://va.vercel-scripts.com https://apis.google.com https://www.gstatic.com https://accounts.google.com https://www.google.com https://cdn.onesignal.com https://api.onesignal.com https://s3.tradingview.com https://charting-library.tradingview-widget.com https://static.tradingview.com https://pagead2.googlesyndication.com https://static.cloudflareinsights.com",
              "style-src 'self' 'unsafe-inline'",
              "img-src 'self' data: blob: https:",
              "media-src 'self' blob: https:",
              "font-src 'self' data:",
              "connect-src 'self' https://*.googleapis.com https://oauth2.googleapis.com https://www.googleapis.com https://identitytoolkit.googleapis.com https://securetoken.googleapis.com https://*.firebaseio.com wss://*.firebaseio.com https://firebasestorage.googleapis.com https://www.google-analytics.com https://vitals.vercel-insights.com https://nahaberapp.firebaseapp.com https://api.open-meteo.com https://air-quality-api.open-meteo.com https://*.onesignal.com https://onesignal.com wss://*.onesignal.com https://*.tradingview.com wss://*.tradingview.com https://cloudflareinsights.com",
              "worker-src 'self' blob:",
              "frame-src 'self' https://accounts.google.com https://www.google.com https://*.google.com https://*.firebaseapp.com https://nahaberapp.firebaseapp.com https://www.youtube.com https://www.youtube-nocookie.com https://player.vimeo.com https://www.dailymotion.com https://*.dailymotion.com https://player.twitch.tv https://clips.twitch.tv https://*.onesignal.com https://s3.tradingview.com https://*.tradingview.com",
              "frame-ancestors 'self'",
              "base-uri 'self'",
              "form-action 'self' https://accounts.google.com",
            ].join('; '),
          },
        ],
      },
      ...(SITE_CLOSED ? closedSiteHeaders() : []),
    ]
  },

  experimental: {
    optimizePackageImports: [
      'lucide-react',
      'framer-motion',
      'date-fns',
      '@firebase/firestore',
      '@vercel/analytics',
      '@vercel/speed-insights',
    ],
    // Client-side router cache — fewer full re-fetches on navigation (Next.js 15)
    staleTimes: {
      dynamic: 60,
      static: 600,
    },
  },
}

export default nextConfig
