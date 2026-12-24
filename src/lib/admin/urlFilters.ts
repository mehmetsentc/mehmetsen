/**
 * Liste ekranlarında (Haberler, Etkinlik Masası, Arşiv) filtrelerin URL'de tutulması için
 * küçük, yan etkisiz yardımcılar. Tarayıcıya ya da yönlendiriciye dokunmaz.
 */

/** URL'den okunan değer yalnız bilinen seçeneklerden biriyse kullanılır; değilse varsayılana düşer. */
export function pickOption<T extends string>(raw: string | null | undefined, allowed: readonly T[], fallback: T): T {
  return raw != null && (allowed as readonly string[]).includes(raw) ? (raw as T) : fallback
}

/**
 * Sorgu dizgisine yama: boş / null / undefined değer parametreyi siler, öbür parametreler korunur.
 * Dönen değerin başında «?» yoktur (boş olabilir).
 */
export function patchQuery(search: string, patch: Record<string, string | null | undefined>): string {
  const params = new URLSearchParams(search)
  for (const [key, value] of Object.entries(patch)) {
    if (value == null || value === '') params.delete(key)
    else params.set(key, value)
  }
  return params.toString()
}

/** Türkçe duyarlı, büyük-küçük harf ayırmayan «içeriyor» araması. Boş sorgu her kaydı eşler. */
export function matchesText(query: string, ...fields: Array<string | null | undefined>): boolean {
  const q = query.trim().toLocaleLowerCase('tr-TR')
  if (!q) return true
  return fields.some((f) => !!f && f.toLocaleLowerCase('tr-TR').includes(q))
}

/**
 * Yalnız yüklenen sayfada sayılan değer toplam değildir: başka sayfa varsa «N+» yazılır.
 * Sıfır için ek yazılmaz (yüklenen sayfada hiç yoksa «0+» yanıltıcı olur).
 */
export function partialCountLabel(count: number, hasMore: boolean): string {
  const n = count.toLocaleString('tr-TR')
  return hasMore && count > 0 ? `${n}+` : n
}
