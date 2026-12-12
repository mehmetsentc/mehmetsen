/**
 * «Yazarak bul» — açılır listelerin seçeneklerini süzme (saf, test edilebilir).
 */
export type SelectSearchItem = { value: string; label: string; group: string | null; disabled: boolean; depth: number }

export const SELECT_SEARCH_MIN_OPTIONS = 12

export function foldSearch(t: string): string {
  return t.toLocaleLowerCase('tr-TR').replace(/ı/g, 'i').normalize('NFD').replace(/[̀-ͯ]/g, '').replace(/\s+/g, ' ').trim()
}

/** Seçenek metnindeki girinti (boşluk / NBSP / └) → derinlik ve temiz ad. */
export function parseOptionLabel(text: string): { label: string; depth: number } {
  const m = /^[\s ]*/.exec(text)?.[0] ?? ''
  const label = text.slice(m.length).replace(/^[└├─\s ]+/, '').trim()
  return { label: label || text.trim(), depth: Math.min(4, Math.floor(m.replace(/\s/g, ' ').length / 3)) }
}

/** Her kelime seçenek adında ya da grup adında geçmeli (Türkçe harf, büyük/küçük farkı yok). */
export function filterSelectItems(items: SelectSearchItem[], query: string): SelectSearchItem[] {
  const words = foldSearch(query).split(' ').filter(Boolean)
  if (!words.length) return items
  return items.filter((it) => {
    const hay = foldSearch(`${it.label} ${it.group ?? ''}`)
    return words.every((w) => hay.includes(w))
  })
}
