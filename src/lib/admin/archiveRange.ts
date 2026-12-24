/**
 * HABER ARŞİVİ — arşivlenme tarihi aralığı (saf modül).
 * Ekrandaki etiket ile sorguya giren sınır aynı yerden gelir; «90 gün» yazıp hepsini göstermek mümkün değil.
 */
export const ARCHIVE_RANGES = [
  { id: 'tum', label: 'Tüm arşiv', days: null },
  { id: '7', label: 'Son 7 gün', days: 7 },
  { id: '30', label: 'Son 30 gün', days: 30 },
  { id: '90', label: 'Son 90 gün', days: 90 },
] as const

export type ArchiveRangeId = (typeof ARCHIVE_RANGES)[number]['id']

export const archiveRange = (v: string | null | undefined): ArchiveRangeId =>
  ARCHIVE_RANGES.find((r) => r.id === v)?.id ?? 'tum'

export const archiveRangeLabel = (id: ArchiveRangeId): string => ARCHIVE_RANGES.find((r) => r.id === id)!.label

/** `archivedAt >= …` sınırı (ms); tüm arşivde null. */
export function archivedSince(id: ArchiveRangeId, now: number): number | null {
  const days = ARCHIVE_RANGES.find((r) => r.id === id)!.days
  return days == null ? null : now - days * 86_400_000
}
