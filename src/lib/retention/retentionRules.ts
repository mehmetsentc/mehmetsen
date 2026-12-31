/**
 * 7 GÜNLÜK TEMİZLİK (31 Ara 2026) — saf kurallar.
 * Paylaşılan haber paylaşımdan, üretilen video ve görseller üretimden 7 gün sonra silinir.
 * Yayın kayıtları, hesaplar, etkinlikler, iş ilanları, müzik, ses, MERCEK ve kurgu projeleri kapsam dışıdır.
 */
export const RETENTION_DAYS = 7
export const RETENTION_MS = RETENTION_DAYS * 86_400_000

/** Silme yalnız sunucu ayarı açıkken çalışır; kapalıyken hiçbir şey okunmaz. */
export const retentionOn = (env: Record<string, string | undefined> = process.env): boolean => env.CONTENT_RETENTION?.trim() === 'on'

/** Yalnız paylaşım için üretilen ve haberden yeniden üretilebilen dosyaların klasörleri. */
export const OUTPUT_PREFIXES = ['videos/reels/', 'reels/carousel/', 'news-cards/', 'social-images/', 'account-mark/'] as const

export type LedgerRow = { newsId?: string; status?: string; updatedAt?: number; workspaceId?: string }

/** Son 7 günde hareketi (yeni paylaşım, süren ya da belirsiz yayın) olan haber korunur. */
export function sharedNewsToDelete(due: LedgerRow[], recentNewsIds: Set<string>, plannedNewsIds: Set<string>): string[] {
  const ids = new Set<string>()
  for (const r of due) if (r.status === 'succeeded' && !r.workspaceId && r.newsId) ids.add(r.newsId)
  return [...ids].filter((id) => !recentNewsIds.has(id) && !plannedNewsIds.has(id))
}

/** Silinecek dosya mı: bilinen klasörde, süresi dolmuş ve planlı paylaşımı olmayan haberin dosyası. */
export function fileIsDue(name: string, updatedMs: number, cutoff: number, plannedNewsIds: Set<string>): boolean {
  if (!OUTPUT_PREFIXES.some((p) => name.startsWith(p)) || !Number.isFinite(updatedMs) || updatedMs >= cutoff) return false
  for (const id of plannedNewsIds) if (name.includes(id)) return false
  return true
}
