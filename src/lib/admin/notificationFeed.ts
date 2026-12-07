/**
 * YÖNETİM BİLDİRİM GEÇMİŞİ (Aralık 2026): kısa süreli bildirimler (tost) kaybolunca da
 * kaçmasın diye son bildirimler tarayıcıda tutulur; üst çubuktaki zil menüsü bunları gösterir.
 * Yalnız tarayıcı tarafı (localStorage); sunucuya bir şey yazılmaz.
 */
export type FeedKind = 'success' | 'error' | 'info'

export type FeedItem = {
  id: string
  kind: FeedKind
  title: string
  message?: string
  href?: string
  at: number
}

const KEY = 'nahaber:admin-feed'
const SEEN_KEY = 'nahaber:admin-feed-seen'
const MAX = 40
export const FEED_EVENT = 'nahaber:admin-feed'

export function readFeed(): FeedItem[] {
  try {
    const list = JSON.parse(localStorage.getItem(KEY) ?? '[]') as FeedItem[]
    return Array.isArray(list) ? list : []
  } catch {
    return []
  }
}

/** Yeni bildirimi en üste ekler (aynı id ikinci kez eklenmez). */
export function pushFeed(item: Omit<FeedItem, 'at'> & { at?: number }): void {
  try {
    const list = readFeed()
    if (list.some((x) => x.id === item.id)) return
    const next = [{ ...item, at: item.at ?? Date.now() }, ...list].slice(0, MAX)
    localStorage.setItem(KEY, JSON.stringify(next))
    window.dispatchEvent(new CustomEvent(FEED_EVENT))
  } catch {
    /* depolama kapalı olabilir */
  }
}

export function clearFeed(): void {
  try {
    localStorage.removeItem(KEY)
    window.dispatchEvent(new CustomEvent(FEED_EVENT))
  } catch {
    /* yok */
  }
}

export function readFeedSeenAt(): number {
  try {
    return Number(localStorage.getItem(SEEN_KEY) ?? 0) || 0
  } catch {
    return 0
  }
}

export function markFeedSeen(at = Date.now()): void {
  try {
    localStorage.setItem(SEEN_KEY, String(at))
    window.dispatchEvent(new CustomEvent(FEED_EVENT))
  } catch {
    /* yok */
  }
}

export function unseenCount(list: FeedItem[], seenAt: number): number {
  return list.filter((x) => x.at > seenAt).length
}
