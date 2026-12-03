import { crawlerTickLimits, isGlobalCrawlerEnabled } from '../enabled'
import { cleanArticleImageUrls } from '../extract/imageCleanup'
import { resolveRawArticleGeo } from '../sondakika/geo'
import { SONDAKIKA_DOMAIN } from '../sondakika/registry'
import { discoverSource } from '../discovery/run'
import { extractArticleWithFallback, applyPersistExtractionBody } from '../extract/pipeline'
import { fetchRenderedHtml } from '../extract/browser'
import { fetchDocument, type FetchImpl } from '../http/fetchDocument'
import { canFetchUrl } from '../http/robots'
import { computeNextDiscoveryAt, shouldRetryStatus } from '../http/politeness'
import { computeSourceHealthScore, nextStatusForFailures } from '../health'
import { pickFairPending } from '../scheduler'
import { boilerplateRatio, linkDensity } from '../extract/confidence'
import type { NewsSourceRecord } from '../types'
import { evaluateExactDuplicate, hashesForArticle } from '../duplicate/engine'
import { simhashOf } from '../duplicate/hash'
import { evaluateAiCandidate } from '../gate/aiCandidate'
import { evaluateExtractionQuality } from '../gate/quality'
import { dispatchCrawlerArticleToNewsroom } from '../dispatch'
import { runClusterTick } from '../cluster/worker'
import { runMediaTick } from '../extract/mediaWorker'
import { extractEditorialImages } from '../extract/images'
import { persistArticleImages, recordImageMetrics } from '../extract/persistMedia'
import { logCrawler } from '../log'
import { persistDiscoveryArticleIdentity } from '../discovery/articleIdentity'
import { hostnameOf, normalizeArticleUrl, urlHashFor } from '../url/normalize'
import type { HostLookup } from '../url/ssrf'
import { DrizzleCrawlerStore, canUseDrizzleCrawlerStore } from '../store/drizzle'
import type { CrawlerStore } from '../store/types'
import type { CrawlerLogicalQueue } from '../types'
import { isMaintenanceLock } from '../ops/opsState'
import { readCrawlerOpsState, refreshRebuildProgress } from '../ops/opsPersist'

export interface CrawlerTickResult {
  enabled: boolean
  skipped?: boolean
  reason?: string
  sourcesChecked: number
  urlsInserted: number
  articlesFetched: number
  extractionSuccess: number
  duplicates: number
  aiCandidates: number
  aiAvoided: number
  aiRequests: number
  articlesClustered?: number
  clustersCreated?: number
  mediaChecked?: number
  /** Phase 4E.1 — structured auto-draft enqueue telemetry (no secrets/bodies). */
  autoDraft?: {
    mode: string
    cutoff: string | null
    candidatesScanned: number
    aiReady: number
    jobsCreated: number
    jobsSkipped: number
    skipReasons: Record<string, number>
    historicalBlocked: number
    duplicateBlocked: number
    publishedBlocked: number
    existingDraftBlocked: number
    budgetBlocked: number
    providerReady: boolean
    providerReason: string | null
    enqueueLimit: number
  }
  /** «Şimdi dene» (tek kaynak) — keşif ve çekilen haberlerin özeti */
  sourceRun?: {
    discovered: number
    inserted: number
    discoveryError: string | null
    pendingForSource: number
    articles: Array<{ id: string; title: string; quality: string; hasImage: boolean; url: string }>
    failures: Record<string, number>
  }
}

export async function runCrawlerTick(opts?: {
  store?: CrawlerStore
  fetchImpl?: FetchImpl
  lookup?: HostLookup
  now?: Date
  enabled?: boolean
  /**
   * «ŞİMDİ DENE» (3 Ara 2026): yalnız bu kaynak — zamanını beklemeden keşif + en çok `maxFetch` haber
   * çekilir; kümeleme, medya ve AI adımları atlanır (bir sonraki olağan turda yapılır).
   */
  onlySourceId?: string
  maxFetch?: number
}): Promise<CrawlerTickResult> {
  const enabled = opts?.enabled ?? isGlobalCrawlerEnabled()
  if (!enabled) {
    return emptyTick({ enabled: false, skipped: true, reason: 'GLOBAL_CRAWLER_ENABLED=false' })
  }

  let store = opts?.store
  if (!store) {
    if (!canUseDrizzleCrawlerStore()) {
      return emptyTick({ enabled: true, skipped: true, reason: 'DATABASE_URL missing' })
    }
    store = new DrizzleCrawlerStore()
  }

  const ops = await readCrawlerOpsState(store)
  if (isMaintenanceLock(ops)) {
    return emptyTick({ enabled: true, skipped: true, reason: 'CRAWLER_MAINTENANCE' })
  }

  const now = opts?.now ?? new Date()
  const fetchImpl = opts?.fetchImpl
  const lookup = opts?.lookup
  const limits = crawlerTickLimits()
  store.beginMetricBatch?.()
  const tickStarted = Date.now()
  const only = opts?.onlySourceId ?? null
  const onlySource = only ? await store.getSource(only) : null
  if (only && (!onlySource || onlySource.status === 'DISABLED')) {
    return emptyTick({ enabled: true, skipped: true, reason: onlySource ? 'source_disabled' : 'source_not_found' })
  }
  const sources = onlySource ? [onlySource] : await store.listDueSources(now, limits.maxSourcesPerTick)
  const run: NonNullable<CrawlerTickResult['sourceRun']> = { discovered: 0, inserted: 0, discoveryError: null, pendingForSource: 0, articles: [], failures: {} }
  const fail = (reason: string) => {
    if (only) run.failures[reason] = (run.failures[reason] ?? 0) + 1
  }
  let urlsInserted = 0
  let articlesFetched = 0
  let extractionSuccess = 0
  let duplicates = 0
  let aiCandidates = 0
  let aiAvoided = 0

  // Discovery gets at most a third of the tick; discovery of every due source
  // used to consume the whole budget and Ham Haberler stayed empty.
  // CRAWL-CADENCE-1: fetches stop early enough that clustering and media
  // still run in the same tick (they share the tick budget and were starved).
  const discoveryDeadline = tickStarted + Math.floor(limits.maxTickRuntimeMs / 3)
  const fetchDeadline =
    tickStarted +
    Math.max(
      Math.floor(limits.maxTickRuntimeMs / 2),
      limits.maxTickRuntimeMs - limits.maxClusterRuntimeMs - limits.maxMediaRuntimeMs,
    )
  for (const source of sources) {
    if (Date.now() > discoveryDeadline) break
    await store.incrementMetric('sources_checked', 1, now)
    const started = Date.now()
    try {
      const result = await discoverSource({
        source,
        store,
        fetchImpl,
        lookup,
      })
      urlsInserted += result.inserted
      if (only) {
        run.discovered = result.discovered
        run.inserted = result.inserted
        run.discoveryError = result.errorCode ?? null
      }
      const failures = result.errorCode && result.discovered === 0 ? source.consecutiveFailures + 1 : 0
      const next = computeNextDiscoveryAt(
        source.crawlIntervalSeconds,
        failures,
        result.inserted,
        now
      )
      const duration = Date.now() - started
      const health = computeSourceHealthScore({
        discoverySuccessRate: result.errorCode && !result.discovered ? 0 : 1,
        fetchSuccessRate: source.extractionSuccessRate ?? 0.5,
        extractionSuccessRate: source.extractionSuccessRate ?? 0.5,
        averageConfidence: 0.7,
        httpErrorRate: failures > 0 ? 1 : 0,
        duplicateRate: 0,
        freshArticleRate: result.inserted > 0 ? 1 : 0.4,
        requiresJavascript: source.requiresJavascript,
      })
      const auto = nextStatusForFailures(failures)
      const nextStatus =
        failures === 0
          ? source.status === 'PAUSED'
            ? 'PAUSED'
            : 'ACTIVE'
          : auto.status
      await store.updateSource(source.id, {
        lastDiscoveryAt: now,
        nextDiscoveryAt: next,
        lastSuccessfulDiscoveryAt: result.errorCode && !result.discovered ? source.lastSuccessfulDiscoveryAt : now,
        consecutiveFailures: failures,
        averageResponseMs: blend(source.averageResponseMs, duration),
        articlesDiscovered: source.articlesDiscovered + result.inserted,
        status: nextStatus,
        // Preserve pause reason when staying PAUSED; only set when auto-pause/degrade fires.
        lastPauseReason:
          auto.reason != null
            ? auto.reason
            : nextStatus === 'PAUSED' || nextStatus === 'DEGRADED'
              ? source.lastPauseReason
              : null,
        healthScore: health,
      })
      if (failures >= limits.degradeAfterFailures) await store.incrementMetric('failed_sources', 1, now)
    } catch (err) {
      const message = err instanceof Error ? err.message : 'discovery_failed'
      if (only) run.discoveryError = message.slice(0, 160)
      logCrawler({ sourceId: source.id, stage: 'discovery', errorCode: message })
      await store.updateSource(source.id, {
        lastDiscoveryAt: now,
        nextDiscoveryAt: computeNextDiscoveryAt(source.crawlIntervalSeconds, source.consecutiveFailures + 1, 0, now),
        consecutiveFailures: source.consecutiveFailures + 1,
      })
    }
  }

  // Newest pending first. Marking every paused URL in that pool used to spend
  // the whole tick on writes and left Ham Haberler empty.
  const pendingAll = await store.listPendingFetch(Math.max(limits.maxFetchPerTick * 20, only ? 600 : 100))
  const pendingPool = only ? pendingAll.filter((x) => x.sourceId === only) : pendingAll
  if (only) run.pendingForSource = pendingPool.length
  const sourceMap = new Map<string, NewsSourceRecord>()
  for (const item of pendingPool) {
    if (!sourceMap.has(item.sourceId)) {
      const src = await store.getSource(item.sourceId)
      if (src) sourceMap.set(item.sourceId, src)
    }
  }
  const fetchable: typeof pendingPool = []
  const parked: typeof pendingPool = []
  for (const item of pendingPool) {
    const source = sourceMap.get(item.sourceId)
    // tek kaynak denemesinde duraklatılmış kaynak da çekilir (editör elle denetliyor)
    if (!source || source.status === 'DISABLED' || (source.status === 'PAUSED' && !only)) {
      parked.push(item)
      continue
    }
    fetchable.push(item)
  }
  const pending = pickFairPending({
    pending: fetchable,
    sources: sourceMap,
    limit: only ? Math.max(1, Math.min(10, opts?.maxFetch ?? 6)) : limits.maxFetchPerTick,
    maxPerSource: only ? Math.max(1, Math.min(10, opts?.maxFetch ?? 6)) : limits.maxFetchPerSource,
    maxPerDomain: new Map([[SONDAKIKA_DOMAIN, limits.maxSondakikaFetchPerTick]]),
  })
  for (const item of pending) {
    if (Date.now() > fetchDeadline) break
    const source = sourceMap.get(item.sourceId) || (await store.getSource(item.sourceId))
    if (!source || source.status === 'DISABLED' || (source.status === 'PAUSED' && !only)) {
      await store.updateDiscoveredUrl(item.id, {
        status: 'FAILED',
        logicalQueue: 'FAILED_QUEUE',
        failureReason: !source || source.status === 'DISABLED' ? 'source_disabled' : 'source_paused',
      })
      continue
    }

    await store.updateDiscoveredUrl(item.id, {
      status: 'FETCHING',
      lastFetchAttempt: now,
      fetchAttempts: item.fetchAttempts + 1,
    })

    const robotsOk = await canFetchUrl({
      url: item.normalizedUrl,
      fetchImpl,
      lookup,
      policy: source.robotsPolicy,
      sourceId: source.id,
    })
    if (!robotsOk) {
      await store.updateDiscoveredUrl(item.id, {
        status: 'FAILED',
        logicalQueue: 'FAILED_QUEUE',
        failureReason: 'robots_disallow',
      })
      fail('robots.txt izin vermiyor')
      continue
    }

    const fetched = await fetchDocument({
      url: item.normalizedUrl,
      fetchImpl,
      lookup,
      sourceId: source.id,
      conditional: { etag: item.etag, lastModified: item.lastModified },
    })
    await store.incrementMetric('http_requests', 1, now)
    await store.incrementMetric('fetch_duration_ms_sum', fetched.durationMs, now)
    await store.incrementMetric('fetch_duration_count', 1, now)

    if (fetched.errorCode === 'SSRF_BLOCKED') {
      await store.updateDiscoveredUrl(item.id, {
        status: 'FAILED_SSRF',
        logicalQueue: 'FAILED_QUEUE',
        failureReason: 'ssrf',
      })
      fail('güvenlik engeli (adres)')
      continue
    }

    if (fetched.status === 404 || fetched.status === 410) {
      await store.updateDiscoveredUrl(item.id, {
        status: 'FAILED_404',
        logicalQueue: 'FAILED_QUEUE',
        failureReason: `http_${fetched.status}`,
      })
      fail(`sayfa bulunamadı (${fetched.status})`)
      continue
    }

    if (fetched.status === 429) {
      await store.incrementMetric('http_429', 1, now)
      const failures = source.consecutiveFailures + 1
      const auto = nextStatusForFailures(failures)
      await store.updateSource(source.id, {
        consecutiveFailures: failures,
        status: auto.status,
        lastPauseReason: auto.reason || 'http_429',
        nextDiscoveryAt: computeNextDiscoveryAt(source.crawlIntervalSeconds, failures, 0, now),
      })
    }

    if (!fetched.ok && !fetched.notModified) {
      const retry = shouldRetryStatus(fetched.status)
      await store.updateDiscoveredUrl(item.id, {
        status: retry && item.fetchAttempts + 1 < 4 ? 'PENDING_FETCH' : 'FAILED',
        logicalQueue: retry ? 'ARTICLE_FETCH_QUEUE' : 'FAILED_QUEUE',
        failureReason: fetched.errorCode || `http_${fetched.status}`,
        etag: fetched.etag,
        lastModified: fetched.lastModified,
      })
      fail(fetched.errorCode ? `bağlantı hatası (${fetched.errorCode})` : `HTTP ${fetched.status}`)
      continue
    }

    if (fetched.notModified) {
      await store.updateDiscoveredUrl(item.id, { status: 'FETCHED', logicalQueue: 'EXTRACTION_QUEUE' })
      continue
    }

    articlesFetched += 1
    await store.incrementMetric('articles_fetched', 1, now)

    let html = fetched.body
    let extracted = await extractArticleWithFallback(html, fetched.finalUrl, source.language)
    const wantsBrowser =
      source.articleFetchMode === 'BROWSER' ||
      (source.articleFetchMode === 'AUTO' &&
        (source.requiresJavascript || extracted.articleBodyText.length < 220))
    if (wantsBrowser) {
      const rendered = await fetchRenderedHtml({ url: fetched.finalUrl, sourceId: source.id })
      if (rendered.usedBrowser && rendered.html) {
        await store.incrementMetric('browser_requests', 1, now)
        html = rendered.html
        extracted = await extractArticleWithFallback(html, fetched.finalUrl, source.language)
      }
    }

    extracted = applyPersistExtractionBody(extracted, fetched.finalUrl)

    const hashes = hashesForArticle(extracted.title, extracted.articleBodyText)
    const simhash = extracted.articleBodyText ? simhashOf(extracted.articleBodyText) : null
    const canonical = extracted.canonicalUrl || normalizeArticleUrl(fetched.finalUrl)
    // SOURCE-DEDUP-1: all same-source-identity lookups are scoped by source.id. This is the
    // fix for the cross-source false-positive root cause (SOURCE-DEDUP-0, Root Cause C): two
    // different publishers legitimately producing identical wire-copy text must never be
    // collapsed into a same-source "duplicate" — only findRawByCanonicalUrl stays global,
    // since canonical URL is a publisher-page identity, not a text identity.
    const near = await store.recentRawForNearDup(source.id, limits.nearDupMaxCandidates, now)
    const existingNorm = await store.getDiscoveredByHash(item.urlHash)
    const rememberedContent = hashes.contentHash
      ? await store.findDiscoveredBySourceContentHash(source.id, hashes.contentHash)
      : null
    const rememberedTitle = hashes.titleHash
      ? await store.findDiscoveredBySourceTitleHash(source.id, hashes.titleHash)
      : null
    const dup = evaluateExactDuplicate({
      canonicalUrl: canonical,
      bodyText: extracted.articleBodyText,
      title: extracted.title,
      simhash,
      existingByNormalizedUrl: existingNorm && existingNorm.id !== item.id ? existingNorm.id : null,
      existingByCanonicalUrl: canonical ? (await store.findRawByCanonicalUrl(canonical))?.id ?? null : null,
      existingByContentHash: hashes.contentHash
        ? (await store.findRawByContentHash(source.id, hashes.contentHash))?.id ??
          (rememberedContent && rememberedContent.id !== item.id ? rememberedContent.id : null)
        : null,
      existingByTitleHash: hashes.titleHash
        ? (await store.findRawByTitleHash(source.id, hashes.titleHash))?.id ??
          (rememberedTitle && rememberedTitle.id !== item.id ? rememberedTitle.id : null)
        : null,
      nearCandidates: near,
    })

    const density = linkDensity(extracted.articleBodyHtml || html, extracted.articleBodyText)
    const boiler = boilerplateRatio(extracted.articleBodyText, extracted.title || '')
    const images = extractEditorialImages(html, fetched.finalUrl, {
      discoveryPrimaryImageCandidate: item.discoveryPrimaryImageCandidate,
    })
    const quality = evaluateExtractionQuality({
      title: extracted.title,
      body: extracted.articleBodyText,
      extractionConfidence: extracted.extractionConfidence,
      wordCount: extracted.wordCount,
      boilerplateRatio: boiler,
      linkDensity: density,
      hasPrimaryImage: Boolean(images.primary && images.primary.status === 'ACCEPTED'),
      primaryImageConfidence: images.primary?.imageConfidence ?? null,
      sourceHealth: source.healthScore,
      publishedAt: extracted.publishedAt || item.publishedAtHint,
      isDuplicateUrl: Boolean(dup),
      now,
    })
    const success = quality.status === 'GOOD' || quality.status === 'PARTIAL' || quality.status === 'LOW_CONFIDENCE'
    if (quality.status === 'GOOD') {
      extractionSuccess += 1
      await store.incrementMetric('extraction_success', 1, now)
    } else if (quality.status === 'LOW_CONFIDENCE' || quality.status === 'PARTIAL') {
      await store.incrementMetric('low_confidence', 1, now)
    } else {
      await store.incrementMetric('extraction_fail', 1, now)
    }
    if (quality.excludeFromEditorialFunnel) await store.incrementMetric('low_quality_excluded', 1, now)
    if (images.rssImageAgreement === 'agreed') await store.incrementMetric('rss_image_agreed', 1, now)
    if (images.rssImageAgreement === 'conflict') await store.incrementMetric('rss_image_conflict', 1, now)

    await persistDiscoveryArticleIdentity(store, item.id, {
      contentHash: hashes.contentHash,
      titleHash: hashes.titleHash,
    })

    if (dup) {
      fail('daha önce çekilmiş (tekrar)')
      duplicates += 1
      await store.incrementMetric('duplicates_removed', 1, now)
      await store.updateDiscoveredUrl(item.id, {
        status: 'DUPLICATE',
        canonicalUrl: canonical,
        logicalQueue: 'FAILED_QUEUE',
        failureReason: dup.reason,
        etag: fetched.etag,
        lastModified: fetched.lastModified,
      })
      await store.updateSource(source.id, {
        articlesFetched: source.articlesFetched + 1,
        extractionSuccessRate: blendRate(source.extractionSuccessRate, success),
      })
      logCrawler({
        sourceId: source.id,
        url: hostnameOf(item.normalizedUrl) ? item.normalizedUrl : undefined,
        stage: 'extract',
        durationMs: fetched.durationMs,
        httpStatus: fetched.status,
        extractionMethod: extracted.extractionMethod,
        confidence: extracted.extractionConfidence,
      })
      continue
    }

    const geo = resolveRawArticleGeo(source, extracted)
    // 4 Ara 2026: ana görsel + ekler son kez temizlenir (simge, tekrar, başka haberin görseli)
    const cleanImgs = cleanArticleImageUrls(
      images.primary?.status === 'ACCEPTED' ? images.primary.sourceUrl : extracted.mainImageUrl,
      extracted.imageUrls,
    )
    const raw = await store.insertRawArticle({
      sourceId: source.id,
      discoveredUrlId: item.id,
      originalUrl: item.url,
      normalizedUrl: item.normalizedUrl,
      canonicalUrl: canonical,
      urlHash: item.urlHash || urlHashFor(item.normalizedUrl),
      title: extracted.title,
      description: extracted.description,
      articleBodyText: extracted.articleBodyText || null,
      articleBodyHtml: extracted.articleBodyHtml || null,
      author: extracted.author,
      publishedAt: extracted.publishedAt || item.publishedAtHint,
      modifiedAt: extracted.modifiedAt,
      language: extracted.language,
      countryCode: source.countryCode,
      region: geo.region,
      city: geo.city,
      district: geo.district,
      mainImageUrl: cleanImgs[0] ?? null,
      imageUrls: cleanImgs,
      videoUrls: extracted.videoUrls,
      wordCount: extracted.wordCount,
      charCount: extracted.charCount,
      paragraphCount: extracted.paragraphCount,
      contentHash: hashes.contentHash,
      titleHash: hashes.titleHash,
      simhash,
      extractionMethod: extracted.extractionMethod,
      extractionConfidence: extracted.extractionConfidence,
      httpStatus: fetched.status,
      fetchDurationMs: fetched.durationMs,
      fetchedAt: now,
      isExactDuplicate: false,
      duplicateOfId: null,
      qualityStatus: quality.status,
      qualityGateReasons: quality.reasons,
      rssSnippetUsedAsBody: false,
      discoveryPrimaryImageCandidate: item.discoveryPrimaryImageCandidate,
      primaryImageConfidence: images.primary?.imageConfidence ?? null,
      boilerplateRatio: boiler,
      linkDensity: density,
    })

    if (only) {
      run.articles.push({
        id: raw.id,
        title: (extracted.title || '(başlıksız)').slice(0, 200),
        quality: quality.status,
        hasImage: Boolean(images.primary?.status === 'ACCEPTED' || extracted.mainImageUrl),
        url: item.normalizedUrl,
      })
    }
    try {
      await persistArticleImages(store, raw.id, images, now)
      await recordImageMetrics(store, images, now)
    } catch {
      await store.updateRawArticle(raw.id, { mediaStatus: 'FAILED', mediaExtractedAt: now })
      await store.incrementMetric('image_extraction_failed', 1, now)
    }

    await store.updateDiscoveredUrl(item.id, {
      status: quality.status === 'LOW_CONFIDENCE' ? 'LOW_CONFIDENCE' : quality.excludeFromCluster ? 'FAILED' : 'EXTRACTED',
      canonicalUrl: canonical,
      logicalQueue: quality.excludeFromCluster ? 'FAILED_QUEUE' : 'CLUSTER_QUEUE',
      failureReason: quality.excludeFromCluster ? quality.status : null,
      etag: fetched.etag,
      lastModified: fetched.lastModified,
    })

    const dispatch = dispatchCrawlerArticleToNewsroom({ articleId: raw.id, sourceId: source.id })
    if (dispatch.dispatched) {
      await store.incrementMetric('ai_requests', 1, now)
    }

    if (!quality.excludeFromCluster) {
      await store.updateRawArticle(raw.id, { clusterStatus: 'PENDING' })
    } else {
      await store.updateRawArticle(raw.id, { clusterStatus: 'SKIPPED' })
    }

    const cacheHit = hashes.contentHash
      ? await store.hasAiCache(hashes.contentHash, 'phase1-placeholder', 'none')
      : false
    const gate = evaluateAiCandidate({
      source,
      article: raw,
      clusterHasBetterEligible: false,
      cacheHit,
      now,
    })
    await store.updateRawArticle(raw.id, {
      aiEligibility: 'SKIPPED',
      aiSkipReason: dispatch.reason.slice(0, 80),
    })
    aiAvoided += 1
    await store.incrementMetric('ai_requests_avoided', 1, now)
    void gate

    await store.updateSource(source.id, {
      articlesFetched: source.articlesFetched + 1,
      extractionSuccessRate: blendRate(source.extractionSuccessRate, success),
    })

    logCrawler({
      sourceId: source.id,
      url: hostnameOf(item.normalizedUrl) ? item.normalizedUrl : undefined,
      stage: 'extract',
      durationMs: fetched.durationMs,
      httpStatus: fetched.status,
      extractionMethod: extracted.extractionMethod,
      confidence: extracted.extractionConfidence,
    })
  }

  if (only) {
    await store.flushMetricBatch?.()
    return {
      enabled: true,
      sourcesChecked: sources.length,
      urlsInserted,
      articlesFetched,
      extractionSuccess,
      duplicates,
      aiCandidates,
      aiAvoided,
      aiRequests: 0,
      sourceRun: run,
    }
  }

  // A few paused URLs per tick. Never ahead of fetches, and never the whole pool.
  let parkedMarked = 0
  for (const item of parked) {
    if (parkedMarked >= 10) break
    if (Date.now() > fetchDeadline) break
    const source = sourceMap.get(item.sourceId)
    await store.updateDiscoveredUrl(item.id, {
      status: 'FAILED',
      logicalQueue: 'FAILED_QUEUE',
      failureReason: !source || source.status === 'DISABLED' ? 'source_disabled' : 'source_paused',
    })
    parkedMarked += 1
  }

  const clustered = await runClusterTick({ store, now, startedAt: tickStarted })
  const media = await runMediaTick({ store, now, startedAt: tickStarted, fetchImpl, lookup })

  let providerCalls = 0
  let autoDraftTelemetry: CrawlerTickResult['autoDraft']
  try {
    const { runAiDispatchSafetyTick } = await import('../aiDispatch/tick')
    const { DrizzleAiDispatchStore, canUseDrizzleAiDispatchStore } = await import(
      '../aiDispatch/drizzleStore'
    )
    const dispatchStore = canUseDrizzleAiDispatchStore() ? new DrizzleAiDispatchStore() : undefined
    const dispatchTick = await runAiDispatchSafetyTick({
      crawlerStore: store,
      dispatchStore,
      now,
    })
    providerCalls = dispatchTick.providerCalls

    // Phase 4D/4E.1 controlled auto-draft — gated OFF by default; crawler continues regardless.
    const { runControlledAutoDraftTick } = await import('../autoDraft/pipeline')
    const { MemoryAiDispatchStore } = await import('../aiDispatch/store')
    const autoDraftTick = await runControlledAutoDraftTick({
      crawlerStore: store,
      aiStore: dispatchStore ?? new MemoryAiDispatchStore(),
      now,
    })
    autoDraftTelemetry = {
      mode: autoDraftTick.mode,
      cutoff: autoDraftTick.cutoffIso,
      candidatesScanned: autoDraftTick.candidatesScanned,
      aiReady: autoDraftTick.aiReady,
      jobsCreated: autoDraftTick.jobsCreated,
      jobsSkipped: autoDraftTick.jobsSkipped,
      skipReasons: autoDraftTick.skipReasons,
      historicalBlocked: autoDraftTick.historicalBlocked,
      duplicateBlocked: autoDraftTick.duplicateBlocked,
      publishedBlocked: autoDraftTick.publishedBlocked,
      existingDraftBlocked: autoDraftTick.existingDraftBlocked,
      budgetBlocked: autoDraftTick.budgetBlocked,
      providerReady: autoDraftTick.providerReady,
      providerReason: autoDraftTick.providerReason,
      enqueueLimit: autoDraftTick.enqueueLimit,
    }
  } catch (err) {
    logCrawler(
      { stage: 'ai_dispatch_tick', errorCode: 'ai_dispatch_tick_uncaught' },
      { message: err instanceof Error ? err.message : 'unknown' }
    )
  }

  const result: CrawlerTickResult = {
    enabled: true,
    sourcesChecked: sources.length,
    urlsInserted,
    articlesFetched,
    extractionSuccess,
    duplicates,
    aiCandidates,
    aiAvoided,
    aiRequests: providerCalls,
    articlesClustered: clustered.articlesClustered,
    clustersCreated: clustered.clustersCreated,
    mediaChecked: media.articlesChecked,
    ...(autoDraftTelemetry ? { autoDraft: autoDraftTelemetry } : {}),
  }

  if (ops.rebuildStatus === 'REDISCOVERING' || ops.rebuildStatus === 'PROCESSING' || ops.rebuildStatus === 'CLEANING') {
    await refreshRebuildProgress(store)
  }

  await store.flushMetricBatch?.()
  return result
}

function emptyTick(extra: Partial<CrawlerTickResult> & { enabled: boolean }): CrawlerTickResult {
  return {
    sourcesChecked: 0,
    urlsInserted: 0,
    articlesFetched: 0,
    extractionSuccess: 0,
    duplicates: 0,
    aiCandidates: 0,
    aiAvoided: 0,
    aiRequests: 0,
    ...extra,
  }
}

function blend(prev: number | null, sample: number): number {
  if (prev == null || prev <= 0) return sample
  return Math.round(prev * 0.7 + sample * 0.3)
}

function blendRate(prev: number | null, success: boolean): number {
  const sample = success ? 1 : 0
  if (prev == null) return sample
  return Number((prev * 0.8 + sample * 0.2).toFixed(4))
}

export function queueNameForStatus(status: string): CrawlerLogicalQueue {
  if (status === 'PENDING_FETCH' || status === 'FETCHING') return 'ARTICLE_FETCH_QUEUE'
  if (status === 'FETCHED') return 'EXTRACTION_QUEUE'
  if (status === 'EXTRACTED' || status === 'CLUSTER_PENDING') return 'CLUSTER_QUEUE'
  if (status === 'AI_ELIGIBLE' || status === 'AI_SKIPPED') return 'AI_CANDIDATE_QUEUE'
  return 'FAILED_QUEUE'
}
