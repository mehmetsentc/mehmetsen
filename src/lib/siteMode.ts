/**
 * SITE-CLOSED (kullanıcı kararı 30 Ara 2026): herkese açık gazete «Çok yakında» ekranındadır,
 * yönetim paneli admin.nahaber.com adresindedir.
 *
 * Kurallar next.config.ts içinde uygulanır (kök middleware.ts derlenmez). www üzerindeki
 * /api, medya, OAuth ve yasal sayfalar açık kalır: sosyal medya platformları görselleri ve
 * videoları oradan indirir, geri dönüş adresleri orada kayıtlıdır.
 *
 * Gazeteyi yeniden açmak: PUBLIC_SITE_OPEN=1 ortam değişkeni + yeniden derleme (bütün servisler).
 * Yalnız bağımlılıksız kod: bu dosyayı next.config.ts de okur.
 */
export const PANEL_HOST = 'admin.nahaber.com'
export const PANEL_ORIGIN = `https://${PANEL_HOST}`
export const CLOSED_PAGE = '/yakinda.html'

export function isPublicSiteClosed(env?: Record<string, string | undefined>): boolean {
  // Tam ad yazılır: next.config `env` değeri tarayıcı paketine yalnız bu biçimde girer.
  return (env ? env.PUBLIC_SITE_OPEN : process.env.PUBLIC_SITE_OPEN) !== '1'
}

/** Panelin kendi adresi (yerel deneme: admin.localhost). */
export function isPanelHost(host: string | null | undefined): boolean {
  const h = (host ?? '').split(',')[0]!.trim().split(':')[0]!.toLowerCase()
  return h === PANEL_HOST || h === 'admin.localhost'
}

/** Paylaşım metnine girecek haber bağlantısı: gazete kapalıyken bağlantı eklenmez. */
export function publicShareLink<T extends string | null | undefined>(url: T): T | undefined {
  return isPublicSiteClosed() ? undefined : url
}

/** Video kapanışındaki çağrı: gazete kapalıyken okur kapalı siteye gönderilmez. */
export function fullStoryCta(plural = false): string {
  if (isPublicSiteClosed()) return 'Takipte kalın'
  return plural ? 'Haberlerin tamamı' : 'Haberin tamamı'
}

// ── next.config.ts kuralları ────────────────────────────────────────────────

type HostMatch = { type: 'host'; value: string } | { type: 'header'; key: string; value: string }

/** Next `has` değerlerini ^…$ ile sabitler; kapı ve vekil zinciri eki isteğe bağlıdır. */
const TAIL = '(?::\\d+)?(?:,.*)?'
const NATIONAL = `(?:(?:(?:www|test)\\.)?nahaber\\.com|www\\.localhost)${TAIL}`
const PANEL = `admin\\.(?:nahaber\\.com|localhost)${TAIL}`
const ALL_PUBLIC = `(?:(?:(?:www|admin|test|antalya|canakkale)\\.)?nahaber\\.com|(?:www|admin|antalya|canakkale)\\.localhost)${TAIL}`

const hostVariants = (value: string): HostMatch[][] => [
  [{ type: 'host', value }],
  [{ type: 'header', key: 'x-forwarded-host', value }],
]

/**
 * Gazete kapalıyken de açık kalan yollar: panel, giriş, makine adresleri ve Meta/Google/TikTok
 * uygulama kayıtlarında yazılı dört yasal metin (gazete menüsü olmadan çizilir). Başka sayfa eklenmez.
 */
const OPEN_PREFIXES = [
  'api', '_next', '__', 'admin', 'social-studio', 'giris', 'login',
  'gizlilik', 'aydinlatma-metni', 'ayarlar/kosullar', 'sosyal-hesap-veri-silme',
  // Veri silme sayfasının yönlendirdiği, giriş isteyen iki ekran (haber göstermez)
  'settings/account/delete', 'ayarlar/hesap/sil', 'settings/social',
]
/** public/ altındaki dosyalar ve arama motoru doğrulama dosyaları (xml hariç: site haritası/RSS kapalı). */
const OPEN_FILES =
  '.*\\.(?:png|jpe?g|webp|avif|gif|svg|ico|woff2?|ttf|otf|css|js|json|txt|html|webmanifest|mp4|webm|mov|mp3|m4a|wav)$'
export const CLOSED_SOURCE = `/((?!(?:${OPEN_PREFIXES.join('|')})(?:/|$)|${OPEN_FILES}).*)`

/**
 * Yalnız gazete okurunun kullandığı API'ler: kapalıyken veritabanına ulaşmadan 410 döner.
 * Panel, SaaS, işçiler, platform bildirimleri (webhook, veri silme) ve medya adresleri bu listeye girmez.
 */
export const CLOSED_API_PREFIXES = [
  'ads', 'advertiser', 'authors', 'boxoffice', 'city/news', 'contact', 'debug/feed-pool', 'eczane', 'feed',
  'finance/bist', 'football/squad', 'football/standings', 'games', 'home', 'jobs/classified', 'marketplace', 'museums',
  'news/engagement', 'news/on-this-day', 'news/top', 'public', 'publishers', 'rss', 'skor',
  'sports/scoreboard', 'sports/transfermarkt', 'ugc', 'users/profile',
] as const
export const CLOSED_API_PAGE = '/api/kapali'

/** OAuth dönüşleri www'de kayıtlı; oturum ve bağlama çerezi panel adresinde. Sorgu aynen taşınır. */
const OAUTH_CALLBACKS = [
  '/api/admin/social/oauth/:platform/callback',
  '/api/admin/social/facebook-app/callback',
  '/api/admin/gmail/callback',
]

export function closedSiteRedirects(panelOrigin = PANEL_ORIGIN) {
  const toPanel = [
    ...['/admin', '/admin/:path*', '/social-studio', '/social-studio/:path*', '/giris', ...OAUTH_CALLBACKS].map((p) => [p, p] as const),
    ['/login', '/giris'] as const,
  ]
  return [
    ...hostVariants(NATIONAL).flatMap((has) =>
      toPanel.map(([source, dest]) => ({ source, has, destination: `${panelOrigin}${dest}`, permanent: false })),
    ),
    ...hostVariants(PANEL).map((has) => ({ source: '/', has, destination: '/admin', permanent: false })),
  ]
}

export function closedSiteRewrites() {
  return hostVariants(ALL_PUBLIC).flatMap((has) =>
    [
      ...['/', CLOSED_SOURCE].map((source) => ({ source, has, destination: CLOSED_PAGE })),
      ...CLOSED_API_PREFIXES.flatMap((p) => [`/api/${p}`, `/api/${p}/:path*`].map((source) => ({ source, has, destination: CLOSED_API_PAGE }))),
    ],
  )
}

export function closedSiteHeaders() {
  const cache = { key: 'Cache-Control', value: 'public, max-age=0, s-maxage=60, must-revalidate' }
  return hostVariants(ALL_PUBLIC).flatMap((has) => [
    { source: '/', has, headers: [cache] },
    // Ana sayfa marka aramasında kalır; eski haber adresleri dizinden düşer.
    { source: CLOSED_SOURCE.replace('/((?!', '/((?!$|'), has, headers: [cache, { key: 'X-Robots-Tag', value: 'noindex' }] },
  ])
}
