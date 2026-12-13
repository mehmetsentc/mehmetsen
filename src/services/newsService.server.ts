import type { QueryDocumentSnapshot } from 'firebase-admin/firestore'
import { unstable_cache } from 'next/cache'
import { getAdminFirestore } from '@/lib/firebase/admin'
import { Collections } from '@/lib/firebase/collections'
import { filterPostsByFeedSource, type FeedSource } from '@/lib/feedSource'
import { isPubliclyVisibleStatus, formatPublicSourceLabel } from '@/lib/postUtils'
import { NEWS_COLLECTION } from '@/lib/newsQueries'
import { newsDocToPost, type NewsDocument } from '@/lib/newsMapper'
import {
  newsCardFields,
  newsDayFeedFields,
  selectNewsCardFields,
  selectNewsDayFeedFields,
} from '@/lib/news/cardFirestoreFields'
import {
  mirrorReadEnabled,
  loadMirrorAuthorDocs,
  loadMirrorFeedDocs,
  loadMirrorTagDocs,
  mirrorRowsAsDocs,
  type MirrorFeedSpec,
} from '@/services/newsMirror/newsMirrorReads'
import { docToNewsItem, slimNewsItemForFeed, slimNewsItemsForFeed } from '@/lib/newsItemUtils'
import {
  CATEGORY_STORY_WINDOW_MS,
  groupNewsByCategory,
  type CategoryStoryGroup,
} from '@/lib/home/categoryStories'
import {
  canAppearInHomepage,
  classifyPublicRead,
  comparePublicReadPriority,
  logPublicReadClassCounts,
  tallyPublicReadClasses,
  type PublicReadArticleMeta,
} from '@/services/editorial/publicReadPolicy'
import { isNationalBreakingEligible, isNationalFeaturedEligible } from '@/lib/featuredScope'
import {
  isExcludedFromCityLocalPrimaryFeed,
  isExcludedFromHomepageMainSlots,
} from '@/lib/gastronomyRouting'
import { getHomeFeedCategoryFamily, isYerelHomepageExcluded } from '@/constants/config'
import { TURKISH_PROVINCES } from '@/constants/cities'
import { findSeedEditorSpecBySlug } from '@/lib/ai/editorial/aiEditorService'
import { findCityCategoryEditorByAuthorUid } from '@/lib/ai/editorial/seedCityCategoryEditors'
import type { SeedEditorSpec } from '@/lib/ai/editorial/seedEditors'
import { syntheticAiAuthorUid } from '@/types/aiEditor'
import { pickTrending, pickTrendFeed, rankFeedHotAware } from '@/lib/feedRanking'
import {
  addTurkeyDays,
  isTurkeyYmd,
  turkeyDayBounds,
} from '@/lib/turkeyCalendar'
import type { Post } from '@/types/post'
import { tagLookupVariants } from '@/lib/tags'
import type { FeedSliderItem } from '@/types/feedSlider'
import { getCanonicalNewsBySlug } from '@/lib/canonical/canonicalEligibility'

/**
 * FinOps 13 Dec (Firebase exit G2): public feed lists read from Neon news_read_mirror
 * when `mirror_read_feed` is on (env NEWS_PG_READ_FEED=0 is the kill switch).
 * Any mirror error falls back to the original Firestore query.
 */
async function feedDocs(
  spec: MirrorFeedSpec,
  firestore: () => Promise<QueryDocumentSnapshot[]>
): Promise<QueryDocumentSnapshot[]> {
  if (await mirrorReadEnabled('feed')) {
    try {
      return mirrorRowsAsDocs<QueryDocumentSnapshot>(await loadMirrorFeedDocs(spec))
    } catch (mirrorError) {
      console.warn('[newsService.server] mirror feed read failed, using Firestore:', mirrorError)
    }
  }
  return firestore()
}
import {
  HOME_CATEGORY_RAILS,
  HOME_CATEGORY_RAIL_FETCH,
  HOME_CATEGORY_PORTAL_FETCH,
  HOME_CATEGORY_RAIL_GUNDEM_FETCH,
  HOME_CATEGORY_DESKTOP_CARDS,
  HOME_FEED_SSR_RAILS,
  HOME_FEATURED_LIMIT,
  type HomeCategorySlug,
  type HomeFeedInitialData,
  type NewsItem,
} from '@/types/newsItem'

export type { FeedSliderItem }
export { HOME_FEATURED_LIMIT }

function mapSliderItem(id: string, data: NewsDocument): FeedSliderItem | null {
  const title = data.title?.trim()
  if (!title) return null

  const raw =
    data.coverImageUrl?.trim() ||
    data.thumbnail?.trim() ||
    null

  return {
    id,
    title,
    slug: data.slug?.trim() || id,
    imageUrl: raw && raw.length > 5 ? raw : null,
    categoryId: data.categoryId?.trim() || data.category?.trim() || '',
    publishedAt: Number(data.publishedAt ?? 0),
    sourceUrl: data.sourceUrl?.trim() || null,
  }
}

async function queryPublishedByCategory(
  categoryId: string,
  itemLimit: number
): Promise<QueryDocumentSnapshot[]> {
  const db = getAdminFirestore()

  try {
    const family = getHomeFeedCategoryFamily(categoryId)
    const baseQuery = db.collection(NEWS_COLLECTION).where('status', '==', 'published')
    return await feedDocs(
      { categoryIds: family.length > 1 ? family : [categoryId], limit: itemLimit, fields: newsCardFields() },
      async () =>
        (
          await selectNewsCardFields(
            (
              family.length > 1
                ? baseQuery.where('categoryId', 'in', family)
                : baseQuery.where('categoryId', '==', categoryId)
            )
              .orderBy('publishedAt', 'desc')
              .limit(itemLimit)
          ).get()
        ).docs
    )
  } catch (error) {
    const code = (error as { code?: number }).code
    if (code === 8) {
      console.warn('[newsService.server] Firestore quota exceeded (RESOURCE_EXHAUSTED) — returning []')
      return []
    }
    console.warn('[newsService.server] category query failed — returning []:', error)
    return []
  }
}

const BREAKING_FRESH_WINDOW_MS = 2 * 60 * 60 * 1000

function isFreshBreakingItem(publishedAt: number, now = Date.now()): boolean {
  if (!publishedAt) return false
  return now - publishedAt <= BREAKING_FRESH_WINDOW_MS
}

async function fetchBreakingSliderRaw(scanLimit: number): Promise<FeedSliderItem[]> {
  const db = getAdminFirestore()
  try {
    const docs = await feedDocs({ flag: 'isBreaking', limit: scanLimit }, async () =>
      (
        await db
          .collection(NEWS_COLLECTION)
          .where('status', '==', 'published')
          .where('isBreaking', '==', true)
          .orderBy('publishedAt', 'desc')
          .limit(scanLimit)
          .get()
      ).docs
    )
    const items = docs
      .map((doc) => {
        const data = doc.data() as NewsDocument
        if (
          !isNationalBreakingEligible({
            categoryId: data.categoryId,
            category: data.category,
            originalCategoryId: data.originalCategoryId,
          })
        ) {
          return null
        }
        return mapSliderItem(doc.id, data)
      })
      .filter((item): item is FeedSliderItem => item !== null)
    if (items.length > 0) return items
  } catch (error) {
    console.warn('[newsService.server] breaking slider query failed:', error)
  }
  try {
    const docs = await feedDocs({ categoryIds: ['son-dakika'], limit: scanLimit }, async () =>
      (
        await db
          .collection(NEWS_COLLECTION)
          .where('status', '==', 'published')
          .where('categoryId', '==', 'son-dakika')
          .orderBy('publishedAt', 'desc')
          .limit(scanLimit)
          .get()
      ).docs
    )
    return docs
      .map((doc) => {
        const data = doc.data() as NewsDocument
        if (
          !isNationalBreakingEligible({
            categoryId: data.categoryId,
            category: data.category,
            originalCategoryId: data.originalCategoryId,
          })
        ) {
          return null
        }
        return mapSliderItem(doc.id, data)
      })
      .filter((item): item is FeedSliderItem => item !== null)
  } catch (error) {
    console.warn('[newsService.server] son-dakika slider query failed:', error)
    return []
  }
}

const getBreakingSliderCached = unstable_cache(
  (scanLimit: number) => fetchBreakingSliderRaw(scanLimit),
  ['breaking-slider-v2'],
  { revalidate: 120, tags: ['breaking-news'] }
)

export async function getBreakingSliderItems(itemLimit = 5): Promise<FeedSliderItem[]> {
  const scanLimit = Math.max(itemLimit * 4, 20)
  const now = Date.now()
  const raw = await getBreakingSliderCached(scanLimit)
  return raw.filter((item) => isFreshBreakingItem(item.publishedAt, now)).slice(0, itemLimit)
}

const getFeedSliderCached = unstable_cache(
  async (categoryId: string, fetchLimit: number) => {
    const docs = await queryPublishedByCategory(categoryId, fetchLimit)
    return docs
      .map((doc) => mapSliderItem(doc.id, doc.data() as NewsDocument))
      .filter((item): item is FeedSliderItem => item !== null)
      .filter((item) => item.categoryId !== 'son-dakika')
  },
  ['feed-slider-v1'],
  { revalidate: 300, tags: ['feed-slider'] }
)

export async function getFeedSliderItems(
  categoryId: string,
  itemLimit = 5
): Promise<FeedSliderItem[]> {
  const items = await getFeedSliderCached(categoryId, itemLimit + 8)
  return items.slice(0, itemLimit)
}

const getFeedTimelineCached = unstable_cache(
  async (categoryId: string, fetchLimit: number, feedSource: FeedSource) => {
    const docs = await queryPublishedByCategory(categoryId, fetchLimit)
    const posts = docs
      .map((doc) => newsDocToPost(doc.id, doc.data() as NewsDocument))
      .filter((post): post is Post => post !== null)
      .filter((post) => isPubliclyVisibleStatus(post.status))
    return filterPostsByFeedSource(posts, feedSource)
  },
  ['feed-timeline-v1'],
  { revalidate: 300, tags: ['feed-timeline'] }
)

export async function getFeedTimelinePosts(
  categoryId: string,
  itemLimit = 10,
  feedSource: FeedSource = 'nahaber'
): Promise<Post[]> {
  const posts = await getFeedTimelineCached(categoryId, itemLimit + 5, feedSource)
  return posts.slice(0, itemLimit)
}

export async function getNewsById(id: string): Promise<Post | null> {
  try {
    const snap = await getAdminFirestore().collection(NEWS_COLLECTION).doc(id).get()
    if (!snap.exists) return null
    return newsDocToPost(snap.id, snap.data() as NewsDocument)
  } catch (error) {
    console.warn('[newsService.server] getNewsById failed:', error)
    return null
  }
}

/**
 * Fuzzy slug fallback: when exact slug match fails, strip all hyphens and
 * compare against a prefix-scoped set of candidates.  This handles the common
 * case where apostrophe handling produces "tlye" in the DB but "tl-ye" in an
 * inbound link (or vice-versa).  The page handler already 301-redirects to
 * the canonical slug when `post.slug !== requestedSlug`.
 */
async function findByNormalizedSlug(slug: string): Promise<Post | null> {
  const norm = slug.replace(/-/g, '')
  const prefixLen = Math.min(20, Math.floor(slug.length * 0.4))
  if (prefixLen < 6) return null
  const prefix = slug.slice(0, prefixLen)

  try {
    const snap = await getAdminFirestore()
      .collection(NEWS_COLLECTION)
      .where('slug', '>=', prefix)
      .where('slug', '<=', prefix + '\uf8ff')
      .limit(10)
      .get()

    for (const doc of snap.docs) {
      const data = doc.data() as NewsDocument
      if ((data.slug || '').replace(/-/g, '') === norm) {
        return newsDocToPost(doc.id, data)
      }
    }
  } catch (error) {
    console.warn('[newsService.server] findByNormalizedSlug failed:', error)
  }
  return null
}

/** Firestore lookup by slug, then id, then normalized slug. Uncached. */
async function loadLegacyNewsBySlug(slug: string): Promise<Post | null> {
  try {
    const snap = await getAdminFirestore()
      .collection(NEWS_COLLECTION)
      .where('slug', '==', slug)
      .limit(1)
      .get()

    if (!snap.empty) {
      const doc = snap.docs[0]!
      return newsDocToPost(doc.id, doc.data() as NewsDocument)
    }
  } catch (error) {
    console.warn('[newsService.server] getLegacyNewsBySlug query failed:', error)
  }

  const byId = await getNewsById(slug)
  if (byId) return byId

  return findByNormalizedSlug(slug)
}

export const getLegacyNewsBySlugCached = unstable_cache(
  async (slug: string): Promise<Post | null> => loadLegacyNewsBySlug(slug),
  ['legacy-news-by-slug-v1'],
  { revalidate: 300, tags: ['news-post'] }
)

/**
 * Legacy Firestore-only news lookup for approved historical / non-canonical surfaces.
 * Strictly decoupled from canonical /haber/[slug] public routes.
 */
export async function getLegacyNewsBySlug(slug: string): Promise<Post | null> {
  const normalized = slug.trim()
  if (!normalized) return null

  let decoded = normalized
  try {
    decoded = decodeURIComponent(normalized).trim()
  } catch {}

  const post = await getLegacyNewsBySlugCached(decoded)
  if (!post && decoded !== normalized) {
    return getLegacyNewsBySlugCached(normalized)
  }
  return post
}

/**
 * News lookup by slug.
 * 1. Resolves PostgreSQL canonical *published* news first (highest priority).
 * 2. Falls back to Firestore published news so all site feeds, categories, and city network articles resolve correctly without 404s.
 *
 * P18.3 split-brain: PG draft does NOT match step 1 (`canonicalPublishedWhere`),
 * so Firestore published continuity remains for the same identity. PG drafts are
 * never exposed publicly. When PG is published, PG wins.
 */
async function loadNewsBySlug(slug: string): Promise<Post | null> {
  const normalized = slug.trim()
  if (!normalized) return null

  // 1. PostgreSQL canonical authority (highest priority)
  const canonical = await getCanonicalNewsBySlug(normalized)
  if (canonical) return canonical

  // 2. Fallback to Firestore published news (city network, local, category feeds)
  let decoded = normalized
  try {
    decoded = decodeURIComponent(normalized).trim()
  } catch {}

  // FinOps 13 Nov: uncached here. This runs inside the 24h news-by-slug cache; the
  // nested legacy cache (5 min, 'news-post') attached that pipeline-busted tag to
  // every /haber page that read it.
  const post = await loadLegacyNewsBySlug(decoded)
  if (!post && decoded !== normalized) {
    return loadLegacyNewsBySlug(normalized)
  }
  return post
}

export async function getNewsBySlug(slug: string): Promise<Post | null> {
  const normalized = slug.trim()
  if (!normalized) return null
  return unstable_cache(
    () => loadNewsBySlug(normalized),
    ['news-by-slug-v1', normalized],
    // FinOps 2 Oct: no global 'news-post' tag. Every auto-publish dropped every
    // article's cache, so each bot/user view re-read Firestore and Postgres
    // (~11k PG lookups/day, ~0.02% hits). Publish/edit/unpublish paths all call
    // revalidatePublishedNews(slug), which drops this article's own tag.
    // FinOps 13 Nov: 24h (was 1h), matching the page. Edits/unpublishes drop `news:{slug}`.
    { revalidate: 86400, tags: [`news:${normalized}`] }
  )()
}

function mapAdminDocs(docs: QueryDocumentSnapshot[]): NewsItem[] {
  return docs
    .map((doc) => docToNewsItem(doc.id, doc.data() as Record<string, unknown>, { mode: 'list' }))
    .filter((item): item is NewsItem => item !== null)
}

let lastSuccessfulPool: NewsItem[] | null = null
let lastSuccessfulPoolAt = 0

async function fetchHomeNewsPool(poolSize: number): Promise<NewsItem[]> {
  try {
    const docs = await feedDocs({ limit: poolSize, fields: newsCardFields() }, async () =>
      (
        await selectNewsCardFields(
          getAdminFirestore()
            .collection(NEWS_COLLECTION)
            .where('status', '==', 'published')
            .orderBy('publishedAt', 'desc')
            .limit(poolSize)
        ).get()
      ).docs
    )
    const items = mapAdminDocs(docs)
    if (items.length > 0) {
      lastSuccessfulPool = items
      lastSuccessfulPoolAt = Date.now()
    }
    return items
  } catch (error) {
    const code = (error as { code?: number }).code
    const message = error instanceof Error ? error.message : String(error)
    if (code === 8 || message.includes('RESOURCE_EXHAUSTED')) {
      console.warn('[newsService.server] pool quota exhausted; serving cached fallback')
    } else {
      console.warn('[newsService.server] getHomeNewsPool failed:', error)
    }
    if (lastSuccessfulPool && Date.now() - lastSuccessfulPoolAt < 30 * 60 * 1000) {
      return lastSuccessfulPool
    }
    return []
  }
}

const getHomeNewsPoolCached = unstable_cache(
  async (poolSize: number) => fetchHomeNewsPool(poolSize),
  ['home-news-pool-v5'],
  { revalidate: 300, tags: ['home-feed'] }
)

async function getHomeNewsPool(poolSize = 40): Promise<NewsItem[]> {
  return getHomeNewsPoolCached(poolSize)
}

function newsItemReadMeta(item: NewsItem): PublicReadArticleMeta {
  return {
    id: item.id,
    title: item.title,
    status: item.status ?? 'published',
    slug: item.slug,
    visibility: item.visibility,
    publicationAuthority: item.publicationAuthority,
    publishedBy: item.publishedBy,
    approvedBy: item.approvedBy,
    authorId: item.authorId,
    aiAutoPublished: item.aiAutoPublished,
    needsReview: item.needsReview,
    needsAdminReview: item.needsAdminReview,
    seoNoindex: item.seoNoindex,
    publisherType: item.publisherType,
    fromCanonicalPg: false,
  }
}

function isHomepageEligibleItem(item: NewsItem): boolean {
  const cat = item.category?.trim() ?? ''
  if (cat && isYerelHomepageExcluded(cat)) return false
  // Gastronomi never fills güncel / latest / breaking / trending main slots
  if (isExcludedFromHomepageMainSlots(cat)) return false
  // P18.3 — exclude LEGACY_QUARANTINED / NOT_PUBLIC from homepage discovery
  const cls = classifyPublicRead(newsItemReadMeta(item))
  if (!canAppearInHomepage(cls)) return false
  return true
}

/** Prefer CANONICAL → SYSTEM_ALERT → LEGACY_ALLOWED, then newer publish time. */
function compareHomepagePriority(a: NewsItem, b: NewsItem): number {
  const classCmp = comparePublicReadPriority(newsItemReadMeta(a), newsItemReadMeta(b))
  if (classCmp !== 0) return classCmp
  const aPub = Date.parse(a.publishedAt ?? a.createdAt ?? '') || 0
  const bPub = Date.parse(b.publishedAt ?? b.createdAt ?? '') || 0
  return bPub - aPub
}

function isBreakingPoolItem(item: NewsItem): boolean {
  if (item.articleFormat === 'column' || item.articleFormat === 'analysis') return false
  return item.breaking === true || item.category === 'son-dakika'
}

function bucketBreaking(pool: NewsItem[], limit: number): NewsItem[] {
  return pool
    .filter(
      (item) =>
        isHomepageEligibleItem(item) &&
        isBreakingPoolItem(item) &&
        isNationalBreakingEligible({
          category: item.category,
          originalCategoryId: item.originalCategoryId,
        })
    )
    .slice(0, limit)
}

/** CMS pin time first; missing featuredAt falls back to publish time (legacy RSS pins). */
function compareFeaturedPriority(a: NewsItem, b: NewsItem): number {
  const aPub = Date.parse(a.publishedAt ?? a.createdAt ?? '') || 0
  const bPub = Date.parse(b.publishedAt ?? b.createdAt ?? '') || 0
  const aPin = Date.parse(a.featuredAt ?? '') || aPub
  const bPin = Date.parse(b.featuredAt ?? '') || bPub
  if (aPin !== bPin) return bPin - aPin
  return bPub - aPub
}

/**
 * CMS “Öne Çıkan” — kategori bağımsız, yalnızca `featured === true`.
 * Yerel kategori ağacı pinleri ulusal ana sayfaya girmez (şehir sayfasına gider).
 * Kıbrıs/KKTC kategori ağacı pinleri yalnızca Kıbrıs sayfalarında görünür.
 * citySlug tek başına dışlamaz — Gündem/Son Dakika + şehir ulusal kalır.
 * Gündem filler yok; haber kendi kategori rayında ayrıca kalır.
 */
function bucketFeatured(pool: NewsItem[], limit: number, pinned: NewsItem[] = []): NewsItem[] {
  const isNationalPin = (p: NewsItem) =>
    p.featured === true &&
    isNationalFeaturedEligible({ category: p.category })
  const featuredPinned = pinned.filter(isNationalPin)
  const featuredPool = pool.filter(isNationalPin)
  const candidates = [...featuredPinned, ...featuredPool].sort(compareFeaturedPriority)
  const seen = new Set<string>()
  const ordered: NewsItem[] = []
  for (const item of candidates) {
    if (seen.has(item.id)) continue
    seen.add(item.id)
    ordered.push(item)
    if (ordered.length >= limit) break
  }
  return ordered
}

async function fetchFeaturedNews(limit: number): Promise<NewsItem[]> {
  const db = getAdminFirestore()
  // Moderate scan: first query already uses featuredAt index for recently-pinned articles.
  // Second (publishedAt) fallback only needs to cover recent publishes, not all history.
  const scan = Math.max(limit * 5, 60)

  const byId = new Map<string, NewsItem>()

  const mergeDocs = (docs: QueryDocumentSnapshot[]) => {
    for (const item of mapAdminDocs(docs)) {
      if (!item.featured) continue
      // Yerel-category featured pins belong on city homepages, not nahaber.com.
      if (!isNationalFeaturedEligible({ category: item.category })) {
        continue
      }
      byId.set(item.id, item)
    }
  }

  // Prefer pin time when indexed (status + featured + featuredAt).
  // Docs missing featuredAt are omitted by this query — merge a second scan.
  try {
    mergeDocs(
      await feedDocs({ flag: 'featured', order: 'featuredAt', limit: scan, fields: newsCardFields() }, async () =>
        (
          await selectNewsCardFields(
            db.collection(NEWS_COLLECTION)
            .where('status', '==', 'published')
            .where('featured', '==', true)
            .orderBy('featuredAt', 'desc')
            .limit(scan)
          ).get()
        ).docs
      )
    )
  } catch (error) {
    console.warn('[newsService.server] featuredAt order failed, using publishedAt scan:', error)
  }

  try {
    mergeDocs(
      await feedDocs({ flag: 'featured', limit: scan, fields: newsCardFields() }, async () =>
        (
          await selectNewsCardFields(
            db.collection(NEWS_COLLECTION)
            .where('status', '==', 'published')
            .where('featured', '==', true)
            .orderBy('publishedAt', 'desc')
            .limit(scan)
          ).get()
        ).docs
      )
    )
  } catch (error) {
    console.warn('[newsService.server] featured query failed, trying isEditorPick:', error)
    try {
      const snap = await selectNewsCardFields(
        db.collection(NEWS_COLLECTION)
        .where('status', '==', 'published')
        .where('isEditorPick', '==', true)
        .orderBy('publishedAt', 'desc')
        .limit(scan)
        ).get()
      mergeDocs(snap.docs)
    } catch (err2) {
      console.warn('[newsService.server] isEditorPick featured query failed:', err2)
    }
  }

  return [...byId.values()].sort(compareFeaturedPriority).slice(0, limit)
}

const getFeaturedNewsCached = unstable_cache(
  async (limit: number) => fetchFeaturedNews(limit),
  ['home-featured-v12'],
  { revalidate: 600, tags: ['home-feed'] }
)

function bucketLatest(pool: NewsItem[], limit: number, now: number): NewsItem[] {
  const fresh = pool.filter((item) => !isBreakingPoolItem(item))
  // Hot rank within class, then prefer CANONICAL → SYSTEM_ALERT → LEGACY_ALLOWED
  const ranked = rankFeedHotAware(fresh, now)
  return [...ranked].sort(compareHomepagePriority).slice(0, limit)
}

function bucketTrending(pool: NewsItem[], limit: number, now: number): NewsItem[] {
  // 1) Gerçek trend haberleri: görüntülenme/etkileşim skoruna göre
  const trending = pickTrending(pool, limit, undefined, now)

  if (trending.length >= limit) return trending

  // 2) Etkileşim verisi yetersizse (yeni site) — daha düşük eşikle dene
  const relaxed = pickTrending(pool, limit, {
    minEngagement: 1,
    requireImage: true,
    excludeBreaking: true,
    maxAgeHours: 72,
  }, now)

  const seen = new Set(trending.map((i) => i.id))
  const merged = [...trending]
  for (const item of relaxed) {
    if (merged.length >= limit) break
    if (!seen.has(item.id)) { seen.add(item.id); merged.push(item) }
  }

  if (merged.length >= limit) return merged

  // 3) Hâlâ yetersizse gündem haberlerinden tamamla (en yeniden en eskiye)
  const gundemFallback = pool
    .filter((item) => item.category === 'gundem' && !!item.imageUrl && !seen.has(item.id))
    .sort((a, b) => {
      const ta = a.publishedAt ? Date.parse(a.publishedAt) : 0
      const tb = b.publishedAt ? Date.parse(b.publishedAt) : 0
      return tb - ta
    })

  for (const item of gundemFallback) {
    if (merged.length >= limit) break
    seen.add(item.id)
    merged.push(item)
  }

  return merged
}

function bucketTrendFeed(pool: NewsItem[], limit: number, now: number): NewsItem[] {
  return pickTrendFeed(pool, limit, now)
}

function bucketMostRead(pool: NewsItem[], limit: number): NewsItem[] {
  const withViews = pool.filter((p) => typeof p.views === 'number' && (p.views ?? 0) > 0)
  if (withViews.length === 0) return pool.slice(0, limit)
  return [...withViews]
    .sort((a, b) => (b.views ?? 0) - (a.views ?? 0))
    .slice(0, limit)
}

function bucketCategoryRails(
  pool: NewsItem[],
  perCategory = HOME_CATEGORY_RAIL_FETCH,
  categories: readonly HomeCategorySlug[] = HOME_CATEGORY_RAILS
): Partial<Record<HomeCategorySlug, NewsItem[]>> {
  const rails: Partial<Record<HomeCategorySlug, NewsItem[]>> = {}
  for (const category of categories) {
    const family = new Set(getHomeFeedCategoryFamily(category))
    const limit = category === 'gundem' ? HOME_CATEGORY_RAIL_GUNDEM_FETCH : perCategory
    const items = pool
      .filter((item) => item.category && family.has(item.category) && isHomepageEligibleItem(item))
      .slice(0, limit)
    if (items.length > 0) rails[category] = items
  }
  return rails
}

/**
 * Havuzda eksik kalan kategorileri ayrı sorguyla tamamla — her rayda eşit kart.
 */
async function fillCategoryRails(
  pool: NewsItem[],
  categories: readonly HomeCategorySlug[],
  perCategory = HOME_CATEGORY_RAIL_FETCH
): Promise<Partial<Record<HomeCategorySlug, NewsItem[]>>> {
  const rails = bucketCategoryRails(pool, perCategory, categories)
  const thin = categories.filter((c) => {
    const need = c === 'gundem' ? HOME_CATEGORY_RAIL_GUNDEM_FETCH : perCategory
    return (rails[c]?.length ?? 0) < need
  })

  if (thin.length === 0) return rails

  const filled = await Promise.all(
    thin.map(async (category) => {
      const need = category === 'gundem' ? HOME_CATEGORY_RAIL_GUNDEM_FETCH : perCategory
      const items = await getHomeFeedRailItems(category, need)
      return [category, items] as const
    })
  )

  for (const [category, items] of filled) {
    if (items.length > 0) rails[category] = items
  }
  return rails
}

const getHomeFeedRailItemsCached = unstable_cache(
  async (category: string, limitCount: number) => {
    try {
      const db = getAdminFirestore()
      const family = getHomeFeedCategoryFamily(category)
      const base = db.collection(NEWS_COLLECTION).where('status', '==', 'published')
      const docs = await feedDocs(
        { categoryIds: family.length > 1 ? family : [category], limit: limitCount },
        async () =>
          (
            await (
              family.length > 1
                ? base.where('categoryId', 'in', family)
                : base.where('categoryId', '==', category)
            )
              .orderBy('publishedAt', 'desc')
              .limit(limitCount)
              .get()
          ).docs
      )
      return mapAdminDocs(docs)
    } catch (error) {
      console.warn('[newsService.server] getHomeFeedRailItems failed:', category, error)
      return []
    }
  },
  ['home-feed-rail-items-v1'],
  { revalidate: 300, tags: ['home-feed'] }
)

async function getHomeFeedRailItems(category: string, limitCount: number): Promise<NewsItem[]> {
  return getHomeFeedRailItemsCached(category, limitCount)
}

/**
 * Category rails are filled from the home news pool first; thin rails are
 * topped up with a per-category query (standalone alt kategoriler dahil).
 */

export async function getHomeFeedInitialData(): Promise<HomeFeedInitialData> {
  // Pool + dedicated featured query + all-time most-read (separate viewsCount query)
  const [pool, featuredPinned, mostReadDb] = await Promise.all([
    getHomeNewsPool(40),
    getFeaturedNewsCached(HOME_FEATURED_LIMIT),
    getMostReadPostsCached(8),
  ])

  if (pool.length === 0 && featuredPinned.length === 0) {
    return {
      breaking: [],
      featured: [],
      latest: [],
      trending: [],
      trendFeed: [],
      mostRead: [],
      categoryRails: {},
    }
  }

  const now = Date.now()
  const homePool = pool.filter(isHomepageEligibleItem)
  logPublicReadClassCounts(
    'homepage_pool',
    tallyPublicReadClasses(pool.map(newsItemReadMeta)),
    { eligible: homePool.length, poolSize: pool.length }
  )
  // Kategori rayları featured’ı dışlamaz — haber hem Öne Çıkan’da hem kendi kategorisinde.
  const categoryRails = await fillCategoryRails(
    homePool,
    HOME_FEED_SSR_RAILS,
    HOME_CATEGORY_PORTAL_FETCH
  )

  const slimRails: HomeFeedInitialData['categoryRails'] = {}
  for (const [key, items] of Object.entries(categoryRails)) {
    slimRails[key as HomeCategorySlug] = slimNewsItemsForFeed(items ?? [])
  }

  // Prefer DB-level viewsCount sort (all published articles); fall back to pool-based sort
  const mostReadItems = (
    mostReadDb.length > 0 ? mostReadDb.slice(0, 6) : bucketMostRead(homePool, 6)
  ).filter(isHomepageEligibleItem)

  return {
    breaking: slimNewsItemsForFeed(bucketBreaking(homePool, 8)),
    featured: slimNewsItemsForFeed(
      bucketFeatured(
        pool.filter(isHomepageEligibleItem),
        HOME_FEATURED_LIMIT,
        featuredPinned.filter(isHomepageEligibleItem)
      )
    ),
    latest: slimNewsItemsForFeed(bucketLatest(homePool, 16, now)),
    trending: slimNewsItemsForFeed(bucketTrending(homePool, 6, now)),
    trendFeed: slimNewsItemsForFeed(bucketTrendFeed(homePool, 12, now)),
    mostRead: slimNewsItemsForFeed(mostReadItems),
    categoryRails: slimRails,
  }
}

/** Pool-only rails for lazy client sections (same cache as home pool). */
export async function getHomeCategoryRailsLazy(
  categories?: HomeCategorySlug[]
): Promise<Partial<Record<HomeCategorySlug, NewsItem[]>>> {
  const pool = (await getHomeNewsPool(40)).filter(isHomepageEligibleItem)
  if (pool.length === 0) return {}
  const wanted =
    categories && categories.length > 0
      ? categories.filter((c): c is HomeCategorySlug =>
          (HOME_CATEGORY_RAILS as readonly string[]).includes(c)
        )
      : HOME_CATEGORY_RAILS.filter((c) => !HOME_FEED_SSR_RAILS.includes(c))
  const rails = await fillCategoryRails(pool, wanted, HOME_CATEGORY_PORTAL_FETCH)
  const slim: Partial<Record<HomeCategorySlug, NewsItem[]>> = {}
  for (const [key, items] of Object.entries(rails)) {
    slim[key as HomeCategorySlug] = slimNewsItemsForFeed(items ?? [])
  }
  return slim
}

const getHomeCategoryItemsCached = unstable_cache(
  async (category: string, limitCount: number) => {
    try {
      const db = getAdminFirestore()
      const family = getHomeFeedCategoryFamily(category)
      const base = db.collection(NEWS_COLLECTION).where('status', '==', 'published')
      const docs = await feedDocs(
        { categoryIds: family.length > 1 ? family : [category], limit: limitCount },
        async () =>
          (
            await (
              family.length > 1
                ? base.where('categoryId', 'in', family)
                : base.where('categoryId', '==', category)
            )
              .orderBy('publishedAt', 'desc')
              .limit(limitCount)
              .get()
          ).docs
      )
      return mapAdminDocs(docs)
    } catch (error) {
      console.warn('[newsService.server] getHomeCategoryItems failed:', category, error)
      return []
    }
  },
  ['home-category-items-v2'],
  { revalidate: 300, tags: ['home-feed'] }
)

export async function getHomeCategoryItems(category: string, limitCount = 10): Promise<NewsItem[]> {
  return getHomeCategoryItemsCached(category, limitCount)
}

const CATEGORY_STORY_FETCH_LIMIT = 240

const getCategoryStoryPoolCached = unstable_cache(
  async () => {
    try {
      const since = Date.now() - CATEGORY_STORY_WINDOW_MS
      // FinOps 6 Oct: card fields only — full docs (body/html) made this ~200+
      // doc pool the heaviest Firestore egress per call, and too large for the
      // data cache, so it re-ran ~250x/day.
      const docs = await feedDocs(
        { sinceMs: since, limit: CATEGORY_STORY_FETCH_LIMIT, fields: newsCardFields() },
        async () =>
          (
            await selectNewsCardFields(
              getAdminFirestore()
                .collection(NEWS_COLLECTION)
                .where('status', '==', 'published')
                .where('publishedAt', '>=', since)
                .orderBy('publishedAt', 'desc')
                .limit(CATEGORY_STORY_FETCH_LIMIT)
            ).get()
          ).docs
      )
      return mapAdminDocs(docs)
    } catch (error) {
      console.warn('[newsService.server] category story pool failed:', error)
      return []
    }
  },
  ['category-story-pool-v2'],
  { revalidate: 60, tags: ['home-feed'] }
)

function isCategoryStoryEligible(item: NewsItem): boolean {
  const cat = (item.category === 'son-dakika' ? item.originalCategoryId : item.category)?.trim() ?? ''
  if (cat && isYerelHomepageExcluded(cat)) return false
  return canAppearInHomepage(classifyPublicRead(newsItemReadMeta(item)))
}

/** Last-24h category rings for the mobile home. Newest category first, max 10 each. */
export async function getCategoryStoryGroups(now = Date.now()): Promise<CategoryStoryGroup[]> {
  const pool = (await getCategoryStoryPoolCached()).filter(isCategoryStoryEligible)
  return groupNewsByCategory(pool, now).map((group) => ({
    ...group,
    items: slimNewsItemsForFeed(group.items),
  }))
}

const getHomeLocalNewsCached = unstable_cache(
  async (citySlug: string, limitCount: number) => {
    try {
      const db = getAdminFirestore()
      const docs = await feedDocs({ citySlug, limit: Math.min(limitCount * 3, 40) }, async () =>
        (
          await db
            .collection(NEWS_COLLECTION)
            .where('status', '==', 'published')
            .where('citySlug', '==', citySlug)
            .orderBy('publishedAt', 'desc')
            .limit(Math.min(limitCount * 3, 40))
            .get()
        ).docs
      )
      return mapAdminDocs(docs)
        .filter((item) => !isExcludedFromCityLocalPrimaryFeed(item.category))
        .slice(0, limitCount)
    } catch (error) {
      console.warn('[newsService.server] getHomeLocalNews failed:', error)
      return []
    }
  },
  ['home-local-news-v2'],
  { revalidate: 600, tags: ['local-news'] }
)

export async function getHomeLocalNews(citySlug: string, limitCount = 8): Promise<NewsItem[]> {
  const normalized = citySlug.trim().toLowerCase()
  if (!normalized) return []
  return getHomeLocalNewsCached(normalized, limitCount)
}

export interface HomeFeedMoreResult {
  items: NewsItem[]
  /** Turkey YMD that was loaded (null if empty after skip window). */
  day: string | null
  /** Next `beforeDay` the client should request. */
  prevDay: string | null
  hasMore: boolean
}

const DAY_FEED_MAX_ITEMS = 300
const EMPTY_DAY_SKIP_MAX = 7

async function hasPublishedBefore(beforeMs: number, categoryId?: string): Promise<boolean> {
  try {
    const db = getAdminFirestore()
    let q = db
      .collection(NEWS_COLLECTION)
      .where('status', '==', 'published')
      .where('publishedAt', '<', beforeMs)
      .orderBy('publishedAt', 'desc')
      .limit(1)

    if (categoryId) {
      const family = getHomeFeedCategoryFamily(categoryId)
      q = db
        .collection(NEWS_COLLECTION)
        .where('status', '==', 'published')
        .where(
          'categoryId',
          family.length > 1 ? 'in' : '==',
          family.length > 1 ? family : categoryId
        )
        .where('publishedAt', '<', beforeMs)
        .orderBy('publishedAt', 'desc')
        .limit(1)
    }

    // FinOps 17 Nov: existence check only — no need to ship the whole document.
    const family = categoryId ? getHomeFeedCategoryFamily(categoryId) : []
    const docs = await feedDocs(
      {
        ...(categoryId ? { categoryIds: family.length > 1 ? family : [categoryId] } : {}),
        beforeMs,
        limit: 1,
        fields: ['publishedAt'],
      },
      async () => (await (typeof q.select === 'function' ? q.select('publishedAt') : q).get()).docs
    )
    return docs.length > 0
  } catch (error) {
    console.warn('[newsService.server] hasPublishedBefore failed:', error)
    return false
  }
}

async function fetchPublishedInDay(
  ymd: string,
  categoryId?: string
): Promise<NewsItem[]> {
  const { startMs, endMs } = turkeyDayBounds(ymd)
  const db = getAdminFirestore()

  let q = db
    .collection(NEWS_COLLECTION)
    .where('status', '==', 'published')
    .where('publishedAt', '>=', startMs)
    .where('publishedAt', '<', endMs)
    .orderBy('publishedAt', 'desc')
    .limit(DAY_FEED_MAX_ITEMS)

  if (categoryId === 'son-dakika') {
    q = db
      .collection(NEWS_COLLECTION)
      .where('status', '==', 'published')
      .where('isBreaking', '==', true)
      .where('publishedAt', '>=', startMs)
      .where('publishedAt', '<', endMs)
      .orderBy('publishedAt', 'desc')
      .limit(DAY_FEED_MAX_ITEMS)
    const breakingQuery = q
    const docs = await feedDocs(
      { flag: 'isBreaking', sinceMs: startMs, beforeMs: endMs, limit: DAY_FEED_MAX_ITEMS, fields: newsDayFeedFields() },
      async () => (await selectNewsDayFeedFields(breakingQuery).get()).docs
    )
    return mapAdminDocs(docs)
      .filter((item) =>
        isNationalBreakingEligible({
          category: item.category,
          originalCategoryId: item.originalCategoryId,
        })
      )
      .map(slimNewsItemForFeed)
  }

  if (categoryId) {
    const family = getHomeFeedCategoryFamily(categoryId)
    q = db
      .collection(NEWS_COLLECTION)
      .where('status', '==', 'published')
      .where(
        'categoryId',
        family.length > 1 ? 'in' : '==',
        family.length > 1 ? family : categoryId
      )
      .where('publishedAt', '>=', startMs)
      .where('publishedAt', '<', endMs)
      .orderBy('publishedAt', 'desc')
      .limit(DAY_FEED_MAX_ITEMS)
  }

  const family = categoryId ? getHomeFeedCategoryFamily(categoryId) : []
  const dayQuery = q
  const docs = await feedDocs(
    {
      ...(categoryId ? { categoryIds: family.length > 1 ? family : [categoryId] } : {}),
      sinceMs: startMs,
      beforeMs: endMs,
      limit: DAY_FEED_MAX_ITEMS,
      fields: newsDayFeedFields(),
    },
    async () => (await selectNewsDayFeedFields(dayQuery).get()).docs
  )
  return mapAdminDocs(docs).map(slimNewsItemForFeed)
}

/**
 * Load one Turkey calendar day of published news (home or category).
 * Empty days are skipped up to EMPTY_DAY_SKIP_MAX.
 */
export async function getFeedByTurkeyDay(
  beforeDay: string,
  categoryId?: string
): Promise<HomeFeedMoreResult> {
  if (!isTurkeyYmd(beforeDay)) {
    return { items: [], day: null, prevDay: null, hasMore: false }
  }

  try {
    let ymd = beforeDay
    for (let i = 0; i < EMPTY_DAY_SKIP_MAX; i++) {
      const items = await fetchPublishedInDay(ymd, categoryId)
      if (items.length > 0) {
        const { startMs } = turkeyDayBounds(ymd)
        const hasMore = await hasPublishedBefore(startMs, categoryId)
        return {
          items,
          day: ymd,
          prevDay: addTurkeyDays(ymd, -1),
          hasMore,
        }
      }
      ymd = addTurkeyDays(ymd, -1)
    }

    const { startMs } = turkeyDayBounds(ymd)
    const hasMore = await hasPublishedBefore(startMs, categoryId)
    return {
      items: [],
      day: null,
      prevDay: hasMore ? ymd : null,
      hasMore,
    }
  } catch (error) {
    console.warn('[newsService.server] getFeedByTurkeyDay failed:', error)
    return { items: [], day: null, prevDay: null, hasMore: false }
  }
}

const getHomeFeedMoreCached = unstable_cache(
  (beforeDay: string) => getFeedByTurkeyDay(beforeDay),
  ['home-feed-more-v1'],
  { revalidate: 300, tags: ['home-feed'] }
)

/** @deprecated Prefer getFeedByTurkeyDay — kept name for call-site clarity on home. */
export async function getHomeFeedMore(beforeDay: string): Promise<HomeFeedMoreResult> {
  return getHomeFeedMoreCached(beforeDay)
}

/** Archive items published on the same calendar day (any year). Cached 1 hour per (month, day). */
const getOnThisDayNewsCached = unstable_cache(
  async (month: number, day: number): Promise<NewsItem[]> => {
    try {
      const db = getAdminFirestore()
      // Only show articles from PREVIOUS years — exclude current year
      const startOfCurrentYear = new Date(new Date().getFullYear(), 0, 1).getTime()

      const docs = await feedDocs(
        { beforeMs: startOfCurrentYear, limit: 300, fields: newsDayFeedFields() },
        async () =>
          (
            await selectNewsDayFeedFields(
              db
                .collection(NEWS_COLLECTION)
                .where('status', '==', 'published')
                .where('publishedAt', '<', startOfCurrentYear)
                .orderBy('publishedAt', 'desc')
                .limit(300)
            ).get()
          ).docs
      )

      return mapAdminDocs(docs).filter((item) => {
        const ts = item.publishedAt ?? item.createdAt
        if (!ts) return false
        const d = new Date(ts)
        return d.getMonth() + 1 === month && d.getDate() === day
      })
    } catch (error) {
      console.warn('[newsService.server] getOnThisDayNews failed:', error)
      return []
    }
  },
  ['on-this-day-v1'],
  { revalidate: 3600, tags: ['on-this-day'] }
)

export async function getOnThisDayNews(
  month: number,
  day: number,
  limitCount = 5
): Promise<NewsItem[]> {
  const items = await getOnThisDayNewsCached(month, day)
  return items.slice(0, limitCount)
}

function normalizeSuggestedTag(tag: string): string {
  return tag.replace(/^#+/, '').trim().toLocaleLowerCase('tr-TR')
}

/** Prefer same category, then overlapping tags (city tenants). */
function rankSuggestedPosts(
  posts: Post[],
  options: { categoryId?: string | null; tags?: string[] }
): Post[] {
  const categoryId = options.categoryId?.trim()
  const refTags = new Set(
    (options.tags ?? []).map(normalizeSuggestedTag).filter(Boolean)
  )

  if (!categoryId && refTags.size === 0) return posts

  return [...posts].sort((a, b) => {
    const aCat = categoryId && a.categoryId === categoryId ? 1 : 0
    const bCat = categoryId && b.categoryId === categoryId ? 1 : 0
    if (aCat !== bCat) return bCat - aCat

    if (refTags.size > 0) {
      const aTagScore = (a.tags ?? []).filter((t) => refTags.has(normalizeSuggestedTag(t))).length
      const bTagScore = (b.tags ?? []).filter((t) => refTags.has(normalizeSuggestedTag(t))).length
      if (aTagScore !== bTagScore) return bTagScore - aTagScore
    }

    return 0
  })
}

/** Published posts in the same category for crawlable internal links. Cached 10 min per category. */
const getSuggestedPostsCached = unstable_cache(
  async (categoryId: string | null, citySlug: string | null, fetchLimit: number): Promise<Post[]> => {
    try {
      const db = getAdminFirestore()
      let q = db.collection(NEWS_COLLECTION).where('status', '==', 'published')

      if (citySlug) {
        const cityDocs = await feedDocs({ citySlug, limit: fetchLimit, fields: newsCardFields() }, async () =>
          (
            await selectNewsCardFields(
              q.where('citySlug', '==', citySlug).orderBy('publishedAt', 'desc').limit(fetchLimit)
            ).get()
          ).docs
        )
        return cityDocs
          .map((doc) => newsDocToPost(doc.id, doc.data() as NewsDocument))
          .filter((post): post is Post => post !== null)
      }

      const suggestedDocs = await feedDocs(
        { ...(categoryId ? { categoryIds: [categoryId] } : {}), limit: fetchLimit, fields: newsCardFields() },
        async () =>
          (
            categoryId
              ? await selectNewsCardFields(
                  q.where('categoryId', '==', categoryId).orderBy('publishedAt', 'desc').limit(fetchLimit)
                ).get()
              : await selectNewsCardFields(q.orderBy('publishedAt', 'desc').limit(fetchLimit)).get()
          ).docs
      )

      return suggestedDocs
        .map((doc) => newsDocToPost(doc.id, doc.data() as NewsDocument))
        .filter((post): post is Post => post !== null)
    } catch (error) {
      console.warn('[newsService.server] getSuggestedPostsServer failed:', error)
      return []
    }
  },
  ['suggested-posts-v3'],
  // FinOps 13 Nov: own tag, 6h. This cache only feeds the article page's related
  // list, and unstable_cache tags/revalidate attach to the page that reads them:
  // with 'news-post' every pipeline publish (≤5 min, per instance) marked every
  // /haber page stale, and Vercel ISR showed ~1.7 renders per article path per 12h
  // even after the 24h page revalidate.
  { revalidate: 6 * 60 * 60, tags: ['suggested-posts'] }
)

/**
 * FinOps 17 Nov: in-process copy of the related-posts list for OLD articles. A memo hit
 * skips unstable_cache, so its 6h revalidate does not attach to the article's ISR page.
 * Misses go through the shared data cache as before (and refill the memo).
 */
const SUGGESTED_MEMO_MS = 24 * 60 * 60 * 1000
const SUGGESTED_MEMO_MAX = 64
const suggestedMemo = new Map<string, { at: number; value: Post[] }>()

async function getSuggestedPostsMemo(
  categoryId: string | null,
  citySlug: string | null,
  fetchLimit: number
): Promise<Post[]> {
  const key = `${categoryId ?? ''}|${citySlug ?? ''}|${fetchLimit}`
  const hit = suggestedMemo.get(key)
  if (hit && Date.now() - hit.at < SUGGESTED_MEMO_MS) return hit.value
  const value = await getSuggestedPostsCached(categoryId, citySlug, fetchLimit)
  if (value.length > 0) {
    if (suggestedMemo.size >= SUGGESTED_MEMO_MAX) {
      const oldest = suggestedMemo.keys().next().value
      if (oldest !== undefined) suggestedMemo.delete(oldest)
    }
    suggestedMemo.set(key, { at: Date.now(), value })
  }
  return value
}

export async function getSuggestedPostsServer(
  excludeId: string,
  options?: {
    categoryId?: string
    limit?: number
    citySlug?: string
    tags?: string[]
    /** Old article pages: accept an in-process copy up to 24h old (see getSuggestedPostsMemo). */
    preferMemo?: boolean
  }
): Promise<Post[]> {
  const limitCount = options?.limit ?? 4
  const categoryId = options?.categoryId?.trim() || null
  const citySlug = options?.citySlug?.trim().toLowerCase() || null
  const fetchLimit = citySlug ? Math.max(limitCount + 20, 30) : limitCount + 5
  const posts = options?.preferMemo
    ? await getSuggestedPostsMemo(categoryId, citySlug, fetchLimit)
    : await getSuggestedPostsCached(categoryId, citySlug, fetchLimit)
  const ranked = citySlug
    ? rankSuggestedPosts(posts, { categoryId, tags: options?.tags })
    : posts
  return ranked.filter((post) => post.id !== excludeId).slice(0, limitCount)
}


/** One array-contains-any read per tag, card fields only. Refreshed every 3 hours. */
const TAG_LIST_LIMIT = 20

const getPostsByTagCached = unstable_cache(
  async (rawTag: string): Promise<Post[]> => {
    const variants = tagLookupVariants(rawTag).slice(0, 30)
    if (variants.length === 0) return []

    // FinOps Neon phase 2.2 (17 Nov 2026): tag lists from news_read_mirror.
    if (await mirrorReadEnabled('tagAuthor')) {
      try {
        const rows = await loadMirrorTagDocs(variants, TAG_LIST_LIMIT, newsCardFields())
        return rows
          .map((row) => newsDocToPost(row.id, row.data as NewsDocument))
          .filter((post): post is Post => post !== null)
          .sort(
            (a, b) => Date.parse(b.publishedAt ?? b.createdAt) - Date.parse(a.publishedAt ?? a.createdAt)
          )
      } catch (mirrorError) {
        console.warn('[newsService.server] mirror tag read failed, using Firestore:', mirrorError)
      }
    }

    try {
      const db = getAdminFirestore()
      const snap = await selectNewsCardFields(
        db
          .collection(NEWS_COLLECTION)
          .where('status', '==', 'published')
          .where('tags', 'array-contains-any', variants)
          .limit(TAG_LIST_LIMIT)
      ).get()

      return snap.docs
        .map((doc) => newsDocToPost(doc.id, doc.data() as NewsDocument))
        .filter((post): post is Post => post !== null)
        .sort(
          (a, b) => Date.parse(b.publishedAt ?? b.createdAt) - Date.parse(a.publishedAt ?? a.createdAt)
        )
    } catch (error) {
      console.warn('[newsService.server] getPostsByTag failed:', error)
      return []
    }
  },
  ['posts-by-tag-v2'],
  // FinOps 3 Oct: no 'news-post' tag — every publish dropped every tag page (~15k
  // tag queries/day, mostly bots). FinOps 8 Oct: 3h (was 1h) — ~7.5k distinct tag reads/day,
  // almost all crawler hits; new stories reach tag pages within 3 hours.
  // FinOps 10 Nov: 12h (was 3h).
  { revalidate: 12 * 60 * 60, tags: ['posts-by-tag'] }
)

export async function getPostsByTag(rawTag: string, limitCount = TAG_LIST_LIMIT): Promise<Post[]> {
  const posts = await getPostsByTagCached(rawTag)
  return posts.slice(0, Math.max(0, limitCount))
}

function publicAuthorFromSeedEditor(username: string): PublicAuthorProfile | null {
  const spec = findSeedEditorSpecBySlug(username)
  if (!spec) return null
  const cityName = spec.citySlug
    ? TURKISH_PROVINCES.find((p) => p.slug === spec.citySlug)?.name ?? spec.citySlug
    : null
  return {
    uid: syntheticAiAuthorUid(spec.slug),
    username: spec.slug,
    displayName: spec.name,
    photoURL: null,
    bio: spec.bio || spec.shortBio || null,
    website: null,
    location: cityName,
    department: spec.title,
    isVerified: true,
    postsCount: 0,
    isAI: true,
    aiEditorId: spec.slug,
    coverURL: null,
  }
}

function deskMatchesNewsCategory(spec: SeedEditorSpec, categoryId?: string | null): boolean {
  const category = categoryId?.trim().toLowerCase()
  if (!category) return false
  const managed = spec.managedCategories?.length ? spec.managedCategories : spec.categoryIds
  return managed.includes(category)
}

const getPostsByCityDeskCached = unstable_cache(
  async (citySlug: string, deskSlug: string, limitCount: number): Promise<Post[]> => {
    const spec = findSeedEditorSpecBySlug(deskSlug)
    if (!spec) return []
    try {
      const db = getAdminFirestore()
      const snap = await selectNewsCardFields(
        db
          .collection(NEWS_COLLECTION)
          .where('status', '==', 'published')
          .where('citySlug', '==', citySlug)
          .orderBy('publishedAt', 'desc')
          .limit(Math.min(Math.max(limitCount * 4, 40), 160))
      ).get()

      return snap.docs
        .map((doc) => newsDocToPost(doc.id, doc.data() as NewsDocument))
        .filter(
          (post): post is Post =>
            post !== null && deskMatchesNewsCategory(spec, post.categoryId)
        )
        .slice(0, limitCount)
    } catch (error) {
      console.warn('[newsService.server] getPostsByCityDesk failed:', error)
      return []
    }
  },
  ['posts-by-city-desk-v1'],
  { revalidate: 1800, tags: ['author', 'city-news'] }
)

export type PublicAuthorProfile = {
  uid: string
  username: string
  displayName: string
  photoURL: string | null
  bio: string | null
  website: string | null
  location: string | null
  department?: string
  isVerified: boolean
  postsCount: number
  isAI?: boolean
  aiEditorId?: string | null
  coverURL?: string | null
}

/** Public author profile resolved by username (Admin SDK). Cached 1 hour per username. */
const getAuthorByUsernameCached = unstable_cache(
  async (username: string): Promise<PublicAuthorProfile | null> => {
    try {
      const db = getAdminFirestore()
      const snap = await db
        .collection(Collections.USERS)
        .where('username', '==', username)
        .limit(1)
        .get()

      if (snap.empty) return null
      const doc = snap.docs[0]!
      const data = doc.data()
      if (data.isBlocked === true) return null

      return {
        uid: doc.id,
        username: String(data.username ?? username),
        displayName: String(data.displayName ?? data.username ?? 'Yazar'),
        photoURL: (data.photoURL as string | null | undefined) ?? null,
        bio: (data.bio as string | null | undefined) ?? null,
        website: (data.website as string | null | undefined) ?? null,
        location: (data.location as string | null | undefined) ?? null,
        department: data.department as string | undefined,
        isVerified: Boolean(data.isVerified),
        postsCount: typeof data.postsCount === 'number' ? data.postsCount : 0,
        isAI: data.isAI === true,
        aiEditorId: (data.aiEditorId as string | null | undefined) ?? null,
        coverURL: (data.coverURL as string | null | undefined) ?? null,
      }
    } catch (error) {
      console.warn('[newsService.server] getAuthorByUsername failed:', error)
      return null
    }
  },
  ['author-by-username-v1'],
  { revalidate: 3600, tags: ['author'] }
)

export async function getAuthorByUsername(username: string): Promise<PublicAuthorProfile | null> {
  const normalized = username.trim().toLocaleLowerCase('tr-TR')
  if (!normalized) return null
  const fromDb = await getAuthorByUsernameCached(normalized)
  if (fromDb) return fromDb
  return publicAuthorFromSeedEditor(normalized)
}

/** Published news authored by a user id (for /yazar/[username]). Cached 30 min per author. */
const getPostsByAuthorIdCached = unstable_cache(
  async (authorId: string, limitCount: number): Promise<Post[]> => {
    // FinOps Neon phase 2.2 (17 Nov 2026): author lists from news_read_mirror.
    if (await mirrorReadEnabled('tagAuthor')) {
      try {
        const rows = await loadMirrorAuthorDocs(authorId, limitCount, newsCardFields())
        return rows
          .map((row) => newsDocToPost(row.id, row.data as NewsDocument))
          .filter((post): post is Post => post !== null)
      } catch (mirrorError) {
        console.warn('[newsService.server] mirror author read failed, using Firestore:', mirrorError)
      }
    }
    try {
      const db = getAdminFirestore()
      const snap = await selectNewsCardFields(
        db
          .collection(NEWS_COLLECTION)
          .where('status', '==', 'published')
          .where('authorId', '==', authorId)
          .orderBy('publishedAt', 'desc')
          .limit(limitCount)
      ).get()

      return snap.docs
        .map((doc) => newsDocToPost(doc.id, doc.data() as NewsDocument))
        .filter((post): post is Post => post !== null)
    } catch (error) {
      // Fallback without composite index: filter in memory from recent published docs.
      console.warn('[newsService.server] getPostsByAuthorId indexed query failed, falling back:', error)
      try {
        const db = getAdminFirestore()
        const snap = await selectNewsCardFields(
          db
            .collection(NEWS_COLLECTION)
            .where('status', '==', 'published')
            .orderBy('publishedAt', 'desc')
            .limit(200)
        ).get()

        return snap.docs
          .map((doc) => newsDocToPost(doc.id, doc.data() as NewsDocument))
          .filter((post): post is Post => post !== null && post.authorId === authorId)
          .slice(0, limitCount)
      } catch (fallbackError) {
        console.warn('[newsService.server] getPostsByAuthorId fallback failed:', fallbackError)
        return []
      }
    }
  },
  ['posts-by-author-v1'],
  // FinOps 10 Nov: 3h (was 30 min) — ~2.4k author queries/day, mostly bots.
  { revalidate: 10800, tags: ['author'] }
)

export async function getPostsByAuthorId(authorId: string, limitCount = 40): Promise<Post[]> {
  const id = authorId.trim()
  if (!id) return []
  const byAuthor = await getPostsByAuthorIdCached(id, limitCount)
  const desk = findCityCategoryEditorByAuthorUid(id)
  if (!desk?.citySlug) return byAuthor

  const byDesk = await getPostsByCityDeskCached(desk.citySlug, desk.slug, limitCount)
  const seen = new Set(byAuthor.map((post) => post.id))
  const merged = [...byAuthor]
  for (const post of byDesk) {
    if (seen.has(post.id)) continue
    seen.add(post.id)
    merged.push(post)
  }
  return merged
    .sort((a, b) => Date.parse(b.publishedAt ?? '') - Date.parse(a.publishedAt ?? ''))
    .slice(0, limitCount)
}

/**
 * Published news whose public `source` label matches (for /kaynak/[source]).
 * No composite index exists for `source` on the `news` collection (only on
 * `newsDrafts`, an internal CMS collection) — creating one is a Firestore
 * schema change and out of scope here, so this scans recent published docs
 * and filters in memory, same fallback strategy as getCityNewsByDistrict.
 * Cached 30 min per source, same as the author profile equivalent.
 */
/**
 * FinOps 3 Oct: each source page scanned the newest 400 docs under its own cache
 * key (~311 scans / ~124k reads a day, mostly bots walking /kaynak pages). Every
 * source filters the same recent window, so share one 400-doc pool for 30 minutes.
 */
// FinOps 6 Oct: 400 card docs exceeded the 2 MB data-cache item limit, so the
// "30-minute" pool was rebuilt ~250x/day (Query Insights). 150 fits; an
// in-process floor covers instances between data-cache hits.
const SOURCE_POOL_SIZE = 150
const SOURCE_POOL_MEMO_MS = 30 * 60 * 1000
let sourcePoolMemo: { at: number; posts: Post[] } | null = null

const getRecentSourcePoolCached = unstable_cache(
  async (): Promise<Post[]> => {
    try {
      const db = getAdminFirestore()
      const snap = await selectNewsCardFields(
        db
          .collection(NEWS_COLLECTION)
          .where('status', '==', 'published')
          .orderBy('publishedAt', 'desc')
          .limit(SOURCE_POOL_SIZE)
      ).get()
      return snap.docs
        .map((doc) => newsDocToPost(doc.id, doc.data() as NewsDocument))
        .filter((post): post is Post => post !== null)
    } catch (error) {
      console.warn('[newsService.server] getPostsBySource pool failed:', error)
      return []
    }
  },
  ['posts-by-source-pool-v2'],
  { revalidate: 1800, tags: ['source'] }
)

async function getPostsBySourceCached(normalizedSource: string, limitCount: number): Promise<Post[]> {
  let pool: Post[]
  if (sourcePoolMemo && Date.now() - sourcePoolMemo.at < SOURCE_POOL_MEMO_MS) {
    pool = sourcePoolMemo.posts
  } else {
    pool = await getRecentSourcePoolCached()
    if (pool.length) sourcePoolMemo = { at: Date.now(), posts: pool }
  }
  return pool
    .filter(
      (post) =>
        formatPublicSourceLabel(post.source).trim().toLocaleLowerCase('tr-TR') === normalizedSource
    )
    .slice(0, limitCount)
}

export async function getPostsBySource(source: string, limitCount = 40): Promise<Post[]> {
  const normalized = formatPublicSourceLabel(source).trim().toLocaleLowerCase('tr-TR')
  if (!normalized) return []
  return getPostsBySourceCached(normalized, limitCount)
}

// ─── Category feed by Turkey calendar day ─────────────────────────────────────

export interface CategoryFeedPage {
  items: NewsItem[]
  day: string | null
  prevDay: string | null
  hasMore: boolean
}

async function fetchCategoryFeedByDay(
  categoryId: string,
  beforeDay: string
): Promise<CategoryFeedPage> {
  return getFeedByTurkeyDay(beforeDay, categoryId)
}

export const getCategoryFeedPage = unstable_cache(
  (categoryId: string, beforeDay: string) => fetchCategoryFeedByDay(categoryId, beforeDay),
  ['category-feed-day-v2'],
  { revalidate: 300, tags: ['category-feed'] }
)

/**
 * Son 24 saatte yayınlanan makaleleri viewsCount'a göre sıralar.
 * publishedAt >= 24h önce filtresi + bellekte viewsCount desc sort (composite index gerekmez).
 * Fallback: all-time viewsCount desc (24h'de yeterli makale yoksa).
 */
type MostReadSelectable<Q> = Q & { select?: (...fields: string[]) => Q }
/** No-op for query mocks without select(), like selectNewsCardFields. */
function selectMostReadFields<Q>(query: MostReadSelectable<Q>): Q {
  if (typeof query.select !== 'function') return query
  return query.select(...newsCardFields(), 'viewsCount', 'views')
}

const getMostReadPostsCached = unstable_cache(
  async (limitCount: number): Promise<NewsItem[]> => {
    try {
      const db = getAdminFirestore()
      const since24h = Date.now() - 24 * 60 * 60 * 1000

      // Son 24h makaleleri publishedAt'e göre çek; viewsCount'u bellekte sırala
      // FinOps 8 Oct: card fields + view counters only (was full docs incl. article HTML).
      const mostReadFields = [...newsCardFields(), 'viewsCount', 'views']
      const docs24h = await feedDocs({ sinceMs: since24h, limit: 200, fields: mostReadFields }, async () =>
        (
          await selectMostReadFields(
            db
              .collection(NEWS_COLLECTION)
              .where('status', '==', 'published')
              .where('publishedAt', '>=', since24h)
              .orderBy('publishedAt', 'desc')
              .limit(200)
          ).get()
        ).docs
      )

      if (docs24h.length > 0) {
        const items24h = mapAdminDocs(docs24h)
        items24h.sort((a, b) => (b.viewsCount ?? b.views ?? 0) - (a.viewsCount ?? a.views ?? 0))
        if (items24h.length > 0) return items24h.slice(0, limitCount)
      }

      // Fallback: tüm zamanların en çok okunanları (24h'de yeterli haber yoksa)
      const docsAll = await feedDocs({ order: 'views', limit: limitCount, fields: mostReadFields }, async () =>
        (
          await selectMostReadFields(
            db
              .collection(NEWS_COLLECTION)
              .where('status', '==', 'published')
              .orderBy('viewsCount', 'desc')
              .limit(limitCount)
          ).get()
        ).docs
      )
      const itemsAll = mapAdminDocs(docsAll)
      if (itemsAll.length > 0) return itemsAll
    } catch (error) {
      console.warn('[newsService.server] getMostReadPosts query failed:', error)
    }
    return []
  },
  ['most-read-24h-v3'],
  // FinOps 8 Oct: 15 min (was 5) — a "most read" ranking does not need minute freshness.
  { revalidate: 900, tags: ['news-post'] }
)

export async function getMostReadPosts(limitCount = 40): Promise<NewsItem[]> {
  const items = await getMostReadPostsCached(limitCount)
  if (items.length > 0) return items
  // Fallback: pool-based sort (avoids circular dependency with getHomeFeedInitialData)
  const pool = await getHomeNewsPool(40)
  return bucketMostRead(pool.filter(isHomepageEligibleItem), limitCount)
}
