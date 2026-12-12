import { describe, expect, it } from 'vitest'
import { DEFAULT_CATEGORIES } from '@/constants/config'
import { adminCategoryFilterGroups, categoryFamily, categoryRootOf } from './adminCategoryTree'

describe('Haberler kategori filtresi ağacı', () => {
  const all = adminCategoryFilterGroups().flatMap((g) => g.options)
  it('bütün kategoriler tam bir kez listelenir', () => {
    expect(new Set(all.map((o) => o.id)).size).toBe(all.length)
    expect(all.length).toBe(DEFAULT_CATEGORIES.length)
  })
  it('yerel, kıbrıs ve spor alt kategorileri de var, ebeveynin altında girintili', () => {
    for (const id of ['yerel-asayis', 'yerel-egitim', 'futbol']) {
      const o = all.find((x) => x.id === id)
      expect(o?.depth).toBeGreaterThan(0)
    }
    const yi = all.findIndex((o) => o.id === 'yerel-haber')
    expect(all[yi + 1]?.depth).toBe(1)
  })
  it('kök ve aile', () => {
    expect(categoryRootOf('yerel-asayis')).toBe('yerel-haber')
    expect(categoryRootOf('gundem')).toBe('gundem')
    expect(categoryFamily('yerel-haber')).toContain('yerel-asayis')
    expect(categoryFamily('gundem')[0]).toBe('gundem')
  })
})
