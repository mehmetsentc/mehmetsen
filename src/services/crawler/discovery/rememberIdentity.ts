import { deletedHintMetadata, persistDiscoveryArticleIdentity, mergeIdentityMetadata } from './articleIdentity'
import { urlHashFor } from '../url/normalize'
import type { CrawlerStore } from '../store/types'
import type { CrawlerLogicalQueue, CrawlerUrlStatus, RawArticleRecord } from '../types'

/** Terminal discovery-memory state: seen/processed, never re-queued for fetch. */
export const DISCOVERY_MEMORY_STATUS: CrawlerUrlStatus = 'EXTRACTED'
export const DISCOVERY_MEMORY_QUEUE: CrawlerLogicalQueue = 'CLUSTER_QUEUE'

const FETCHABLE: CrawlerUrlStatus[] = ['PENDING_FETCH', 'FETCHING']

/**
 * Preserve the lightweight source+normalized-URL identity after raw-article
 * content is deleted or tombstoned. Does not keep article body.
 */
export async function rememberDiscoveryIdentity(
  store: CrawlerStore,
  article: Pick<
    RawArticleRecord,
    | 'sourceId'
    | 'discoveredUrlId'
    | 'originalUrl'
    | 'normalizedUrl'
    | 'canonicalUrl'
    | 'urlHash'
    | 'contentHash'
    | 'titleHash'
  >
): Promise<void> {
  const normalized = article.normalizedUrl || article.canonicalUrl || article.originalUrl
  if (!normalized) return
  const urlHash = article.urlHash || urlHashFor(normalized)
  const identity = { contentHash: article.contentHash, titleHash: article.titleHash }
  const patch = { status: DISCOVERY_MEMORY_STATUS, logicalQueue: DISCOVERY_MEMORY_QUEUE }

  if (article.discoveredUrlId) {
    await store.updateDiscoveredUrl(article.discoveredUrlId, patch)
    await persistDiscoveryArticleIdentity(store, article.discoveredUrlId, identity)
    await rememberDeletedHint(store, article.discoveredUrlId)
    return
  }

  const existing = await store.getDiscoveredByHash(urlHash)
  if (existing) {
    if (FETCHABLE.includes(existing.status)) {
      await store.updateDiscoveredUrl(existing.id, patch)
    }
    await persistDiscoveryArticleIdentity(store, existing.id, identity)
    await rememberDeletedHint(store, existing.id)
    return
  }

  await store.insertDiscoveredUrl({
    sourceId: article.sourceId,
    url: article.originalUrl || normalized,
    normalizedUrl: normalized,
    urlHash,
    status: DISCOVERY_MEMORY_STATUS,
    logicalQueue: DISCOVERY_MEMORY_QUEUE,
    feedMetadata: mergeIdentityMetadata(null, identity),
  })
}

async function rememberDeletedHint(store: CrawlerStore, id: string): Promise<void> {
  const row = await store.getDiscoveredById(id)
  const hint = deletedHintMetadata(row?.titleHint, Date.now())
  if (row && Object.keys(hint).length) await store.updateDiscoveredUrl(id, { feedMetadata: { ...(row.feedMetadata || {}), ...hint } })
}
