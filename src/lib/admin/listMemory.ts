/**
 * LİSTE HAFIZASI — bir listeden ayrılıp geri dönünce kaydırma yeri ve seçim geri gelir (yalnız bu sekmede,
 * sessionStorage). Adres (süzgeçler) değiştiyse ya da süre geçtiyse uygulanmaz: eski seçim başka bir listeye
 * taşınmaz. Yalnız ekrandaki kayıtlar yeniden seçilir; okunmayan haber seçili sayılmaz. Veri okumaz, yazmaz.
 */
export interface ListMemory { query: string; scroll: number; selected: string[]; at: number }
export const LIST_MEMORY_TTL_MS = 30 * 60_000
const MAX_SELECTED = 500

export function packListMemory(query: string, scroll: number, selected: Iterable<string>, now: number): string {
  return JSON.stringify({ query, scroll: Math.max(0, Math.round(scroll) || 0), selected: [...selected].slice(0, MAX_SELECTED), at: now } satisfies ListMemory)
}

/** Aynı süzgeçli liste ve süresi geçmemiş kayıt → kaydırma ve hâlâ listede olan seçim; değilse null. */
export function restoreListMemory(raw: string | null, query: string, ids: readonly string[], now: number): { scroll: number; selected: string[] } | null {
  if (!raw) return null
  try {
    const m = JSON.parse(raw) as Partial<ListMemory>
    if (m.query !== query || typeof m.at !== 'number' || now - m.at > LIST_MEMORY_TTL_MS || now < m.at) return null
    const here = new Set(ids)
    const selected = Array.isArray(m.selected) ? m.selected.filter((x): x is string => typeof x === 'string' && here.has(x)) : []
    return { scroll: typeof m.scroll === 'number' && Number.isFinite(m.scroll) ? Math.max(0, m.scroll) : 0, selected }
  } catch {
    return null
  }
}

/**
 * Sayfa yeri: imleçler (Firestore belge anlık görüntüsü) metne çevrilemez, bu yüzden yalnız sekme açıkken bellekte
 * durur. Dönüşte aynı imleçle tek sayfa okunur; aradaki sayfalar yeniden okunmaz. Tam yenilemede ilk sayfa açılır.
 */
export interface PageMemory<C> { key: string; page: number; cursors: C[]; at: number }
export function recallPage<C>(m: PageMemory<C> | null, key: string, now: number): PageMemory<C> | null {
  return m && m.key === key && m.page > 0 && m.cursors[m.page] && now >= m.at && now - m.at <= LIST_MEMORY_TTL_MS ? m : null
}
