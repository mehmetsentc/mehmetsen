/**
 * Haberler ekranı kategori filtresi — bütün ana kategoriler ve alt kategoriler (yerel-*, kibris-*, spor branşları…).
 * Saf fonksiyonlar (istemci + test). Kaynak: DEFAULT_CATEGORIES (parentId ağacı) ve admin grup sırası.
 */
import { DEFAULT_CATEGORIES, getAdminCategoryGroups, getSubcategories } from '@/constants/config'

export type CategoryFilterOption = { id: string; label: string; depth: number }
export type CategoryFilterGroup = { label: string; options: CategoryFilterOption[] }

const byId = new Map(DEFAULT_CATEGORIES.map((c) => [c.id, c]))

/** Kökü bulur (alt kategori → ana kategori). Bilinmeyen id kendisini döndürür. */
export function categoryRootOf(id: string): string {
  let cur = byId.get(id)
  const seen = new Set<string>()
  while (cur?.parentId && byId.has(cur.parentId) && !seen.has(cur.id)) {
    seen.add(cur.id)
    cur = byId.get(cur.parentId)
  }
  return cur?.id ?? id
}

/** Kategori + bütün alt kategorileri (her derinlik). */
export function categoryFamily(id: string): string[] {
  const out: string[] = [id]
  for (let i = 0; i < out.length && out.length < 400; i++) {
    for (const c of getSubcategories(out[i])) if (!out.includes(c.id)) out.push(c.id)
  }
  return out
}

/** Alt kategorisi var mı? */
export const hasSubcategories = (id: string) => getSubcategories(id).length > 0

/** Admin grup sırasıyla, her ana kategorinin altında alt kategorileri girintili liste. Her kategori bir kez. */
export function adminCategoryFilterGroups(): CategoryFilterGroup[] {
  const used = new Set<string>()
  const walk = (id: string, depth: number, out: CategoryFilterOption[]) => {
    const c = byId.get(id)
    if (!c || used.has(id)) return
    used.add(id)
    out.push({ id, label: c.name, depth })
    for (const s of getSubcategories(id)) walk(s.id, depth + 1, out)
  }
  const groups: CategoryFilterGroup[] = []
  for (const g of getAdminCategoryGroups()) {
    const options: CategoryFilterOption[] = []
    // gruptaki kökler (alt kategoriler kendi ebeveyninin altında listelenir)
    for (const c of g.categories) if (!c.parentId || !byId.has(c.parentId)) walk(c.id, 0, options)
    for (const c of g.categories) walk(c.id, c.parentId ? 1 : 0, options)
    if (options.length) groups.push({ label: g.label, options })
  }
  const rest: CategoryFilterOption[] = []
  for (const c of DEFAULT_CATEGORIES) if (!c.parentId || !byId.has(c.parentId)) walk(c.id, 0, rest)
  for (const c of DEFAULT_CATEGORIES) walk(c.id, 1, rest)
  if (rest.length) groups.push({ label: 'Diğer', options: rest })
  return groups
}
