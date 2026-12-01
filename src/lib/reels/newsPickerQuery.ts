/**
 * Reels Stüdyosu haber seçici — sunucu tarafı süzme/arama yardımcıları.
 *
 * - Sıralama yalnız sayısal `publishedAt` (≤ şimdi) üzerinden yapılır: alanı farklı
 *   tipte (Timestamp/metin) kayıtlı eski bir haber Firestore'un tip sıralaması yüzünden
 *   «en yeni»nin önüne geçiyordu.
 * - Arama ve süzgeç (Videolu, Görsel hazır…) yalnız son 80 haberde değil, sayfa sayfa
 *   en fazla `scanLimit` habere kadar taranır; yeterli sonuç bulununca durur.
 */
export type PickerFilter = 'all' | 'video' | 'media' | 'canakkale' | 'featured'
export const PICKER_FILTERS: readonly PickerFilter[] = ['all', 'video', 'media', 'canakkale', 'featured']

export const fold = (s: string) =>
  s.toLocaleLowerCase('tr-TR').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/ı/g, 'i').replace(/\s+/g, ' ').trim()

export function parsePickerFilter(v: string | null | undefined): PickerFilter {
  return (PICKER_FILTERS as readonly string[]).includes(v ?? '') ? (v as PickerFilter) : 'all'
}

/** Sorgu kelimelerinin hepsi (sırası önemsiz) başlık/il/ilçe/kategori içinde geçmeli. */
export function queryTokens(q: string): string[] {
  return fold(q).split(' ').filter((t) => t.length >= 2).slice(0, 6)
}

export function matchesQuery(tokens: string[], fields: Array<string | null | undefined>): boolean {
  if (!tokens.length) return true
  const hay = fold(fields.filter(Boolean).join(' '))
  return tokens.every((t) => hay.includes(t))
}

export type PickerFlags = { hasVideo: boolean; mediaOk: boolean; featured: boolean; city: string | null; citySlug: string | null }
export function matchesFilter(f: PickerFilter, n: PickerFlags): boolean {
  if (f === 'video') return n.hasVideo
  if (f === 'media') return n.mediaOk
  if (f === 'featured') return n.featured
  if (f === 'canakkale') return n.citySlug === 'canakkale' || fold(n.city ?? '') === 'canakkale'
  return true
}

/** Taranacak en fazla haber: düz liste tek sayfa; arama/süzgeçte daha derin. */
export function scanLimitFor(tokens: string[], f: PickerFilter): number {
  if (tokens.length) return 600
  if (f === 'all') return 40
  return 400
}

export function parseBefore(v: string | null | undefined, now: number): number {
  const n = Number(v)
  return Number.isFinite(n) && n > 0 && n <= now ? n : now
}
