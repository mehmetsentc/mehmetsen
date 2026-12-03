import { databaseUnavailableResponse } from '@/lib/adminApiError'
import { NextResponse } from 'next/server'
import { verifyCmsToken } from '@/lib/cmsAuthServer'
import { hasDatabaseUrl } from '@/db'
import { isNewsCrawlerEnabled } from '@/services/crawler/enabled'
import { DrizzleCrawlerStore } from '@/services/crawler/store/drizzle'
import { paginateSlice, parseSourceListQuery, matchesSourceQuery } from '@/services/crawler/editorial/query'
import { PHASE0_SEED_SOURCES } from '@/services/crawler/seedSources'
import { TURKEY_SOURCE_REGISTRY, turkeyRegistryToInsert } from '@/services/crawler/turkeyRegistry'
import { sondakikaCitySourceInputs } from '@/services/crawler/sondakika/registry'
import { tourismSourceInputs } from '@/services/crawler/tourism/registry'
import type { CrawlerSourceStatus, CrawlerQualityTier } from '@/services/crawler/types'
import { requirePauseReason } from '@/services/crawler/autoDraft/sourcePauseAudit'

export const runtime = 'nodejs'
export const dynamic = 'force-dynamic'

function dbOrError() {
  if (!hasDatabaseUrl()) {
    return NextResponse.json(
      { ...databaseUnavailableResponse({ enabled: isNewsCrawlerEnabled(), postgres: false, sources: null }), },
      { status: 503 }
    )
  }
  return null
}

export async function GET(request: Request) {
  const auth = await verifyCmsToken(request, 'news:read')
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const missing = dbOrError()
  if (missing) return missing
  const store = new DrizzleCrawlerStore()
  const sources = await store.listSources()
  const url = new URL(request.url)
  const query = parseSourceListQuery(url)
  const filtered = sources.filter((s) => matchesSourceQuery(s, query))
  const page = paginateSlice(filtered, query.page, query.pageSize)
  return NextResponse.json({
    enabled: isNewsCrawlerEnabled(),
    postgres: true,
    total: page.total,
    page: page.page,
    pageSize: page.pageSize,
    totalPages: page.totalPages,
    sources: page.items,
  })
}

export async function POST(request: Request) {
  const auth = await verifyCmsToken(request, 'system:settings')
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const missing = dbOrError()
  if (missing) return missing

  const store = new DrizzleCrawlerStore()
  const body = (await request.json().catch(() => null)) as Record<string, unknown> | null
  if (body?.seedTurkey === true) {
    const existing = await store.listSources()
    const have = new Set(existing.map((s) => s.registryKey).filter(Boolean) as string[])
    const domains = new Set(existing.map((s) => s.domain.toLowerCase()))
    const created = []
    for (const entry of TURKEY_SOURCE_REGISTRY) {
      if (have.has(entry.key) || domains.has(entry.domain.toLowerCase())) continue
      created.push(await store.insertSource(turkeyRegistryToInsert(entry)))
      domains.add(entry.domain.toLowerCase())
    }
    return NextResponse.json({ seeded: created.length, totalRegistry: TURKEY_SOURCE_REGISTRY.length })
  }

  // SONDAKIKA-81: 81 il sayfası kaynağı. Tekrar çalıştırılabilir (registryKey ile).
  // activate:true yeni kayıtları ACTIVE açar ve yalnız bu seed'in kendi duraklattıklarını
  // açar; elle duraklatılmış/devre dışı bırakılmış il kaynaklarına dokunmaz.
  if (body?.seedSondakikaCities === true) {
    const activate = body.activate === true
    const existing = await store.listSources()
    const byKey = new Map(existing.filter((s) => s.registryKey).map((s) => [s.registryKey as string, s]))
    let created = 0
    let activated = 0
    let unchanged = 0
    for (const input of sondakikaCitySourceInputs(activate ? 'ACTIVE' : 'PAUSED')) {
      const current = byKey.get(input.registryKey as string)
      if (!current) {
        await store.insertSource(input)
        created += 1
        continue
      }
      if (activate && current.status === 'PAUSED' && current.lastPauseReason === 'sondakika_81_seed_paused') {
        await store.updateSource(current.id, { status: 'ACTIVE', lastPauseReason: null })
        activated += 1
        continue
      }
      unchanged += 1
    }
    return NextResponse.json({ sondakikaCities: { created, activated, unchanged, total: created + activated + unchanged } })
  }

  // TOURISM-SRC-1: turizm kaynakları (TR + global). Tekrar çalıştırılabilir; yalnız bu seed'in
  // duraklattıklarını açar, elle duraklatılmış/devre dışı kaynaklara dokunmaz.
  if (body?.seedTourismSources === true) {
    const activate = body.activate === true
    const existing = await store.listSources()
    const byKey = new Map(existing.filter((s) => s.registryKey).map((s) => [s.registryKey as string, s]))
    let created = 0
    let activated = 0
    let unchanged = 0
    for (const input of tourismSourceInputs(activate ? 'ACTIVE' : 'PAUSED')) {
      const current = byKey.get(input.registryKey as string)
      if (!current) {
        await store.insertSource(input)
        created += 1
        continue
      }
      if (activate && current.status === 'PAUSED' && current.lastPauseReason === 'tourism_seed_paused') {
        await store.updateSource(current.id, { status: 'ACTIVE', lastPauseReason: null })
        activated += 1
        continue
      }
      unchanged += 1
    }
    return NextResponse.json({ tourismSources: { created, activated, unchanged, total: created + activated + unchanged } })
  }

  if (body?.approve === true) {
    const name = typeof body?.name === 'string' ? body.name.trim() : ''
    const domain = typeof body?.domain === 'string' ? body.domain.trim() : ''
    const baseUrl = typeof body?.baseUrl === 'string' ? body.baseUrl.trim() : ''
    if (!name || !domain || !baseUrl) {
      return NextResponse.json({ error: 'name, domain, baseUrl required' }, { status: 400 })
    }
    // aynı site iki kez eklenmesin (wired.com.tr ×2, kibrispostasi.com ×5 oluşmuştu)
    const bare = (d: string) => d.toLowerCase().replace(/^www\./, '')
    const dup = (await store.listSources()).find((x) => bare(x.domain) === bare(domain))
    if (dup) return NextResponse.json({ error: `Bu site zaten kayıtlı: ${dup.name} (${dup.status === 'ACTIVE' ? 'çalışıyor' : 'duraklatılmış'})`, existingId: dup.id }, { status: 409 })
    const rss = Array.isArray(body.rssUrls) ? body.rssUrls.map(String) : []
    const sitemaps = Array.isArray(body.sitemapUrls) ? body.sitemapUrls.map(String) : []
    // RSS / site haritası bulunamadıysa ana sayfadaki haber bağlantılarından okunur
    const listingOnly = !rss.length && !sitemaps.length
    const start = body.start === true
    const source = await store.insertSource({
      name,
      domain,
      baseUrl,
      city: typeof body.city === 'string' && body.city ? body.city : null,
      listingUrls: listingOnly ? [baseUrl] : [],
      countryCode: typeof body.countryCode === 'string' ? body.countryCode : 'TR',
      language: typeof body.language === 'string' ? body.language : 'tr',
      discoveryMethod: listingOnly ? ('LISTING' as never) : (body.discoveryMethod as never) || 'RSS',
      rssUrls: rss,
      sitemapUrls: sitemaps,
      crawlIntervalSeconds: typeof body.crawlIntervalSeconds === 'number' ? body.crawlIntervalSeconds : 360,
      articleFetchMode: (body.articleFetchMode as never) || 'HTTP',
      requiresJavascript: Boolean(body.requiresJavascript),
      qualityTier: (body.qualityTier as CrawlerQualityTier) || 'UNTESTED',
      // «Onayla ve başlat»: kaynak hemen taramaya girer
      status: start ? 'ACTIVE' : 'PAUSED',
      lastPauseReason: start ? null : 'manual_approve_paused',
    })
    if (body.scrape && typeof body.scrape === 'object') {
      const { saveSourceScrapeSettings } = await import('@/services/crawler/sourceSettings')
      await saveSourceScrapeSettings(source.id, body.scrape, auth.uid).catch(() => undefined)
    }
    return NextResponse.json({ source, approved: true, started: start })
  }

  if (body?.seed === true) {
    const existing = await store.listSources()
    if (existing.length) {
      return NextResponse.json({ error: 'Sources already exist', seeded: 0 }, { status: 409 })
    }
    const created = []
    for (const seed of PHASE0_SEED_SOURCES) {
      created.push(await store.insertSource(seed))
    }
    return NextResponse.json({ seeded: created.length, sources: created })
  }

  const name = typeof body?.name === 'string' ? body.name.trim() : ''
  const domain = typeof body?.domain === 'string' ? body.domain.trim() : ''
  const baseUrl = typeof body?.baseUrl === 'string' ? body.baseUrl.trim() : ''
  const countryCode = typeof body?.countryCode === 'string' ? body.countryCode.trim() : ''
  const language = typeof body?.language === 'string' ? body.language.trim() : ''
  if (!name || !domain || !baseUrl || !countryCode || !language) {
    return NextResponse.json({ error: 'name, domain, baseUrl, countryCode, language required' }, { status: 400 })
  }

  const source = await store.insertSource({
    name,
    domain,
    baseUrl,
    countryCode,
    countryName: typeof body?.countryName === 'string' ? body.countryName : null,
    city: typeof body?.city === 'string' ? body.city : null,
    language,
    sourceType: (body?.sourceType as never) || 'OTHER',
    discoveryMethod: (body?.discoveryMethod as never) || 'RSS',
    rssUrls: Array.isArray(body?.rssUrls) ? body.rssUrls.map(String) : [],
    sitemapUrls: Array.isArray(body?.sitemapUrls) ? body.sitemapUrls.map(String) : [],
    listingUrls: Array.isArray(body?.listingUrls) ? body.listingUrls.map(String) : [],
    crawlIntervalSeconds:
      typeof body?.crawlIntervalSeconds === 'number' ? body.crawlIntervalSeconds : 300,
    articleFetchMode: (body?.articleFetchMode as never) || 'HTTP',
    status: 'PAUSED',
    lastPauseReason: 'manual_create_paused',
  })
  return NextResponse.json({ source })
}

export async function PATCH(request: Request) {
  const auth = await verifyCmsToken(request, 'system:settings')
  if (!auth) return NextResponse.json({ error: 'Unauthorized' }, { status: 401 })
  const missing = dbOrError()
  if (missing) return missing

  const body = (await request.json().catch(() => null)) as {
    id?: string
    status?: CrawlerSourceStatus
    pauseReason?: string
    lastPauseReason?: string
  } | null
  if (!body?.id || !body.status) {
    return NextResponse.json({ error: 'id and status required' }, { status: 400 })
  }
  if (!['ACTIVE', 'PAUSED', 'DEGRADED', 'DISABLED'].includes(body.status)) {
    return NextResponse.json({ error: 'invalid status' }, { status: 400 })
  }
  const store = new DrizzleCrawlerStore()
  const existing = await store.getSource(body.id)
  if (!existing) return NextResponse.json({ error: 'Not found' }, { status: 404 })

  const patch: { status: CrawlerSourceStatus; lastPauseReason?: string | null } = {
    status: body.status,
  }
  if (body.status === 'PAUSED' || body.status === 'DEGRADED') {
    try {
      patch.lastPauseReason = requirePauseReason(
        body.pauseReason || body.lastPauseReason || (body.status === existing.status ? existing.lastPauseReason : null)
      )
    } catch {
      return NextResponse.json(
        { error: 'pauseReason required when pausing or degrading a source' },
        { status: 400 }
      )
    }
  } else if (body.status === 'ACTIVE') {
    patch.lastPauseReason = null
  }

  await store.updateSource(body.id, patch)
  return NextResponse.json({
    ok: true,
    id: body.id,
    status: body.status,
    lastPauseReason: patch.lastPauseReason ?? existing.lastPauseReason,
  })
}
